const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const record = JSON.parse(read("evidence/sepolia-agreement.json"));
const {prepareFixture} = require("./settlement/fixtures.cjs");
const held = prepareFixture().rows.find(row => !record.signedAgreement.rows.some(signed => signed.id === row.id));
const heldInvoice = {...held, amount: held.amount.toString()};
const template = read("viewer/public.html");
const bundle = fs.readFileSync(path.join(path.dirname(require.resolve("ethers")), "../dist/ethers.umd.min.js"), "utf8");
const html = template.replace("/*ETHERS*/", () => "/*\n"+read("viewer/ethers.LICENSE")+"\n*/\n"+bundle)
  .replace("/*POLICY*/", () => read("scripts/receipt-policy.js"))
  .replace("/*DATA*/", () => JSON.stringify({...record, heldInvoice}).replaceAll("<", "\\u003c"));
fs.writeFileSync(path.join(root, "docs/index.html"), html);
