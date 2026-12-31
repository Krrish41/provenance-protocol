import { BrowserProvider, formatEther } from "/ethers.js";

const SCAI = {
  chainId: "0x22",
  chainName: "SCAI Mainnet",
  nativeCurrency: { name: "SCAI", symbol: "SCAI", decimals: 18 },
  rpcUrls: ["https://mainnet-rpc.scai.network"],
  blockExplorerUrls: ["https://explorer.securechain.ai"],
};

export const $ = (id) => document.getElementById(id);
export const scai = (wei) => `${formatEther(wei)} SCAI`;
export const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
export const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
export const ASKING = "Asking the network first, then your wallet opens. Please confirm there...";

export function say(text, kind = "") {
  $("message").textContent = text;
  $("message").className = kind;
}

/** The reason of a failure in one sentence. */
export function explain(error) {
  const sent = error?.info?.sendTransactionHash;
  if (sent) return `The transaction was sent (${sent}), but the network does not answer. Please reload this page in a minute.`;
  if (error?.code === "ACTION_REJECTED" || error?.code === 4001) return "You rejected the request in your wallet. Nothing was sent.";
  if (error?.code === "INSUFFICIENT_FUNDS") return "This wallet does not have enough SCAI. Nothing was sent.";
  const name = error?.revert?.name ?? error?.reason;
  if (name) return `The contract would refuse this (${name}). Nothing was sent.`;
  return error?.info?.error?.message ?? error?.shortMessage ?? error?.message ?? "Something went wrong. Please try again.";
}

// MetaMask announces itself, so it is found even when another wallet has taken window.ethereum.
const announced = new Map();
window.addEventListener("eip6963:announceProvider", ({ detail }) => announced.set(detail.info.rdns, detail.provider));
window.dispatchEvent(new Event("eip6963:requestProvider"));
const findWallet = () => announced.get("io.metamask") ?? announced.values().next().value ?? window.ethereum;

/** Connects the wallet on SCAI Mainnet and calls `show(signer)`. A change of account or network starts the page again. */
export function start(show, whenReady) {
  let watched = null;
  let isConnecting = false;
  const reload = () => { if (!isConnecting) location.reload(); };
  const connect = async () => {
    const wallet = findWallet();
    if (!wallet) return say("No wallet found. Open this page in the browser that has MetaMask.", "bad");
    isConnecting = true;
    $("connect").disabled = true;
    try {
      if (watched !== wallet) {
        watched = wallet;
        wallet.on?.("accountsChanged", reload);
        wallet.on?.("chainChanged", reload);
      }
      await wallet.request({ method: "eth_requestAccounts" });
      if (Number(await wallet.request({ method: "eth_chainId" })) !== 34) {
        say("Please approve the switch to SCAI Mainnet in your wallet.");
        await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SCAI.chainId }] }).catch((error) => {
          if (error.code === 4001) throw error;
          return wallet.request({ method: "wallet_addEthereumChain", params: [SCAI] });
        });
      }
      const request = async (call) => {
        const answer = await wallet.request(call);
        if (call.method === "eth_sendTransaction") say(`Sent. Waiting for the network... ${answer}`);
        return answer;
      };
      // Without its short memory, so that a balance is never an old one right after a transaction.
      const signer = await new BrowserProvider({ request }, undefined, { cacheTimeout: -1 }).getSigner();
      if ((await signer.provider.getNetwork()).chainId !== 34n) throw new Error("The wallet is not on SCAI Mainnet.");
      $("wallet").textContent = signer.address;
      say("Reading from the SCAI network. This can take a few seconds...");
      await show(signer);
      $("connect").hidden = true;
      $("steps").hidden = false;
      say("");
      whenReady?.(signer);
    } catch (error) {
      say(explain(error), "bad");
    } finally {
      isConnecting = false;
      $("connect").disabled = false;
    }
  };
  $("connect").onclick = connect;
}

/**
 * Asks again and again until `look()` finds something, also when the node fails in between. Returns null when the
 * number of the transaction is used up and still nothing is found: it has failed, or the wallet has replaced it.
 */
export async function watch({ provider, from, nonce }, look) {
  for (let misses = 0; misses < 3;) {
    try {
      const isUsedUp = await provider.getTransactionCount(from) > nonce;
      const found = await look();
      if (found) return found;
      if (isUsedUp) misses++; // more than once, because two nodes can be a block apart
    } catch {
      // The node has failed. It is asked again.
    }
    await pause(2000);
  }
  return null;
}

/** Locks all buttons while `action` runs, so that nothing can be sent twice. Then refreshes the page and shows the result. */
export async function whileLocked(action, refresh) {
  const buttons = [...document.querySelectorAll("#steps button")];
  const states = buttons.map((button) => button.disabled);
  buttons.forEach((button) => { button.disabled = true; });
  let result = await action().catch((error) => [explain(error), "bad"]);
  buttons.forEach((button, index) => { button.disabled = states[index]; });
  await refresh().catch((error) => { result = [`${result[0]} This page could not refresh: ${explain(error)} Please reload it.`, "bad"]; });
  say(...result);
}

/** Runs one transaction and says what became of it. */
export const transact = (send, done, refresh) => whileLocked(async () => {
  say(ASKING);
  const tx = await send();
  const receipt = await watch(tx, () => tx.provider.getTransactionReceipt(tx.hash));
  // "Speed up" and "Cancel" in the wallet replace a transaction by another one.
  if (!receipt) return ["Your wallet has replaced this transaction. This page shows what is true now."];
  if (receipt.status === 0) return ["The network refused the transaction.", "bad"];
  done?.();
  return ["Done.", "good"];
}, refresh);
