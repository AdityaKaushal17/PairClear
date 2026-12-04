const fs = require("node:fs");
const path = require("node:path");
const solc = require("solc");
const root = path.join(__dirname, "..");
function compile() {
  const sources = Object.fromEntries(["contracts/PairClear.sol", "contracts/test/Fixtures.sol"].map(file =>
    [file, { content: fs.readFileSync(path.join(root, file), "utf8") }]));
  const input = { language: "Solidity", sources, settings: {
    optimizer: { enabled: true, runs: 200 }, viaIR: true, evmVersion: "paris",
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } }
  }};
  const result = JSON.parse(solc.compile(JSON.stringify(input), { import: name => ({
    contents: fs.readFileSync(require.resolve(name, {paths: [root]}), "utf8")
  }) }));
  const errors = (result.errors || []).filter(e => e.severity === "error");
  if (errors.length) throw Error(errors.map(e => e.formattedMessage).join("\n"));
  const artifacts = {};
  for (const file of Object.keys(sources)) for (const [name,c] of Object.entries(result.contracts[file])) {
    if (c.evm.bytecode.object) artifacts[name] = { abi: c.abi, bytecode: "0x"+c.evm.bytecode.object };
  }
  return artifacts;
}
module.exports = { compile };
if (require.main === module) console.log("Compiled:", Object.keys(compile()).join(", "));
