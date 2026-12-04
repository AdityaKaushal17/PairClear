// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract DemoToken is ERC20 {
    constructor(string memory symbol_) ERC20(symbol_,symbol_) { _mint(msg.sender,1_000_000 ether); }
}
interface IPool {
    function mint(address owner,int24 lower,int24 upper,uint128 liquidity,bytes calldata data) external returns(uint256,uint256);
}
// Local demo LP. Its callback can only pay the configured v3 pool.
contract DemoLP {
    IPool immutable pool; IERC20 immutable token0; IERC20 immutable token1;
    constructor(IPool pool_, IERC20 t0, IERC20 t1) {pool=pool_;token0=t0;token1=t1;}
    function seed() external {pool.mint(address(this),-600,600,100_000 ether,"");}
    function uniswapV3MintCallback(uint256 a,uint256 b,bytes calldata) external {
        require(msg.sender==address(pool)); if(a>0) require(token0.transfer(msg.sender,a));
        if(b>0) require(token1.transfer(msg.sender,b));
    }
}
