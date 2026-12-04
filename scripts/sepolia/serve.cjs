const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { AbiCoder, concat } = require("ethers");
const { compile } = require("../compile");

const port = 4179;
const endpoint = "127.0.0.1:" + port;
const types = ["address", "address", "address", "uint24"];
const args = [
  "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
  "0xfff9976782d46cc05630d1f6ebab18b2324d6b14",
  "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E",
  100
];
const data = concat([compile().PairClear.bytecode, AbiCoder.defaultAbiCoder().encode(types, args)]);
const routes = new Map([
  ["/", ["text/html", fs.readFileSync(path.join(__dirname, "deploy.html"))]],
  ["/deploy.js", ["text/javascript", fs.readFileSync(path.join(__dirname, "deploy.js"))]],
  ["/contract.json", ["application/json", JSON.stringify({ args, data })]]
]);
const server = http.createServer((req, res) => {
  const route = req.headers.host === endpoint && req.method === "GET" && routes.get(req.url);
  if (!route) { res.writeHead(404).end(); return; }
  res.writeHead(200, {"Content-Type": route[0], "Cache-Control":"no-store",
    "X-Frame-Options":"DENY","X-Content-Type-Options":"nosniff"});
  res.end(route[1]);
});
server.on("error", error => { console.error(error.message); process.exitCode = 1; });
server.listen(port, "127.0.0.1", () => console.log("Open http://" + endpoint + " in your MetaMask browser. Ctrl+C stops the server."));
