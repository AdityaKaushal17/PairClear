const {before,beforeEach,test} = require("node:test");
const assert = require("node:assert/strict");
const {ethers} = require("ethers");
const {setup,mined} = require("../scripts/local");
const {review} = require("../scripts/agents");
const E = ethers.parseEther;
let s,snapshot;
before(async()=>{s=await setup();snapshot=await s.provider.send("evm_snapshot",[]);});
beforeEach(async()=>{await s.provider.send("evm_revert",[snapshot]);snapshot=await s.provider.send("evm_snapshot",[]);});
async function submit(terms=s.terms,rows=s.accepted) {
  return mined(s.clear.settle(terms,rows,...await s.signatures(terms,rows)));
}
function revertedWith(name) {
  return error => {
    const data = error.data ?? error.error?.data;
    return typeof data === "string" && s.clear.interface.parseError(data)?.name === name;
  };
}
async function key(i) {
  const inv=s.invoices[i], {a,b}=s.terms;
  return s.clear.invoiceKey(inv.aOwesB?b:a,inv.aOwesB?a:b,inv.id);
}
test("each agent checks receipts; a disputed line cannot get both signatures",async()=>{
  assert.equal(review(s.invoices,s.bookA).held.length,1);
  assert.equal(review(s.invoices,s.bookB).held.length,0);
  await assert.rejects(s.signatures(s.terms,s.invoices),/Missing accepted/);
});
test("real v3 exact-output swap pays 3, returns unused input and closes only accepted invoices",async()=>{
  const tx=await submit();
  assert(tx.logs.some(l=>l.address.toLowerCase()===s.poolAddr.toLowerCase() &&
    l.topics[0]===ethers.id("Swap(address,address,int256,int256,uint160,uint128,int24)")));
  assert.equal(await s.usd.balanceOf(s.b.address),E("103"));
  const spent=E("100")-await s.input.balanceOf(s.a.address);
  assert(spent>0n && spent<s.terms.maxInput);
  assert.equal(await s.input.balanceOf(s.clear.target),0n);
  assert.equal(await s.input.allowance(s.clear.target,s.router.target),0n);
  for(const i of [0,1,2]) assert.equal(await s.clear.consumed(await key(i)),i<2);
});
test("a failed over-cap swap leaves both invoices and both balances unchanged",async()=>{
  await assert.rejects(submit({...s.terms,maxInput:1n}));
  for (const i of [0,1]) assert.equal(await s.clear.consumed(await key(i)),false);
  assert.equal(await s.input.balanceOf(s.a.address),E("100"));
  assert.equal(await s.usd.balanceOf(s.b.address),E("100"));
});
test("fresh nonce cannot close an old invoice; retry does not pay twice",async()=>{
  await submit();
  await assert.rejects(submit({...s.terms,nonce:2n}),revertedWith("InvoiceUsed"));
  await assert.rejects(submit(),revertedWith("AlreadyClosed"));
  assert.equal(await s.usd.balanceOf(s.b.address),E("103"));
});
test("changed signed cap is refused",async()=>{
  await assert.rejects(s.clear.settle({...s.terms,maxInput:E("9")},s.accepted,...await s.signatures()),revertedWith("MissingConsent"));
});
test("repeated invoice within one statement rolls back",async()=>{
  const rows=[s.accepted[0],s.accepted[0]];
  await assert.rejects(submit(s.terms,rows),revertedWith("InvoiceUsed"));
  assert.equal(await s.clear.consumed(await key(0)),false);
});
test("expired consents cannot settle",async()=>{
  await assert.rejects(submit({...s.terms,expiry:1n}),revertedWith("Expired"));
});
test("direct transfer supports reverse payer direction",async()=>{
  await submit({...s.terms,swap:false,maxInput:E("7")},[s.accepted[1]]);
  assert.equal(await s.usd.balanceOf(s.a.address),E("107"));
});
test("equal obligations close with zero funding and no allowance use",async()=>{
  const rows=[s.accepted[0],{...s.accepted[1],amount:s.accepted[0].amount}];
  const book=new Map(rows.map(row=>[row.id,row]));
  const {signClose}=require("../scripts/agents");
  const terms={...s.terms,maxInput:0n};
  const sigs=await Promise.all([s.a,s.b].map(w=>signClose(w,s.domain,terms,rows,book)));
  await mined(s.clear.settle(terms,rows,...sigs));
  assert.equal(await s.usd.balanceOf(s.b.address),E("100"));
  assert.equal(await s.input.balanceOf(s.a.address),E("100"));
  assert.equal(await s.clear.consumed(await key(0)),true);
});
