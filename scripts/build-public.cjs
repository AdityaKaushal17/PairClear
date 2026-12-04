const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const record = JSON.parse(read("evidence/sepolia-agreement.json"));
const template = read("viewer/public.html");
const bundle = fs.readFileSync(path.join(path.dirname(require.resolve("ethers")), "../dist/ethers.umd.min.js"), "utf8");
const html = template.replace("/*ETHERS*/", () => "/*\n"+read("viewer/ethers.LICENSE")+"\n*/\n"+bundle)
  .replace("/*DATA*/", () => JSON.stringify(record).replaceAll("<", "\\u003c"));
fs.writeFileSync(path.join(root, "docs/index.html"), html);
