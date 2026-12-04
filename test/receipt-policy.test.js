const test = require("node:test");
const assert = require("node:assert/strict");
const {receiptIssue, review} = require("../scripts/receipt-policy");
const {prepareFixture} = require("../scripts/settlement/fixtures.cjs");

test("receipt diagnostics and the signing policy agree on every demo mismatch", () => {
  const {rows, acceptedInvoiceIds} = prepareFixture();
  const [first, second, held] = rows;
  assert.deepEqual(acceptedInvoiceIds, [first.id, second.id]);
  for (const [expected, row] of [
    ["missing", undefined],
    ["amount", {...held, amount: 1000000n}],
    ["output", {...held, receipt: first.receipt}],
    ["direction", {...held, aOwesB: false}],
    [null, {...held}]
  ]) {
    const book = new Map([first, second].map(invoice => [invoice.id, invoice]));
    if (row) book.set(row.id, row);
    assert.equal(receiptIssue(held, book.get(held.id)), expected);
    const result = review(rows, book);
    assert.deepEqual(result.accepted, expected === null ? rows : [first, second]);
    assert.deepEqual(result.held, expected === null ? [] : [held]);
  }
});
