import express from 'express'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { Server } from 'socket.io'
import { Game } from './game.js'

const PORT = process.env.PORT || 3001
const app = express()
const server = http.createServer(app)
const io = new Server(server, { cors: { origin: true } })

const rooms = new Map()

const newCode = () => {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  let code
  do code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('')
  while (rooms.has(code))
  return code
}

const broadcast = (game) => {
  game.touched = Date.now()
  for (const p of game.players) if (p.socketId) io.to(p.socketId).emit('state', game.view(p.id))
}

io.on('connection', (socket) => {
  const ctx = () => {
    const game = rooms.get(socket.data.code)
    if (!game) throw new Error('Room not found')
    return { game, pid: socket.data.playerId }
  }

  const attach = (game, p) => {
    p.socketId = socket.id
    p.connected = true
    socket.data = { code: game.code, playerId: p.id }
    socket.join(game.code)
  }

  socket.on('create', ({ name }, ack) => {
    try {
      const game = new Game(newCode())
      game.onChange = () => broadcast(game)
      rooms.set(game.code, game)
      const p = game.addPlayer(name)
      attach(game, p)
      ack({ code: game.code, playerId: p.id })
      broadcast(game)
    } catch (e) {
      ack({ error: e.message })
    }
  })

  socket.on('join', ({ code, name, playerId }, ack) => {
    try {
      const game = rooms.get(String(code || '').toUpperCase())
      if (!game) throw new Error('Room not found')
      let p = playerId && game.get(playerId)
      if (!p) p = game.addPlayer(name)
      attach(game, p)
      ack({ code: game.code, playerId: p.id })
      broadcast(game)
    } catch (e) {
      ack({ error: e.message })
    }
  })

  const handlers = {
    start: (g, pid) => g.start(pid),
    act: (g, pid, d) => g.act(pid, d),
    respond: (g, pid, d) => g.respond(pid, d),
    lose: (g, pid, d) => g.chooseLose(pid, d.index),
    exchange: (g, pid, d) => g.chooseExchange(pid, d.keep),
    rematch: (g, pid) => g.rematch(pid),
  }
  for (const [event, fn] of Object.entries(handlers)) {
    socket.on(event, (data, ack) => {
      try {
        const { game, pid } = ctx()
        fn(game, pid, data || {})
        ack?.({ ok: true })
        broadcast(game)
      } catch (e) {
        ack?.({ error: e.message })
      }
    })
  }

  socket.on('disconnect', () => {
    const game = rooms.get(socket.data?.code)
    const p = game?.get(socket.data.playerId)
    if (!p || p.socketId !== socket.id) return
    p.connected = false
    p.socketId = null
    if (game.phase === 'lobby') game.removePlayer(p.id)
    broadcast(game)
  })
})

// clean up idle rooms (2h)
setInterval(() => {
  for (const [code, g] of rooms) if (Date.now() - g.touched > 2 * 3600e3 && !g.players.some((p) => p.connected)) rooms.delete(code)
}, 10 * 60e3)

// serve built client in production
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

server.listen(PORT, '0.0.0.0', () => console.log(`Coup server on http://localhost:${PORT}`))
