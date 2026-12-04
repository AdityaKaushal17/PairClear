const assert = require("node:assert/strict");
const { Interface, AbiCoder, TypedDataEncoder, verifyTypedData, keccak256, getAddress, formatEther, id } = require("ethers");
const { compile } = require("../compile");
const { types, invoiceType } = require("../agents");
const txHash = "0x41e9bddbcfd245385e840496b851e8614a14aeeb74d5b56fd75019a3ba42036f";
const contract = getAddress("0x68aaf1ea323a7b9e54b40bc317ca7db404f2e02f");
const pool = getAddress("0xFeEd501c2B21D315F04946F85fC6416B640240b5");
const usdc = getAddress("0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238");
async function rpc(method,params) {
  const raw = await fetch(process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com", {
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(20000)});
  if (!raw.ok) throw Error("RPC returned HTTP "+raw.status);
  const result = await raw.json();
  if (result.error) throw Error(result.error.message);
  return result.result;
}
async function main() {
  const [chain,tx,receipt] = await Promise.all([rpc("eth_chainId",[]),rpc("eth_getTransactionByHash",[txHash]),rpc("eth_getTransactionReceipt",[txHash])]);
  assert.equal(chain,"0xaa36a7"); assert.equal(receipt?.status,"0x1");
  assert.equal(receipt.transactionHash,txHash); assert.equal(tx.blockHash,receipt.blockHash);
  const api = new Interface(compile().PairClear.abi);
  // MetaMask wrapped this call. Bind the decoded terms to the digest and invoice events
  // emitted by the deployed PairClear address before using them as evidence.
  const selector=api.getFunction("settle").selector.slice(2);
  const matches=[...tx.input.slice(2).matchAll(new RegExp(selector,"g"))].filter(m=>m.index%2===0);
  assert.equal(matches.length,1);
  const callData="0x"+tx.input.slice(2+matches[0].index);
  const [terms,rows,sigA,sigB]=api.decodeFunctionData("settle",callData);
  const coder = AbiCoder.defaultAbiCoder();
  const invoicesHash=keccak256(coder.encode([invoiceType],[rows]));
  const message={...terms.toObject(),invoicesHash},domain={name:"PairClear",version:"1",chainId:11155111,verifyingContract:contract};
  const digest=TypedDataEncoder.hash(domain,types,message);
  assert.equal(verifyTypedData(domain,types,message,sigA),terms.a);assert.equal(verifyTypedData(domain,types,message,sigB),terms.b);
  assert.equal(terms.swap,true);assert.equal(terms.a,getAddress(tx.from));
  assert.deepEqual(rows.map(r=>[r.id,r.amount,r.aOwesB]),[[id("index/job-87"),10000000n,true],[id("summary/job-12"),7000000n,false]]);
  const events=receipt.logs.filter(l=>getAddress(l.address)===contract).map(l=>api.parseLog(l));
  const key=(issuer,customer,invoice)=>keccak256(coder.encode(["address","address","bytes32"],[issuer,customer,invoice]));
  const closedKeys=rows.map(r=>r.aOwesB?key(terms.b,terms.a,r.id):key(terms.a,terms.b,r.id));
  assert.deepEqual(events.filter(e=>e.name==="InvoiceClosed"&&e.args.digest===digest).map(e=>e.args.key),closedKeys);
  const settled=events.find(e=>e.name==="Settled"&&e.args.digest===digest).args;
  assert.equal(settled.payer,terms.a);assert.equal(settled.creditor,terms.b);assert.equal(settled.net,3000000n);assert.equal(settled.gross,17000000n);
  assert(settled.inputSpent>0n&&settled.inputSpent<=terms.maxInput);
  const transfer=new Interface(["event Transfer(address indexed from,address indexed to,uint256 amount)"]);
  const paid=receipt.logs.filter(l=>getAddress(l.address)===usdc&&l.topics[0]===transfer.getEvent("Transfer").topicHash).map(l=>transfer.parseLog(l).args)
    .some(e=>e.from===pool&&e.to===terms.b&&e.amount===settled.net);assert(paid);
  const swapSeen=receipt.logs.some(l=>getAddress(l.address)===pool&&l.topics[0]===id("Swap(address,address,int256,int256,uint160,uint128,int24)"));assert(swapSeen);
  const held=key(terms.b,terms.a,id("index/job-88"));
  const result=await rpc("eth_call",[{to:contract,data:api.encodeFunctionData("consumed",[held])},receipt.blockNumber]);
  assert.equal(api.decodeFunctionResult("consumed",result)[0],false);
  const signedAgreement = process.argv.includes("--include-agreement") ? {
    domain, types, invoiceType, terms:terms.toObject(), rows:rows.map(row=>row.toObject()), signatures:[sigA,sigB]
  } : undefined;
  console.log(JSON.stringify({signedAgreement,network:"Ethereum Sepolia",chainId:11155111,transaction:txHash,block:Number(BigInt(receipt.blockNumber)),blockHash:receipt.blockHash,contract,pool,settlementToken:usdc,payer:terms.a,creditor:terms.b,digest,bothEoaSignaturesVerified:true,closedInvoiceKeys:closedKeys,grossTestUSDC:"17",receivedTestUSDC:"3",spentTestWETH:formatEther(settled.inputSpent),maximumTestWETH:formatEther(terms.maxInput),heldInvoiceKey:held,heldInvoiceConsumedAtSettlementBlock:false,explorer:"https://sepolia.etherscan.io/tx/"+txHash},(_,value)=>typeof value==="bigint"?value.toString():value,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
