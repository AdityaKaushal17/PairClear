"use strict";
async function start() {
  const c = await (await fetch("/config.json")).json();
  const { BrowserProvider, Contract, AbiCoder, TypedDataEncoder, getAddress, formatEther,
    parseEther, keccak256, verifyTypedData, id } = ethers;
  const el = key => document.getElementById(key);
  const status = text => { el("status").textContent = text; };
  const providers = [];
  window.addEventListener("eip6963:announceProvider", event => providers.push(event.detail));
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  const tokenABI = ["function balanceOf(address) view returns(uint256)", "function allowance(address,address) view returns(uint256)",
    "function approve(address,uint256) returns(bool)", "function deposit() payable","event Transfer(address indexed from,address indexed to,uint256 value)"];
  const storageKey = "pairclear-close-" + c.chainId + "-" + c.contract;
  let order = JSON.parse(localStorage.getItem(storageKey) || "null");
  const save = () => localStorage.setItem(storageKey, JSON.stringify(order));
  const rows = c.acceptedInvoiceIds.map(id => c.rows.find(row => row.id === id));
  if (rows.length !== 2 || rows.some(row => !row)) throw Error("This demo requires two accepted invoices.");
  const invoicesHash = keccak256(AbiCoder.defaultAbiCoder().encode([c.invoiceType],[rows]));
  const domain = {name:"PairClear",version:"1",chainId:c.chainId,verifyingContract:c.contract};
  const message = () => ({...order.terms,invoicesHash});
  function render() {
    if (!order) return;
    el("creditor").value = order.terms.b;
    el("terms").textContent = "Creditor: " + order.terms.b + "\nMaximum funding: " + formatEther(order.terms.maxInput) + " test WETH\nExpires: " +
      new Date(Number(order.terms.expiry)*1000).toLocaleString() + "\nPayer signed: " + Boolean(order.a) + " · Creditor signed: " + Boolean(order.b);
    if (order.hash) {
      el("link").href = "https://sepolia.etherscan.io/tx/" + order.hash;
      el("link").hidden = false;
    }
  }
  async function wallet(required) {
    const mm = providers.find(x=>x.info.rdns==="io.metamask")?.provider || window.ethereum;
    if (!mm) throw Error("Open this page in your MetaMask browser.");
    await mm.request({method:"eth_requestAccounts"});
    const chain = "0x" + c.chainId.toString(16);
    if (await mm.request({method:"eth_chainId"}) !== chain)
      await mm.request({method:"wallet_switchEthereumChain",params:[{chainId:chain}]});
    if (await mm.request({method:"eth_chainId"}) !== chain) throw Error("Select Ethereum Sepolia and retry.");
    const provider = new BrowserProvider(mm, c.chainId);
    const signer = await provider.getSigner();
    if (required && getAddress(await signer.getAddress()) !== getAddress(required))
      throw Error("Switch the active MetaMask account to " + required + " and connect it to this site.");
    return {provider,signer,clear:new Contract(c.contract,c.abi,signer),weth:new Contract(c.weth,tokenABI,signer)};
  }
  function active() {
    if (!order) throw Error("Prepare an agreement first.");
    if (order.hash) throw Error("A settlement transaction was submitted. Use Check settlement receipt.");
    if (Date.now()/1000 >= Number(order.terms.expiry)) throw Error("Agreement expired. Get a new quote and sign again.");
  }
  async function prepare() {
    if (order?.hash) throw Error("Use Check settlement receipt for the submitted transaction.");
    const creditor = getAddress(el("creditor").value.trim());
    if (creditor===getAddress(c.payer) || creditor===ethers.ZeroAddress) throw Error("Use a distinct second MetaMask account.");
    const {provider,clear} = await wallet(c.payer);
    const [unit,funding,router,fee] = await Promise.all([clear.unit(),clear.funding(),clear.router(),clear.poolFee()]);
    if (unit!==getAddress(c.usdc)||funding!==getAddress(c.weth)||router!==getAddress(c.router)||fee!==BigInt(c.fee)) throw Error("Contract configuration mismatch.");
    const key = await clear.invoiceKey(creditor,c.payer,rows[0].id);
    if (await clear.consumed(key)) throw Error("The indexing invoice for this pair has already been closed.");
    const quoter = new Contract(c.quoter,["function quoteExactOutputSingle((address,address,uint256,uint24,uint160)) returns(uint256,uint160,uint32,uint256)"],provider);
    const [input] = await quoter.quoteExactOutputSingle.staticCall([c.weth,c.usdc,3000000,c.fee,0]);
    const cap = (input * 102n + 99n)/100n;
    if (cap === 0n || cap > parseEther("0.0001")) throw Error("Current quote exceeds this demo’s 0.0001 test WETH ceiling.");
    const {timestamp} = await provider.getBlock("latest");
    const terms = {a:getAddress(c.payer),b:creditor,nonce:String(timestamp),expiry:String(timestamp+3600),swap:true,maxInput:String(cap)};
    if (TypedDataEncoder.hash(domain,c.types,{...terms,invoicesHash}) !== await clear.digestOf(terms,rows)) throw Error("Agreement digest mismatch.");
    order={terms}; save(); render(); status("Agreement prepared. With Account 1 selected, click Wrap test ETH.");
  }
  async function fund(mode) {
    active();
    const {weth} = await wallet(c.payer);
    const cap = BigInt(order.terms.maxInput);
    const balance = await weth.balanceOf(c.payer);
    if (mode==="wrap") {
      if (balance < cap) await (await weth.deposit({value:cap-balance,chainId:c.chainId})).wait();
      status("Funding balance ready. Click Approve capped WETH."); return;
    }
    if (balance<cap) throw Error("Click Wrap test ETH first.");
    if (await weth.allowance(c.payer,c.contract)<cap)
      await (await weth.approve(c.contract,cap,{chainId:c.chainId})).wait();
    status("Allowance ready. Click Sign as payer.");
  }
  async function sign(role) {
    active();
    const {signer,clear} = await wallet(order.terms[role]);
    const digest = TypedDataEncoder.hash(domain,c.types,message());
    if (await clear.digestOf(order.terms,rows)!==digest) throw Error("Agreement digest mismatch.");
    const signature = await signer.signTypedData(domain,c.types,message());
    if (verifyTypedData(domain,c.types,message(),signature)!==order.terms[role]) throw Error("Unexpected signer.");
    order[role]=signature;save();render();
    status(role==="a"?"Payer signed. Switch to the creditor account and click Sign as creditor.":"Creditor signed. Switch back to Account 1 and click Settle 3 test USDC.");
  }
  async function verify(receipt,clear) {
    if (!receipt) throw Error("The receipt is still pending. Check again shortly.");
    if (receipt.status!==1) {
      delete order.hash; save(); el("link").hidden=true;
      throw Error("The settlement reverted. Prepare a fresh quote before retrying.");
    }
    const digest = TypedDataEncoder.hash(domain,c.types,message());
    const own = receipt.logs.filter(log=>getAddress(log.address)===getAddress(c.contract)).map(log=>clear.interface.parseLog(log));
    const event = own.find(log=>log?.name==="Settled" && log.args.digest===digest);
    const token = new ethers.Interface(tokenABI);
    const paid = receipt.logs.filter(l=>getAddress(l.address)===getAddress(c.usdc) && l.topics[0]===id("Transfer(address,address,uint256)")).map(l=>token.parseLog(l))
      .some(l=>l.args.to===order.terms.b && l.args.value===3000000n);
    const swapped = receipt.logs.some(l=>getAddress(l.address)===getAddress(c.pool) && l.topics[0]===id("Swap(address,address,int256,int256,uint160,uint128,int24)"));
    const heldKey = await clear.invoiceKey(order.terms.b,order.terms.a,c.rows[2].id);
    if (!event || event.args.net!==3000000n || event.args.gross!==17000000n || event.args.creditor!==order.terms.b ||
        own.filter(l=>l?.name==="InvoiceClosed" && l.args.digest===digest).length!==2 || !paid || !swapped ||
        await clear.consumed(heldKey,{blockTag:receipt.blockNumber})) throw Error("Receipt found. Evidence checks were incomplete. Inspect the transaction link.");
    status("Confirmed: 2 invoices closed, 3 test USDC transferred to the creditor, disputed invoice open.\nTransaction: "+receipt.hash);
  }
  async function settle() {
    if (order?.hash) return check();
    active();
    if (!order.a||!order.b) throw Error("Both accounts must sign the prepared agreement first.");
    const {clear} = await wallet(c.payer);
    const args=[order.terms,rows,order.a,order.b];
    await clear.settle.staticCall(...args);
    const tx = await clear.settle(...args,{chainId:c.chainId});
    order.hash=tx.hash;save();render();status("Submitted. Waiting for the settlement receipt.");
    await verify(await tx.wait(),clear);
  }
  async function check() {
    if (!order?.hash) throw Error("No submitted settlement is saved in this browser.");
    const {provider,clear}=await wallet();
    await verify(await provider.getTransactionReceipt(order.hash),clear);
  }
  const actions={prepare,wrap:()=>fund("wrap"),approve:()=>fund("approve"),signA:()=>sign("a"),signB:()=>sign("b"),settle,verify:check};
  for (const [key,action] of Object.entries(actions)) el(key).onclick=async()=>{
    Object.keys(actions).forEach(k=>el(k).disabled=true);
    try {status("Checking Ethereum Sepolia. Review any request in MetaMask."); await action();}
    catch(error){status(error.shortMessage || error.message || String(error));}
    finally {Object.keys(actions).forEach(k=>el(k).disabled=false);}
  };
  render();
}
start().catch(e=>document.getElementById("status").textContent=e.message);
