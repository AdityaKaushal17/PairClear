// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {IERC20, SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IV3Router02 {
    struct ExactOutputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountOut;
        uint256 amountInMaximum;
        uint160 sqrtPriceLimitX96;
    }
    function exactOutputSingle(ExactOutputSingleParams calldata params) external payable returns (uint256);
}

/// @notice Bilateral invoice close for a fixed pair of ordinary ERC-20 assets.
/// @dev Both parties sign the ordered invoice terms, including the accepted service receipt hashes.
contract PairClear is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Invoice { bytes32 id; bytes32 receipt; uint128 amount; bool aOwesB; }
    struct Terms { address a; address b; uint256 nonce; uint256 expiry; bool swap; uint256 maxInput; }

    bytes32 private constant TYPEHASH = keccak256(
        "Close(address a,address b,uint256 nonce,uint256 expiry,bool swap,uint256 maxInput,bytes32 invoicesHash)"
    );
    IERC20 public immutable unit;
    IERC20 public immutable funding;
    IV3Router02 public immutable router;
    uint24 public immutable poolFee;
    mapping(bytes32 key => bool) public consumed;
    mapping(bytes32 digest => bool) public closed;

    error InvalidTerms();
    error Expired();
    error MissingConsent();
    error AlreadyClosed();
    error InvoiceUsed(bytes32 key);
    error InputLimit();

    event InvoiceClosed(bytes32 indexed digest, bytes32 indexed key);
    event Settled(bytes32 indexed digest, address indexed payer, address indexed creditor, uint256 gross, uint256 net, uint256 inputSpent);

    constructor(IERC20 unit_, IERC20 funding_, IV3Router02 router_, uint24 fee_) EIP712("PairClear","1") {
        if (address(unit_) == address(funding_) || address(unit_).code.length == 0 ||
            address(funding_).code.length == 0 || address(router_).code.length == 0) revert InvalidTerms();
        unit = unit_; funding = funding_; router = router_; poolFee = fee_;
    }

    function digestOf(Terms calldata t, Invoice[] calldata invoices) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(TYPEHASH, t.a, t.b, t.nonce, t.expiry,
            t.swap, t.maxInput, keccak256(abi.encode(invoices)))));
    }

    function invoiceKey(address issuer, address customer, bytes32 id) public pure returns (bytes32) {
        return keccak256(abi.encode(issuer, customer, id));
    }

    function settle(Terms calldata t, Invoice[] calldata invoices, bytes calldata sigA, bytes calldata sigB)
        external nonReentrant
    {
        if (block.timestamp > t.expiry) revert Expired();
        if (t.a == t.b || t.a == address(0) || t.b == address(0) ||
            invoices.length == 0 || invoices.length > 32) revert InvalidTerms();
        bytes32 digest = digestOf(t, invoices);
        if (closed[digest]) revert AlreadyClosed();
        if (!SignatureChecker.isValidSignatureNow(t.a, digest, sigA) ||
            !SignatureChecker.isValidSignatureNow(t.b, digest, sigB)) revert MissingConsent();
        closed[digest] = true;
        uint256 ab; uint256 ba;
        for (uint256 i; i < invoices.length; ++i) {
            Invoice calldata inv = invoices[i];
            if (inv.id == 0 || inv.receipt == 0 || inv.amount == 0) revert InvalidTerms();
            bytes32 key = inv.aOwesB ? invoiceKey(t.b,t.a,inv.id) : invoiceKey(t.a,t.b,inv.id);
            if (consumed[key]) revert InvoiceUsed(key);
            consumed[key] = true;
            if (inv.aOwesB) ab += inv.amount; else ba += inv.amount;
            emit InvoiceClosed(digest,key);
        }
        (address payer,address creditor,uint256 net) = ab >= ba ? (t.a,t.b,ab-ba) : (t.b,t.a,ba-ab);
        uint256 spent;
        if (net > 0) spent = _pay(t, payer, creditor, net);
        emit Settled(digest,payer,creditor,ab+ba,net,spent);
    }

    function _pay(Terms calldata t, address payer, address creditor, uint256 net) private returns (uint256) {
        if (!t.swap) {
            if (net > t.maxInput) revert InputLimit();
            unit.safeTransferFrom(payer, creditor, net);
            return net;
        }
        funding.safeTransferFrom(payer,address(this),t.maxInput);
        funding.forceApprove(address(router),t.maxInput);
        uint256 spent = router.exactOutputSingle(IV3Router02.ExactOutputSingleParams(
            address(funding),address(unit),poolFee,creditor,net,t.maxInput,0
        ));
        funding.forceApprove(address(router),0);
        if (spent < t.maxInput) funding.safeTransfer(payer,t.maxInput-spent);
        return spent;
    }
}
