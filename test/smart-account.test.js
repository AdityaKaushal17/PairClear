const {before,test} = require("node:test");
const assert = require("node:assert/strict");
const {ethers} = require("ethers");
const {setup,mined} = require("../scripts/local");
const {compile} = require("../scripts/compile");
const {signClose} = require("../scripts/agents");
const E = ethers.parseEther;
let s, account;
before(async()=>{
  s = await setup();
  const deployer = await s.provider.getSigner(0);
  const {AgentAccount} = compile();
  account = await new ethers.ContractFactory(AgentAccount.abi,AgentAccount.bytecode,deployer).deploy(s.a.address);
  await account.waitForDeployment();
  for (const t of [s.usd,s.input]) {
    await mined(t.connect(s.a).transfer(account.target,E("50")));
    await mined(account.connect(s.a).approve(t.target,s.clear.target,E("50")));
  }
});
test("an agent running as an ERC-1271 smart account settles through the v3 swap", async()=>{
  const terms = {...s.terms, a: account.target, nonce: 7n};
  const sigs = await Promise.all([signClose(s.a,s.domain,terms,s.accepted,s.bookA),signClose(s.b,s.domain,terms,s.accepted,s.bookB)]);
  const before = await s.usd.balanceOf(s.b.address);
  await mined(s.clear.settle(terms,s.accepted,...sigs));
  assert.equal(await s.usd.balanceOf(s.b.address)-before, E("3"));
  assert(await s.input.balanceOf(account.target) < E("50"), "the smart account funded the swap");
  assert.equal(await s.input.balanceOf(s.clear.target), 0n);
});
test("a signature from a key that does not own the smart account is refused", async()=>{
  const terms = {...s.terms, a: account.target, nonce: 8n};
  const forged = await signClose(s.b,s.domain,terms,s.accepted,s.bookA);
  const sigB = await signClose(s.b,s.domain,terms,s.accepted,s.bookB);
  await assert.rejects(s.clear.settle(terms,s.accepted,forged,sigB), e => {
    const data = e.data ?? e.error?.data;
    return s.clear.interface.parseError(data)?.name === "MissingConsent";
  });
});
