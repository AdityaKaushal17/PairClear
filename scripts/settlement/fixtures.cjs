const {parseUnits} = require("ethers");
const {makeInvoice, review} = require("../agents");

function invoice(job, delivery, amount, direction) {
  return makeInvoice(job, delivery, parseUnits(amount, 6), direction);
}
const indexing = () => invoice("index/job-87","index digest: 210","10",true);
const summary = () => invoice("summary/job-12","summary digest: 803","7",false);
const unmatched = () => invoice("index/job-88","claimed delivery without receipt","2",true);

function prepareFixture() {
  const rows = [indexing(), summary(), unmatched()];
  const bookA = new Map([indexing(),summary()].map(row=>[row.id,row]));
  const bookB = new Map([indexing(),summary(),unmatched()].map(row=>[row.id,row]));
  const mutuallyAccepted = review(review(rows,bookA).accepted,bookB).accepted;
  return {rows, acceptedInvoiceIds: mutuallyAccepted.map(row=>row.id)};
}
module.exports = {prepareFixture};
