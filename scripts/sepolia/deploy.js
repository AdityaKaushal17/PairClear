"use strict";
async function initialize() {
  const config = await (await fetch("/contract.json")).json();
  const node = id => document.getElementById(id);
  const status = message => { node("status").textContent = message; };
  const chainId = "0xaa36a7";
  const key = "pairclear.sepolia.deployment.v1";
  const available = [];
  window.addEventListener("eip6963:announceProvider", event => available.push(event.detail));
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  const provider = () => available.find(item => item.info.rdns === "io.metamask")?.provider ?? window.ethereum;
  let account;
  let busy = false;
  node("args").textContent = ["Test USDC", "Test WETH", "SwapRouter02", "Pool fee"].map((label, i) => label + "  " + config.args[i]).join("\n");

  async function showReceipt(wallet, hash) {
    const link = node("explorer");
    link.href = "https://sepolia.etherscan.io/tx/" + hash;
    link.hidden = false;
    node("deploy").disabled = true;
    status("Transaction submitted. Waiting for a Sepolia receipt.\n" + hash);
    for (let attempt = 0; attempt < 90; ++attempt) {
      if (await wallet.request({method: "eth_chainId"}) !== chainId) throw Error("Switch back to Ethereum Sepolia to check the receipt.");
      const receipt = await wallet.request({method:"eth_getTransactionReceipt", params:[hash]});
      if (receipt) {
        if (receipt.status !== "0x1" || !receipt.contractAddress) {
          localStorage.removeItem(key);
          throw Error("Deployment reverted. Reconnect to prepare a new attempt.");
        }
        status("PairClear deployed on Ethereum Sepolia.\nContract address: " + receipt.contractAddress + "\nTransaction: " + hash);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    status("Still pending. Check the explorer or reconnect to look up the same transaction.\n" + hash);
  }

  async function connect() {
    const wallet = provider();
    if (!wallet) throw Error("Open this page in your MetaMask-enabled browser.");
    [account] = await wallet.request({method:"eth_requestAccounts"});
    if (await wallet.request({method:"eth_chainId"}) !== chainId)
      await wallet.request({method:"wallet_switchEthereumChain", params:[{chainId}]});
    if (await wallet.request({method:"eth_chainId"}) !== chainId) throw Error("Select Ethereum Sepolia and reconnect.");
    const existing = localStorage.getItem(key);
    if (existing) return showReceipt(wallet, existing);
    const balance = BigInt(await wallet.request({method:"eth_getBalance", params:[account, "latest"]}));
    if (!balance) throw Error("This account has zero Sepolia ETH. Use a testnet faucet, then reconnect.");
    node("deploy").disabled = false;
    status("Ethereum Sepolia connected.\nDeployer: " + account + "\nReview the deployment when ready.");
  }

  async function deploy() {
    const wallet = provider();
    if (localStorage.getItem(key)) return showReceipt(wallet, localStorage.getItem(key));
    const [current] = await wallet.request({method:"eth_accounts"});
    if (current?.toLowerCase() !== account?.toLowerCase() || await wallet.request({method:"eth_chainId"}) !== chainId)
      throw Error("The account or network changed. Reconnect to continue.");
    const tx = {from:current,chainId,data:config.data,value:"0x0"};
    await wallet.request({method:"eth_estimateGas",params:[tx]});
    const hash = await wallet.request({method:"eth_sendTransaction",params:[tx]});
    localStorage.setItem(key, hash);
    await showReceipt(wallet, hash);
  }

  function bind(id, action) {
    node(id).onclick = async () => {
      if (busy) return;
      busy = true;
      node("connect").disabled = node("deploy").disabled = true;
      try { await action(); } catch (error) { status(error.message || String(error)); }
      finally { busy = false; node("connect").disabled = false; }
    };
  }
  bind("connect", connect);
  bind("deploy", deploy);
}
initialize().catch(error => { document.getElementById("status").textContent = error.message; });
