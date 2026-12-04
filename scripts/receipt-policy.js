// Both the Node signing workers and the offline receipt viewer use this rule.
function receiptIssue(invoice, observed) {
  if (!observed) return "missing";
  if (observed.receipt !== invoice.receipt) return "output";
  if (observed.amount !== invoice.amount) return "amount";
  if (observed.aOwesB !== invoice.aOwesB) return "direction";
  return null;
}

function review(invoices, receipts) {
  const accepted = [];
  const held = [];
  for (const invoice of invoices) {
    if (receiptIssue(invoice, receipts.get(invoice.id))) held.push(invoice);
    else accepted.push(invoice);
  }
  return {accepted, held};
}

if (typeof module !== "undefined" && module.exports) module.exports = {receiptIssue, review};
