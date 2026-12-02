# CLAUDE.md

Multiplayer **Coup** card game: Node/Express + Socket.IO server, React 19 + Vite client. 2–6 players per room, no database (rooms live in memory).

## Commands

- `npm run dev` — server (`node --watch`, port 3001) and Vite dev server together; Vite proxies `/socket.io` to 3001
- `npm run build` — build client into `dist/`
- `npm start` — run server only; serves `dist/` if it exists (production mode)
- `npm run lint` — oxlint (config in `.oxlintrc.json`)
- No test suite exists. Node >= 22 required. Plain JavaScript (no TypeScript).

## Layout

- `server/game.js` — `Game` class: all rules and the phase state machine. No I/O.
- `server/index.js` — Express + Socket.IO wiring, room registry (`rooms` Map), 4-letter room codes, idle-room cleanup (2h).
- `src/App.jsx` — all screens/UI (home, lobby, board, action/response panels).
- `src/Card.jsx` — card rendering.
- `src/socket.js` — shared socket and `emit(event, data)` promise wrapper (rejects on `{error}` acks).

## Architecture

- **The server is authoritative.** Clients send intents (`create`, `join`, `start`, `act`, `respond`, `lose`, `exchange`, `rematch`); after every successful handler the server calls `broadcast`, which sends each player their own `state` via `game.view(playerId)`.
- **`view()` hides secrets**: other players' unrevealed cards are sent as `{ revealed: false }` with no `char`, and `exchangePool` goes only to the exchanging actor. Any new field in `view()` must respect this.
- Game errors are thrown with `this.assert(cond, msg)`; `index.js` catches them and returns `{ error }` in the ack. Use this pattern for new validation.
- **Phases**: `lobby → action → response → blockResponse → lose → exchange → over`. `requestLose(pid, next)` takes a continuation name (`endTurn` | `resolveAction` | `afterChallenge`) that `proceed()` runs after the card is lost. Add new continuations there.
- Challenge and block flow: an action may be challenged (if it claims a character) and/or blocked; the actor may then challenge the block. `action.challengeUsed` prevents a second challenge round after a failed challenge.
- **Response timer**: `response` and `blockResponse` run a 15s server timer (`startTimer`/`expire` in `Game`, `onChange` triggers a broadcast). When everyone has allowed, it shortens to a 3s grace. Players who allowed can still challenge/block until it ends; expiry counts as "allow". `view()` sends `timeLeft` (ms), not a timestamp, to avoid clock skew.
- **Challenge result**: `announce()` sets `game.event` (`bluff` | `honest`, winner, loser, char); the client plays an overlay when `event.id` changes.
- **Reconnection**: the client stores `coup:<code>` → `playerId` and `coup:name` in `localStorage`. `join` with a known `playerId` re-attaches the player to the game. Disconnecting in the lobby removes the player; mid-game it only marks them `connected: false`.

## Rules implemented

Coins start at 2; 10+ coins forces Coup (7, unblockable). Characters: Duke (Tax +3, blocks Foreign Aid), Assassin (3 coins, blocked by Contessa), Captain (steal 2, blocked by Captain/Ambassador), Ambassador (Exchange), Contessa. Deck is 3 of each character. Rules live in the `ACTIONS` table at the top of `server/game.js`.

## Conventions

- ES modules, no semicolons, single quotes, 2-space indent.
- Keep game logic in `server/game.js`; keep `index.js` and the client free of rule decisions.
