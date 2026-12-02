# Coup

A real-time multiplayer implementation of the bluffing card game **Coup**, built with React, Vite, Express and Socket.IO. Play with 2–6 friends by sharing a 4-letter room code.

## Features

- Create or join rooms with a short code
- Full rules: Income, Foreign Aid, Coup, Tax, Assassinate, Steal, Exchange
- Challenges and blocks, including challenging a block
- Server-authoritative game state; hidden cards are never sent to other players
- Reconnect to a game in progress after a refresh or dropped connection
- Rematch support for the host

## Requirements

- Node.js 22 or newer

## Getting started

```bash
npm install
npm run dev
```

Open the Vite URL (usually http://localhost:5173). The dev server listens on all interfaces, so players on the same network can join using your machine's IP address.

## Scripts

| Command         | Description                                              |
| --------------- | -------------------------------------------------------- |
| `npm run dev`   | Run the game server (port 3001) and Vite together        |
| `npm run build` | Build the client into `dist/`                            |
| `npm start`     | Run the server; serves `dist/` if it has been built      |
| `npm run lint`  | Lint with Oxlint                                         |

## Production

```bash
npm run build
PORT=3001 npm start
```

The server serves the built client and the Socket.IO endpoint from the same port. Game rooms are kept in memory, so they are lost on restart; idle rooms are removed after 2 hours.

## How to play

1. One player creates a room and shares the code. Others join with it.
2. The host starts the game (2–6 players). Everyone gets 2 coins and 2 hidden influence cards.
3. On your turn, take an action. Character actions can be bluffed.
4. Other players may challenge a claimed character, or block when allowed. A failed challenge or lost bluff costs influence.
5. Lose both cards and you're out. The last player standing wins.

| Action       | Cost | Effect                | Character  | Blocked by          |
| ------------ | ---- | --------------------- | ---------- | ------------------- |
| Income       | –    | +1 coin               | –          | –                   |
| Foreign Aid  | –    | +2 coins              | –          | Duke                |
| Coup         | 7    | Target loses a card   | –          | –                   |
| Tax          | –    | +3 coins              | Duke       | –                   |
| Assassinate  | 3    | Target loses a card   | Assassin   | Contessa            |
| Steal        | –    | Take 2 from target    | Captain    | Captain, Ambassador |
| Exchange     | –    | Swap cards with deck  | Ambassador | –                   |

With 10 or more coins you must Coup.

## Project structure

```
server/game.js    Game rules and state machine
server/index.js   Express + Socket.IO server and room management
src/App.jsx       UI screens
src/Card.jsx      Card component
src/socket.js     Socket client and promise-based emit helper
```
