const { AbiCoder, keccak256, id } = require("ethers");
const coder = AbiCoder.defaultAbiCoder();
const invoiceType = "tuple(bytes32 id,bytes32 receipt,uint128 amount,bool aOwesB)[]";
const types = { Close: [
  ["a","address"], ["b","address"], ["nonce","uint256"], ["expiry","uint256"],
  ["swap","bool"], ["maxInput","uint256"], ["invoicesHash","bytes32"]
].map(([name,type])=>({name,type})) };

const {review} = require("./receipt-policy");

function invoicesHash(rows) { return keccak256(coder.encode([invoiceType], [rows])); }

async function signClose(wallet, domain, terms, proposed, book) {
  if (!proposed.length || review(proposed,book).held.length) throw Error("Missing accepted service receipt");
  return wallet.signTypedData(domain, types, {...terms, invoicesHash: invoicesHash(proposed)});
}
function makeInvoice(job,output,amount,aOwesB) {
  return { id: id(job), receipt: id(output), amount, aOwesB };
}
module.exports = {types, invoiceType, review, invoicesHash, signClose, makeInvoice};
