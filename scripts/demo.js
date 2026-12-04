const fs = require("node:fs");
const {ethers} = require("ethers");
const {setup,mined} = require("./local");
async function run() {
  const { clear,a,b,usd,input,router,poolAddr,terms,domain,invoices,accepted,signatures } = await setup();
  const auth = await signatures();
  const beforeOutput = await usd.balanceOf(b.address), beforeInput = await input.balanceOf(a.address);
  const tx = await mined(clear.settle(terms,accepted,...auth));
  const spent = beforeInput - await input.balanceOf(a.address);
  const received = await usd.balanceOf(b.address) - beforeOutput;
  const rows = [];
  for (const row of invoices) {
    const issuer = row.aOwesB ? b.address:a.address, customer=row.aOwesB?a.address:b.address;
    rows.push({...row, status:await clear.consumed(await clear.invoiceKey(issuer,customer,row.id))?"closed":"open"});
  }
  const fresh = {...terms,nonce:2n};
  let replayRejected = false;
  try { await clear.settle.staticCall(fresh,accepted,...await signatures(fresh)); }
  catch (e) { if(e.revert?.name !== "InvoiceUsed") throw e; replayRejected=true; }
  if (!replayRejected || received!==ethers.parseEther("3") || rows[2].status!=="open") throw Error("Unexpected settlement result");
  const record = {network:"local Hardhat EVM",asset:"demoUSD (18 decimals)",domain,terms,rows,
    signedInvoiceIds:accepted.map(r=>r.id), signatures:auth,digest:await clear.digestOf(terms,accepted),
    transaction:tx.hash,contract:clear.target,pool:poolAddr,router:router.target,
    gross:"17",netReceived:ethers.formatEther(received),fundingSpent:ethers.formatEther(spent),
    unusedInput:ethers.formatEther(terms.maxInput-spent),freshNonceReplayRejected:replayRejected};
  fs.mkdirSync("evidence",{recursive:true});
  fs.writeFileSync("evidence/local-receipt.json",JSON.stringify(record,(_,v)=>typeof v==="bigint"?v.toString():v,2)+"\n");
  require("./render").render(record);
  console.log("Local EVM · 17 demoUSD accepted · creditor received",record.netReceived,"demoUSD");
  console.log("Input spent:",record.fundingSpent,"demoIN. Disputed charge: OPEN. Duplicate invoice: REJECTED.");
  console.log("Receipt saved to evidence/local-receipt.json");
}
run().catch(e=>{console.error(e);process.exitCode=1;});
