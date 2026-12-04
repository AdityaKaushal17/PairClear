const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { compile } = require("../compile");
const { types, invoiceType, makeInvoice } = require("../agents");
const { parseUnits } = require("ethers");
const host = "127.0.0.1:4180";
const config = {
  chainId: 11155111,
  contract: "0x68aaf1ea323a7b9e54b40bc317ca7db404f2e02f",
  payer: "0x9B1a8f2E2f16C77C2F97024378515059E0549374",
  weth: "0xfff9976782d46cc05630d1f6ebab18b2324d6b14",
  usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
  router: "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E",
  quoter: "0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3",
  pool: "0xFeEd501c2B21D315F04946F85fC6416B640240b5",
  fee: 100, abi: compile().PairClear.abi, types, invoiceType,
  rows: [
    makeInvoice("index/job-87","index digest: 210",parseUnits("10",6),true),
    makeInvoice("summary/job-12","summary digest: 803",parseUnits("7",6),false),
    makeInvoice("index/job-88","claimed delivery without receipt",parseUnits("2",6),true)
  ]
};
const json = JSON.stringify(config, (_,v)=>typeof v==="bigint"?v.toString():v);
const routes = new Map([
  ["/",["text/html",fs.readFileSync(path.join(__dirname,"settle.html"))]],
  ["/app.js",["text/javascript",fs.readFileSync(path.join(__dirname,"app.js"))]],
  ["/ethers.js",["text/javascript",fs.readFileSync(path.join(path.dirname(require.resolve("ethers")),"../dist/ethers.umd.min.js"))]],
  ["/config.json",["application/json",json]]
]);
const server = http.createServer((req,res)=>{
  const route = req.headers.host === host && req.method === "GET" && routes.get(req.url);
  if (!route) {res.writeHead(404).end();return;}
  res.writeHead(200,{"Content-Type":route[0],"Cache-Control":"no-store","X-Frame-Options":"DENY","X-Content-Type-Options":"nosniff"}).end(route[1]);
});
server.on("error", e=>{console.error(e.message);process.exitCode=1});
server.listen(4180,"127.0.0.1",()=>console.log("Open http://"+host+" in your MetaMask browser. Leave this terminal open."));
