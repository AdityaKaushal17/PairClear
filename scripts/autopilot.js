// PairClear Autopilot: two service agents run several rounds with no human in the loop.
// Each round they log jobs, reconcile receipts, hold disputed invoices until evidence arrives,
// price the Uniswap v3 exact-output swap from pool state, and settle only when their policy says so.
const fs = require("node:fs");
const { ethers } = require("ethers");
const { setup, mined } = require("./local");
const { signClose, makeInvoice, review } = require("./agents");
const { receiptIssue } = require("./receipt-policy");

const E = ethers.parseEther;
const Q96 = 2n ** 96n;
const ceilDiv = (a, b) => (a + b - 1n) / b;

const DEFAULT_POLICY = {
  minGross: E("15"),        // settle once this much accepted gross obligation is waiting
  maxAgeRounds: 3,          // or once the oldest accepted invoice has waited this many rounds
  maxCostBps: 100n,         // payer refuses if fee + price impact exceed this vs the pool mid price
  slippageBps: 50n,         // signed input ceiling = quote + this buffer
  maxInputPerSettle: E("25") // payer never signs a ceiling above this
};

// Deterministic PRNG so every run and every test is reproducible.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/// Exact-output quote computed from v3 pool state (single active range, as in the local pool).
/// Mirrors SqrtPriceMath rounding so the result can be compared to the router to the wei.
async function quoteExactOutput(pool, tokenIn, amountOut, fee) {
  const [slot0, L, token0] = await Promise.all([pool.slot0(), pool.liquidity(), pool.token0()]);
  const sqrtP = slot0[0];
  const zeroForOne = tokenIn.toLowerCase() === token0.toLowerCase();
  let sqrtNext, amountIn;
  if (zeroForOne) {
    sqrtNext = sqrtP - ceilDiv(amountOut * Q96, L);
    amountIn = ceilDiv(ceilDiv(L * Q96 * (sqrtP - sqrtNext), sqrtP), sqrtNext);
  } else {
    sqrtNext = ceilDiv(L * Q96 * sqrtP, L * Q96 - amountOut * sqrtP);
    amountIn = ceilDiv(L * (sqrtNext - sqrtP), Q96);
  }
  amountIn += ceilDiv(amountIn * BigInt(fee), 1_000_000n - BigInt(fee));
  // Value of amountOut at the mid price, in input units, to express total cost in bps.
  const p = sqrtP * sqrtP; // token1/token0 scaled by Q96^2
  const midIn = zeroForOne ? (amountOut * Q96 * Q96) / p : (amountOut * p) / (Q96 * Q96);
  const costBps = ((amountIn - midIn) * 10_000n) / midIn;
  return { amountIn, costBps, sqrtPriceBefore: sqrtP, sqrtPriceAfter: sqrtNext };
}

// Scripted events on top of random traffic, so every run shows a late receipt and a real dispute.
function jobFeed(rounds, seed) {
  const r = rng(seed); const jobs = [];
  for (let round = 1; round <= rounds; round++) {
    const n = 1 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) {
      const aOwesB = r() < 0.55; // B indexes for A slightly more often than A summarises for B
      jobs.push({ round, job: `${aOwesB ? "index" : "summary"}/r${round}-${k}`,
        amount: E(String(2 + Math.floor(r() * 7))), aOwesB, arrives: round, mismatch: false });
    }
  }
  jobs.push({ round: 1, job: "index/late-receipt", amount: E("4"), aOwesB: true, arrives: 3, mismatch: false });
  jobs.push({ round: 2, job: "summary/disputed-output", amount: E("2"), aOwesB: false, arrives: 2, mismatch: true });
  return jobs.sort((x, y) => x.round - y.round);
}

async function runAutopilot({ rounds = 6, seed = 7, policy = {}, ctx, log = () => {} } = {}) {
  const pol = { ...DEFAULT_POLICY, ...policy };
  const s = ctx || await setup();
  const { clear, usd, input, a, b, domain, provider, poolAddr } = s;
  const pool = new ethers.Contract(poolAddr, [
    "function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)",
    "function liquidity() view returns (uint128)", "function token0() view returns (address)"], provider);
  const fee = Number(await clear.poolFee());
  const bookA = new Map(), bookB = new Map();
  const issued = new Map();          // invoice id -> {invoice, round, job}
  const feed = jobFeed(rounds, seed);
  const ledger = []; const settlements = [];
  let nonce = 100n;

  for (let round = 1; round <= rounds; round++) {
    const events = [];
    // 1. Work happens. The issuer always holds its own receipt; the customer's copy may be late or differ.
    for (const j of feed.filter(x => x.round === round)) {
      const inv = makeInvoice(j.job, `${j.job} output`, j.amount, j.aOwesB);
      issued.set(inv.id, { invoice: inv, round, job: j.job, spec: j });
      (j.aOwesB ? bookB : bookA).set(inv.id, { ...inv });
      events.push(`job ${j.job}: ${ethers.formatEther(j.amount)} owed by ${j.aOwesB ? "A" : "B"}`);
    }
    for (const { invoice, spec } of issued.values()) {
      if (spec.arrives !== round) continue;
      const customerBook = spec.aOwesB ? bookA : bookB;
      customerBook.set(invoice.id, spec.mismatch ? { ...invoice, receipt: ethers.id("different output") } : { ...invoice });
      if (spec.round !== round) events.push(`late receipt arrived for ${spec.job}`);
    }

    // 2. Reconcile every open invoice against both books.
    const open = [];
    for (const [id, rec] of issued) {
      const key = await clear.invoiceKey(rec.invoice.aOwesB ? b.address : a.address,
        rec.invoice.aOwesB ? a.address : b.address, id);
      if (!(await clear.consumed(key))) open.push(rec);
    }
    const rows = open.map(r => r.invoice);
    const accepted = review(review(rows, bookA).accepted, bookB).accepted;
    const held = open.filter(r => !accepted.includes(r.invoice)).map(r => {
      const issue = receiptIssue(r.invoice, bookA.get(r.invoice.id)) || receiptIssue(r.invoice, bookB.get(r.invoice.id));
      return { job: r.job, issue };
    });

    // 3. Decide whether settling now is worth it.
    let ab = 0n, ba = 0n;
    for (const inv of accepted) inv.aOwesB ? (ab += inv.amount) : (ba += inv.amount);
    const gross = ab + ba, net = ab >= ba ? ab - ba : ba - ab;
    const [payer, creditor] = ab >= ba ? [a, b] : [b, a];
    const oldest = Math.min(...accepted.map(inv => issued.get(inv.id).round), round);
    const lastRound = round === rounds;
    let decision;
    if (!accepted.length) decision = { action: "wait", reason: "nothing accepted by both books" };
    else if (gross < pol.minGross && round - oldest < pol.maxAgeRounds && !lastRound)
      decision = { action: "wait", reason: `gross ${ethers.formatEther(gross)} below ${ethers.formatEther(pol.minGross)}, oldest waited ${round - oldest} round(s)` };
    else decision = { action: "settle", reason: lastRound ? "final round flush" :
      gross >= pol.minGross ? "gross threshold reached" : "age threshold reached" };

    // 4. Price the swap from pool state and apply the payer's cost policy.
    let quote = null, terms = null;
    if (decision.action === "settle") {
      const block = await provider.getBlock("latest");
      if (net === 0n) {
        terms = { a: a.address, b: b.address, nonce: nonce++, expiry: BigInt(block.timestamp + 600), swap: false, maxInput: 0n };
      } else {
        quote = await quoteExactOutput(pool, input.target, net, fee);
        const maxInput = quote.amountIn + (quote.amountIn * pol.slippageBps) / 10_000n + 1n;
        if (quote.costBps > pol.maxCostBps)
          decision = { action: "wait", reason: `payer refused: swap cost ${quote.costBps} bps > ${pol.maxCostBps} bps policy` };
        else if (maxInput > pol.maxInputPerSettle)
          decision = { action: "wait", reason: `payer refused: ceiling ${ethers.formatEther(maxInput)} above budget` };
        else terms = { a: a.address, b: b.address, nonce: nonce++, expiry: BigInt(block.timestamp + 600), swap: true, maxInput };
      }
    }

    // 5. Both agents sign independently against their own books; the creditor submits as keeper.
    let settlement = null;
    if (terms) {
      const sigs = await Promise.all([signClose(a, domain, terms, accepted, bookA), signClose(b, domain, terms, accepted, bookB)]);
      const credBefore = await usd.balanceOf(creditor.address), payBefore = await input.balanceOf(payer.address);
      const receipt = await mined(clear.connect(creditor).settle(terms, accepted, ...sigs));
      const received = (await usd.balanceOf(creditor.address)) - credBefore;
      const spent = payBefore - (await input.balanceOf(payer.address));
      settlement = { round, tx: receipt.hash, gasUsed: receipt.gasUsed, invoices: accepted.length,
        gross, net, received, payer: payer === a ? "A" : "B", maxInput: terms.maxInput, spent,
        quotedInput: quote?.amountIn ?? 0n, quoteErrorWei: quote ? spent - quote.amountIn : 0n,
        costBps: quote?.costBps ?? 0n };
      settlements.push(settlement);
    }
    const entry = { round, events, accepted: accepted.length, held, gross, net, decision, settlement };
    ledger.push(entry);
    log(entry);
  }

  const totalGross = settlements.reduce((x, s) => x + s.gross, 0n);
  const totalNet = settlements.reduce((x, s) => x + s.net, 0n);
  const stillOpen = ledger.at(-1).held;
  return { policy: pol, ledger, settlements, stillOpen,
    summary: { rounds, settlements: settlements.length, invoicesClosed: settlements.reduce((x, s) => x + s.invoices, 0),
      grossClosed: totalGross, netMoved: totalNet,
      compressionPct: totalGross ? Number(((totalGross - totalNet) * 10_000n) / totalGross) / 100 : 0,
      maxQuoteErrorWei: settlements.reduce((m, s) => (s.quoteErrorWei > m ? s.quoteErrorWei : m), 0n),
      disputesOpen: stillOpen.length } };
}

const fmt = v => ethers.formatEther(v);
function printEntry(e) {
  console.log(`\n── round ${e.round} ──`);
  for (const ev of e.events) console.log("  ·", ev);
  for (const h of e.held) console.log(`  hold ${h.job}: ${h.issue} receipt`);
  console.log(`  accepted ${e.accepted} invoice(s), gross ${fmt(e.gross)}, net ${fmt(e.net)} → ${e.decision.action.toUpperCase()} (${e.decision.reason})`);
  const s = e.settlement;
  if (s) console.log(`  settled ${s.invoices} invoice(s): ${s.payer} paid ${fmt(s.received)} demoUSD via v3 for ${fmt(s.spent)} demoIN` +
    ` (cap ${fmt(s.maxInput)}, quote off by ${s.quoteErrorWei} wei, cost ${s.costBps} bps) tx ${s.tx.slice(0, 12)}…`);
}

if (require.main === module) {
  const rounds = Number(process.argv[2] || 6), seed = Number(process.argv[3] || 7);
  runAutopilot({ rounds, seed, log: printEntry }).then(run => {
    const S = run.summary;
    console.log(`\nAutopilot: ${S.settlements} settlement(s), ${S.invoicesClosed} invoices closed, ` +
      `${fmt(S.grossClosed)} gross settled with ${fmt(S.netMoved)} moved (${S.compressionPct}% less transferred), ` +
      `max quote error ${S.maxQuoteErrorWei} wei, ${S.disputesOpen} dispute(s) still open.`);
    fs.mkdirSync("evidence", { recursive: true });
    fs.writeFileSync("evidence/autopilot-run.json",
      JSON.stringify({ network: "local Hardhat EVM", rounds, seed, ...run }, (_, v) => typeof v === "bigint" ? v.toString() : v, 2) + "\n");
    console.log("Run saved to evidence/autopilot-run.json");
  }).catch(e => { console.error(e); process.exitCode = 1; });
}

module.exports = { runAutopilot, quoteExactOutput, jobFeed, DEFAULT_POLICY };
