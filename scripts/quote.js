// Read-only check. All eth_call reads are pinned to the same Sepolia block.
const { Interface, ZeroAddress, formatUnits, parseUnits } = require("ethers");
const fs = require("node:fs");
const endpoint = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const addresses = {
  factory:"0x0227628f3F023bb0B980b67D528571c95c6DaC1c", quoter:"0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3",
  router:"0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E", weth:"0xfff9976782d46cc05630d1f6ebab18b2324d6b14",
  usdc:"0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238"
};
async function rpc(method,params) {
  const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(18000)});
  if (!res.ok) throw Error("RPC HTTP "+res.status);
  const data=await res.json();
  if(data.error) throw Error(data.error.message);
  return data.result;
}
async function read(to,sig,fn,args,block) {
  const abi=new Interface([sig]);
  const value=await rpc("eth_call",[{to,data:abi.encodeFunctionData(fn,args)},block]);
  return abi.decodeFunctionResult(fn,value);
}
async function main() {
  if(BigInt(await rpc("eth_chainId",[]))!==11155111n) throw Error("Expected Ethereum Sepolia");
  const block=await rpc("eth_blockNumber",[]);
  const [decimals]=await read(addresses.usdc,"function decimals() view returns (uint8)","decimals",[],block);
  const out=parseUnits("3",Number(decimals));
  const trials=await Promise.all([100,500,3000,10000].map(async fee=>{
    const [pool]=await read(addresses.factory,"function getPool(address,address,uint24) view returns (address)",
      "getPool",[addresses.weth,addresses.usdc,fee],block);
    if(pool===ZeroAddress) return {fee,pool,status:"pool absent"};
    try{
      const [amountIn]=await read(addresses.quoter,
        "function quoteExactOutputSingle((address tokenIn,address tokenOut,uint256 amount,uint24 fee,uint160 sqrtPriceLimitX96)) returns(uint256,uint160,uint32,uint256)",
        "quoteExactOutputSingle",[[addresses.weth,addresses.usdc,out,fee,0]],block);
      return {fee,pool,status:"quoted",wethIn:formatUnits(amountIn,18),weiIn:amountIn.toString()};
    }catch(e){return {fee,pool,status:"quote unavailable",reason:e.message};}
  }));
  const record={network:"Ethereum Sepolia",block:Number(BigInt(block)),readOnly:true,addresses,output:"3 test USDC",trials};
  console.log(JSON.stringify(record,null,2));
  fs.mkdirSync("evidence",{recursive:true});
  fs.writeFileSync("evidence/sepolia-quote.json",JSON.stringify(record,null,2)+"\n");
  if (!trials.some(t=>t.status==="quoted")) process.exitCode=2;
}
main().catch(e=>{console.error("Quote probe:",e.message,e.cause?.message||"");process.exitCode=1;});
