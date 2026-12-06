const {test} = require("node:test");
const assert = require("node:assert/strict");
const {ethers} = require("ethers");
const {setup} = require("../scripts/local");
const {runAutopilot} = require("../scripts/autopilot");

test("autopilot settles on its own, quotes the v3 pool to the wei, closes late receipts and keeps disputes open", async () => {
  const ctx = await setup();
  const before = await ctx.usd.balanceOf(ctx.b.address);
  const run = await runAutopilot({ctx, rounds: 6, seed: 7});
  assert(run.settlements.length >= 2, "expected several autonomous settlements");
  for (const s of run.settlements) {
    assert.equal(s.quoteErrorWei, 0n, "pool-state quote must equal the router's actual input");
    assert.equal(s.received, s.net, "creditor receives exactly the net balance");
    assert(s.spent <= s.maxInput);
  }
  // A was the net payer in every settlement of this seed, so B's demoUSD rose by the total net.
  assert.equal((await ctx.usd.balanceOf(ctx.b.address)) - before, run.summary.netMoved);
  assert(run.summary.grossClosed > run.summary.netMoved, "netting moved less than the gross obligations");
  // The late receipt was held, then closed in a later settlement.
  const held1 = run.ledger[0].held.map(h => h.job);
  assert(held1.includes("index/late-receipt"));
  assert(!run.stillOpen.some(h => h.job === "index/late-receipt"));
  // The mismatched delivery never gets both signatures.
  assert.deepEqual(run.stillOpen, [{job: "summary/disputed-output", issue: "output"}]);
  assert.equal(await ctx.input.balanceOf(ctx.clear.target), 0n, "no funding left in the contract");
});

test("payer refuses to sign when the swap costs more than its policy, and nothing moves on chain", async () => {
  const ctx = await setup();
  const before = await ctx.usd.balanceOf(ctx.b.address);
  const run = await runAutopilot({ctx, rounds: 4, seed: 7, policy: {maxCostBps: 10n}});
  assert.equal(run.settlements.length, 0);
  assert(run.ledger.some(e => /payer refused: swap cost \d+ bps > 10 bps/.test(e.decision.reason)));
  assert.equal(await ctx.usd.balanceOf(ctx.b.address), before);
});

test("payer refuses a ceiling above its per-settlement budget", async () => {
  const ctx = await setup();
  const run = await runAutopilot({ctx, rounds: 3, seed: 7, policy: {maxInputPerSettle: ethers.parseEther("1")}});
  assert.equal(run.settlements.length, 0);
  assert(run.ledger.some(e => /above budget/.test(e.decision.reason)));
});
