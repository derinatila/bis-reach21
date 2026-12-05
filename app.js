// Reach 21 front end (ethers.js v6 + MetaMask). Game data is always read from the contract.
// >>> After deploying Game.sol on Sepolia, paste the contract address here: <<<
const CONTRACT_ADDRESS = "0x0000000000000000000000000000000000000000";

const SEPOLIA_CHAIN_ID = 11155111n;
const SEPOLIA_HEX = "0xaa36a7";
const ETHERSCAN = "https://sepolia.etherscan.io";
const STATUS = ["No match", "Waiting for player 2", "Active", "Finished"];
const ZERO = "0x0000000000000000000000000000000000000000";

let provider, signer, contract, readContract, account, ABI;

const $ = (id) => document.getElementById(id);
const short = (a) => (!a || a === ZERO ? "–" : a.slice(0, 6) + "…" + a.slice(-4));
const same = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();

async function init() {
  $("contractLink").textContent = CONTRACT_ADDRESS;
  $("contractLink").href = `${ETHERSCAN}/address/${CONTRACT_ADDRESS}`;
  ABI = await (await fetch("./abi.json")).json();

  if (!window.ethereum) {
    setTurnInfo("MetaMask is required. Install it and reload the page.");
    $("connectBtn").disabled = true;
    return;
  }
  provider = new ethers.BrowserProvider(window.ethereum);
  window.ethereum.on("accountsChanged", () => location.reload());
  window.ethereum.on("chainChanged", () => location.reload());

  // If the site was already authorised, reconnect silently after reload.
  const accounts = await provider.send("eth_accounts", []);
  if (accounts.length) await connect();
  else setTurnInfo("Connect a wallet to play.");

  $("connectBtn").onclick = connect;
  $("switchBtn").onclick = switchToSepolia;
  $("createBtn").onclick = () => {
    const t = Number($("targetInput").value);
    send("Create match", () => contract.createGame(t));
  };
  $("joinBtn").onclick = () => send("Join match", () => contract.joinGame());
  $("cancelBtn").onclick = () => send("Cancel match", () => contract.cancelGame());
  $("forfeitBtn").onclick = () => {
    if (confirmForfeit()) send("Forfeit", () => contract.forfeit());
  };
  document.querySelectorAll(".move").forEach((b) => {
    b.onclick = () => send(`Move +${b.dataset.amount}`, () => contract.makeMove(Number(b.dataset.amount)));
  });
  setInterval(() => contract && refresh(), 8000);
}

function confirmForfeit() {
  const box = $("forfeitBtn");
  if (box.dataset.armed === "1") { box.dataset.armed = ""; box.textContent = "Forfeit"; return true; }
  box.dataset.armed = "1"; box.textContent = "Click again to forfeit";
  setTimeout(() => { box.dataset.armed = ""; box.textContent = "Forfeit"; }, 4000);
  return false;
}

async function connect() {
  try {
    await provider.send("eth_requestAccounts", []);
    const net = await provider.getNetwork();
    $("network").textContent = `${net.name} (chainId ${net.chainId})`;
    if (net.chainId !== SEPOLIA_CHAIN_ID) {
      $("switchBtn").classList.remove("hidden");
      setTurnInfo("Wrong network. Please switch MetaMask to Sepolia.");
      setButtons(false);
      return;
    }
    $("switchBtn").classList.add("hidden");
    signer = await provider.getSigner();
    account = await signer.getAddress();
    $("account").textContent = account;
    $("connectBtn").textContent = "Connected";
    contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    readContract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
    await refresh();
  } catch (e) {
    setTxStatus("Wallet connection failed: " + errText(e), "err");
  }
}

async function switchToSepolia() {
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SEPOLIA_HEX }] });
  } catch (e) {
    setTxStatus("Could not switch network: " + errText(e), "err");
  }
}

async function refresh() {
  try {
    const g = await readContract.getGame();
    const status = Number(g.status);
    const target = Number(g.target);
    const total = Number(g.total);
    $("gId").textContent = g.id.toString();
    $("gStatus").textContent = STATUS[status];
    $("gTarget").textContent = status ? target : "–";
    $("gTotal").textContent = status ? total : "–";
    $("bar").style.width = status && target ? `${(total / target) * 100}%` : "0%";
    $("p1").textContent = short(g.player1) + (same(g.player1, account) ? " (you)" : "");
    $("p2").textContent = short(g.player2) + (same(g.player2, account) ? " (you)" : "");
    $("w1").textContent = g.player1 !== ZERO ? (await readContract.wins(g.player1)).toString() : "0";
    $("w2").textContent = g.player2 !== ZERO ? (await readContract.wins(g.player2)).toString() : "0";
    $("lastMove").textContent = g.lastMover !== ZERO ? `${short(g.lastMover)} added +${g.lastAmount}` : "–";

    const win = $("winnerInfo");
    if (status === 3) {
      win.textContent = same(g.winner, account)
        ? `🏆 You won match #${g.id}!`
        : `🏆 Winner of match #${g.id}: ${short(g.winner)}`;
      win.classList.remove("hidden");
    } else win.classList.add("hidden");

    const myTurn = status === 2 && same(g.turn, account);
    const amPlayer = same(g.player1, account) || same(g.player2, account);
    if (status === 0 || status === 3) setTurnInfo("No active match. Create a new one (rematch keeps the win counts).");
    else if (status === 1) setTurnInfo(same(g.player1, account) ? "Waiting for another wallet to join…" : "A match is waiting – you can join it.");
    else if (myTurn) setTurnInfo(`Your turn! Add 1–3 (max ${target - total} without passing ${target}).`);
    else if (amPlayer) setTurnInfo("Opponent's turn. The page updates automatically.");
    else setTurnInfo("Two other wallets are playing. Watch or wait for the match to end.");

    // Visual help only; the contract enforces the rules.
    $("createBtn").disabled = status === 1 || status === 2;
    $("joinBtn").disabled = status !== 1 || same(g.player1, account);
    $("cancelBtn").disabled = !(status === 1 && same(g.player1, account));
    $("forfeitBtn").disabled = !(status === 2 && amPlayer);
    document.querySelectorAll(".move").forEach((b) => {
      b.disabled = !myTurn || total + Number(b.dataset.amount) > target;
    });
  } catch (e) {
    setTurnInfo("Could not read the contract. Check CONTRACT_ADDRESS and that MetaMask is on Sepolia. " + errText(e));
  }
}

// Sends a transaction and shows: waiting for wallet -> sent -> confirmed / failed.
async function send(label, fn) {
  if (!contract) return setTxStatus("Connect MetaMask on Sepolia first.", "err");
  try {
    setTxStatus(`${label}: waiting for MetaMask confirmation…`, "wait");
    const tx = await fn();
    setTxStatus(`${label}: sent, waiting for the block…`, "wait");
    addLog(label, tx.hash, "pending");
    const receipt = await tx.wait();
    if (receipt.status === 1) {
      setTxStatus(`${label}: confirmed in block ${receipt.blockNumber}.`, "ok");
      addLog(label, tx.hash, "confirmed");
    } else {
      setTxStatus(`${label}: failed on-chain.`, "err");
      addLog(label, tx.hash, "failed");
    }
  } catch (e) {
    setTxStatus(`${label}: rejected – ${errText(e)}`, "err");
  }
  refresh();
}

function errText(e) {
  if (e?.code === "ACTION_REJECTED") return "you cancelled it in MetaMask.";
  return e?.reason || e?.revert?.args?.[0] || e?.shortMessage || e?.message || String(e);
}

function setTurnInfo(t) { $("turnInfo").textContent = t; }
function setTxStatus(t, cls) { const el = $("txStatus"); el.textContent = t; el.className = cls || ""; }
function setButtons(on) { document.querySelectorAll("main button:not(#connectBtn):not(#switchBtn)").forEach((b) => (b.disabled = !on)); }

function addLog(label, hash, state) {
  const id = "tx-" + hash;
  let li = document.getElementById(id);
  if (!li) { li = document.createElement("li"); li.id = id; $("txLog").prepend(li); }
  li.textContent = "";
  const a = document.createElement("a");
  a.href = `${ETHERSCAN}/tx/${hash}`; a.target = "_blank"; a.rel = "noopener";
  a.textContent = short(hash);
  li.append(`${label} – ${state} – `, a);
}

init();
