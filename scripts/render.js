const fs = require("node:fs");
const path = require("node:path");
const { types, invoiceType } = require("./agents");
function render(record) {
  const base = path.join(__dirname,"..");
  const template = fs.readFileSync(path.join(base,"viewer/receipt.html"),"utf8");
  const bundle = fs.readFileSync(path.join(path.dirname(require.resolve("ethers")),"../dist/ethers.umd.min.js"),"utf8");
  const license = fs.readFileSync(path.join(base, "viewer/ethers.LICENSE"), "utf8");
  const data = JSON.stringify({record,types,invoiceType},(_,v)=>typeof v==="bigint"?v.toString():v).replaceAll("<","\\u003c");
  fs.writeFileSync("evidence/PairClear-Receipt.html",template.replace("/*ETHERS*/",()=>"/*\n"+license+"\n*/\n"+bundle).replace("/*DATA*/",()=>data));
}
module.exports={render};
