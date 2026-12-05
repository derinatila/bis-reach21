# ⚔️ Reach 21: Blockchain Duel — BIS Blockchain Game Lab, Group 1

A two-player turn-based game on the **Ethereum Sepolia** testnet. All rules live in the Solidity contract, so they cannot be bypassed by editing the HTML/JavaScript.

| Item | Link / value |
|---|---|
| Public game (GitHub Pages) | https://derinatila.github.io/bis-reach21/ |
| Source code (GitHub) | https://github.com/derinatila/bis-reach21 |
| Sepolia contract | https://sepolia.etherscan.io/address/0x93fd8e0f940efecad45cd35b769efb144f402aec |
| Example move transaction | https://sepolia.etherscan.io/tx/0x56f53ec60dc7809a4106fdf511a6897628191ae379e94ea21b188482a3918e21 |

## 1. Game rules (one-page description)

- **Goal:** be the player whose move makes the shared total **exactly equal** to the target.
- **Before the match:** wallet 1 creates the match and chooses a target **from 15 to 31** (default 21).
- **Players:** wallet 2 (a different address) joins. **Player 1 moves first**, then turns alternate.
- **A move:** add **+1, +2 or +3** to the total.
- **Forbidden:** moving when it is not your turn; adding less than 1 or more than 3; a move that would take the total **above** the target (it is rejected, you must choose a smaller move); joining your own match; creating a new match while one is waiting or active.
- **Win:** the contract records the winner and increases `wins[winner]`.
- **Rematch:** after a match ends anyone can create a new one; win statistics are kept.
- **Extra safety rules:** the creator can cancel a match nobody has joined (`cancelGame`); a player can give up an active match (`forfeit`), and the opponent gets the win. This stops the single match slot from being blocked.
- **What the user sees:** current total and target, progress bar, last move, whose turn it is, winner, and win counts. The page refreshes the state from the blockchain every 8 seconds and after each transaction.

Action flow: `createGame(target)` → `joinGame()` → `makeMove(1..3)` × n → total == target → `GameFinished`.

## 2. What is stored on-chain vs. in the browser

| On-chain (contract) | Browser only (HTML/JS) |
|---|---|
| player1, player2 addresses | button enable/disable states |
| current total, target | progress bar, colours, layout |
| whose turn it is (`turn`) | transaction status messages |
| match status (`enum GameStatus`) | transaction log with Etherscan links |
| winner, last move, `gameId` | |
| `mapping(address => uint256) wins` | |

## 3. Contract interface (`Game.sol`, contract `Reach21`)

State-changing: `createGame(uint8 target)`, `joinGame()`, `makeMove(uint8 amount)`, `cancelGame()`, `forfeit()`
Read-only: `getGame()`, `wins(address)`, `gameId()`
Events: `GameCreated`, `GameStarted`, `MoveMade`, `GameFinished`, `GameCancelled`
Checks with `require(...)`: target range, turn owner, move range 1–3, not exceeding the target, different wallet for player 2, correct game status.

Compiler: Solidity 0.8.x (pragma `^0.8.20`), Remix IDE.

## 4. Tests

Run first in **Remix VM** (two accounts), then on **Sepolia** with two MetaMask wallets.

| # | Type | Steps | Expected | Remix VM (5 Dec 2026, solc 0.8.26) | Sepolia |
|---|---|---|---|---|---|
| T1 | Positive | Wallet A `createGame(21)`, wallet B `joinGame()`, alternate moves until total = 21 | `GameFinished`, winner shown, `wins` +1 | ✅ B reached 21 with +1; `getGame` status 3, winner B, `wins(B)` = 1 | ◐ match #1: create, join, A +3, B +3 confirmed (links below); ended by forfeit, not by reaching 21 |
| T2 | Negative | During A's turn, wallet B calls `makeMove(1)` | Rejected: "Not your turn" | ✅ reverted "Not your turn" | ☐ |
| T3 | Negative | Total 20, target 21, current player calls `makeMove(3)` | Rejected: "Move would exceed the target" | ✅ reverted "Move would exceed the target" | ☐ |
| T4 | Negative | `makeMove(4)` | Rejected: "Move must be 1, 2 or 3" | ✅ reverted "Move must be 1, 2 or 3" | ☐ |
| T5 | Negative | Wallet A creates and then tries `joinGame()` with the same wallet | Rejected: "Use a different wallet to join" | ✅ reverted "Use a different wallet to join" | ☐ |
| T6 | Persistence | After a win, create a rematch; reload the page | New `gameId`, old wins kept | ✅ rematch created as game 2; `wins(B)` still 1 | ☐ reload test |
| T7 | Negative | While a match is waiting, another wallet calls `createGame` | Rejected: "A game is already waiting or active" | ✅ reverted | – |
| T8 | Negative / positive | B calls `cancelGame` on A's waiting match; then A cancels | B rejected "Only the creator can cancel"; A succeeds | ✅ both as expected | – |
| T9 | Positive | Game 3: A forfeits an active match | B gets the win, `wins(B)` = 2, `wins(A)` = 0 | ✅ status 3, winner B, wins(B) = 2 | ✅ match #1: A forfeited, B wins = 1 (block 12276864) |

The contract compiled in Remix with solc 0.8.26 (pragma `^0.8.20`) without errors.

T1–T3 are the three mandatory tests from the assignment. Sepolia run, 5 Dec 2026 (wallet A `0x441c…C725`, wallet B `0x51B5…0A58`, match #1, target 21):

- createGame(21), A: https://sepolia.etherscan.io/tx/0x2d8909c982f767e11f3f238d6b85f39ae49c57f4dc04ab6ab3f04464ca9e6bcf
- joinGame(), B: https://sepolia.etherscan.io/tx/0xbf7e774297a6ac11df6f54a7d4e4b347ac7e84f656149044dac18a82f2235b08
- makeMove(3), A (total 3): https://sepolia.etherscan.io/tx/0x56f53ec60dc7809a4106fdf511a6897628191ae379e94ea21b188482a3918e21
- makeMove(3), B (total 6): https://sepolia.etherscan.io/tx/0xb72371a14c7451560a998f06f9beb347a4f40798072813036949e2b1282734ac
- forfeit(), A (B wins, wins(B) = 1): https://sepolia.etherscan.io/tx/0x0dcc0e3b754df854df4f4ab675782ce09d805a66db6549ac8d1d9bb0fdf44518

On Sepolia the match was ended with `forfeit` to save test ETH; the full game to 21 and the rejections T2–T3 were tested in Remix VM.

## 5. Roles

| Member | Role | Explains in the demo |
|---|---|---|
| Derin Atila | Game design / GitHub / demo | idea, rules, win condition |
| Derin Atila | Solidity developer | contract state, functions, `require` checks |
| Derin Atila | Frontend developer | MetaMask connection, Sepolia check, tx status |
| Derin Atila | Tester / documentation | Etherscan links, reload test, error scenario |

## 6. How to run

1. Deploy `Game.sol` with Remix → Deploy & Run → *Browser Extension / Injected Provider – MetaMask* on Sepolia.
2. Paste the contract address into `CONTRACT_ADDRESS` at the top of `app.js`.
3. Push all files to a public GitHub repo → Settings → Pages → Deploy from a branch → `main` / `(root)`.
4. Open the Pages URL over HTTPS, connect wallet 1, create a match; connect wallet 2 (other browser profile or switch account), join and play.

## 7. Limitations

- One match at a time (no match IDs running in parallel); `cancelGame`/`forfeit` keep the slot from being blocked.
- No timeout: if a player stops responding, the other player must wait or the slow player forfeits.
- The game is solvable (a player who always leaves the total at target − 4k can force a win), so it is a demo of on-chain rules, not a fair game of chance.
- All data is public; do not use personal data. Test ETH only, no bets.
- Rejected actions are usually stopped by MetaMask's gas estimation before sending; a rejection can also be shown on-chain by sending from Remix with a manual gas limit.

## 8. AI tools

Code was drafted with the help of an AI assistant (Claude). The author reviewed the code, tested it in Remix VM and on Sepolia, and can explain every function.

## 9. Submission template

```
Grupa: 1
Spēles nosaukums: Reach 21: Blockchain Duel
Dalībnieku lomas: Derin Atila – visas lomas (spēles dizains, Solidity, frontend, testēšana, dokumentācija)
GitHub repozitorijs: https://github.com/derinatila/bis-reach21
Spēles publiskā lapa: https://derinatila.github.io/bis-reach21/
Sepolia līgums: 0x93fd8e0f940efecad45cd35b769efb144f402aec
Etherscan darījums: https://sepolia.etherscan.io/tx/0x56f53ec60dc7809a4106fdf511a6897628191ae379e94ea21b188482a3918e21
Kas darbojas: create/join, turn order, 1–3 moves, target check, winner, win stats after reload, rematch, cancel, forfeit
Kas vēl nedarbojas / ierobežojumi: one match at a time, no timeout
Kādi 3 testi izpildīti: T1 full game to win, T2 wrong wallet move rejected, T3 move over target rejected
```
