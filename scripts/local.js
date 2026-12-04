const { ethers } = require("ethers");
const hre = require("hardhat");
const { compile } = require("./compile");
const {signClose, makeInvoice, review} = require("./agents");
const factoryArtifact = require("./upstream/UniswapV3Factory.json");
const routerArtifact = require("./upstream/SwapRouter02.json");
const U = ethers.parseEther;
async function mined(tx) { return (await tx).wait(); }

async function setup() {
  const provider = new ethers.BrowserProvider(hre.network.provider);
  provider.pollingInterval = 10;
  const [deployer,a,b] = await Promise.all([0,1,2].map(i=>provider.getSigner(i)));
  const built = compile();
  async function deploy(artifact,...args) {
    const contract = await new ethers.ContractFactory(artifact.abi, artifact.bytecode,deployer).deploy(...args);
    await contract.waitForDeployment();
    return contract;
  }
  const usd = await deploy(built.DemoToken,"demoUSD");
  const input = await deploy(built.DemoToken,"demoIN");
  const factory = await deploy(factoryArtifact);
  const router = await deploy(routerArtifact,ethers.ZeroAddress,factory.target,ethers.ZeroAddress,ethers.ZeroAddress);
  const fee = 3000;
  await mined(factory.createPool(input.target,usd.target,fee));
  const poolAddr = await factory.getPool(input.target,usd.target,fee);
  const pool = new ethers.Contract(poolAddr,["function initialize(uint160)","function token0() view returns(address)"],deployer);
  await mined(pool.initialize(2n**96n));
  const token0 = (await pool.token0()) === usd.target ? usd : input;
  const token1 = token0 === usd ? input : usd;
  const lp = await deploy(built.DemoLP,poolAddr,token0.target,token1.target);
  for (const token of [usd,input]) await mined(token.transfer(lp.target,U("4000")));
  await mined(lp.seed());
  const clear = await deploy(built.PairClear,usd.target,input.target,router.target,fee);
  for (const wallet of [a,b]) for (const token of [usd,input]) {
    await mined(token.transfer(wallet.address,U("100")));
    await mined(token.connect(wallet).approve(clear.target,U("100")));
  }
  const block = await provider.getBlock("latest");
  const terms = { a:a.address,b:b.address,nonce:1n,expiry:BigInt(block.timestamp+3600),swap:true,maxInput:U("4") };
  const domain = {name:"PairClear",version:"1",chainId:(await provider.getNetwork()).chainId,verifyingContract:clear.target};
  const invoices = [makeInvoice("index/job-87","index digest: 210",U("10"),true),
    makeInvoice("summary/job-12","summary digest: 803",U("7"),false),
    makeInvoice("index/job-88","claimed delivery without receipt",U("2"),true)];
  // Independent fixture books model what each peer observed for the disputed delivery.
  const bookA = new Map(invoices.slice(0,2).map(x=>[x.id,{...x}]));
  const bookB = new Map(invoices.map(x=>[x.id,{...x}]));
  const accepted = review(review(invoices,bookA).accepted,bookB).accepted;
  async function signatures(t=terms, rows=accepted) {
    return Promise.all([signClose(a,domain,t,rows,bookA),signClose(b,domain,t,rows,bookB)]);
  }
  return {provider,clear,usd,input,poolAddr,router,a,b,terms,domain,invoices,accepted,signatures,bookA,bookB};
}
module.exports={setup,mined};
