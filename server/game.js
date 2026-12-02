import { randomBytes } from 'node:crypto'

export const CHARS = ['duke', 'assassin', 'captain', 'ambassador', 'contessa']

export const ACTIONS = {
  income: {},
  foreignAid: { blockedBy: ['duke'] },
  coup: { cost: 7, target: true },
  tax: { char: 'duke' },
  assassinate: { char: 'assassin', cost: 3, target: true, blockedBy: ['contessa'] },
  steal: { char: 'captain', target: true, blockedBy: ['captain', 'ambassador'] },
  exchange: { char: 'ambassador' },
}

const MIN_PLAYERS = 2
const MAX_PLAYERS = 6
export const RESPONSE_MS = 15000 // window to challenge / block
const GRACE_MS = 3000 // short window left once everyone has allowed

const shuffle = (arr) => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

const hidden = (p) => p.cards.filter((c) => !c.revealed)
const isAlive = (p) => hidden(p).length > 0

export class Game {
  constructor(code) {
    this.code = code
    this.players = []
    this.hostId = null
    this.timer = null
    this.deadline = null
    this.onChange = null // set by the server: called after a timer-driven change
    this.eventSeq = 0
    this.reset()
  }

  reset() {
    this.clearTimer()
    this.event = null
    this.phase = 'lobby' // lobby | action | response | blockResponse | lose | exchange | over
    this.deck = []
    this.turn = 0
    this.action = null
    this.waiting = []
    this.responded = new Set()
    this.lose = null
    this.exchangePool = null
    this.winner = null
    this.log = []
    this.touched = Date.now()
  }

  // ---------- helpers ----------
  say(msg) {
    this.log.push(msg)
    if (this.log.length > 80) this.log.shift()
  }
  get(id) {
    return this.players.find((p) => p.id === id)
  }
  name(id) {
    return this.get(id)?.name ?? '?'
  }
  get current() {
    return this.players[this.turn]
  }
  assert(cond, msg) {
    if (!cond) throw new Error(msg)
  }

  startTimer(ms) {
    this.clearTimer()
    this.deadline = Date.now() + ms
    this.timer = setTimeout(() => {
      this.timer = null
      this.deadline = null
      try {
        this.expire()
      } catch {
        /* state moved on */
      }
      this.touched = Date.now()
      this.onChange?.()
    }, ms)
  }
  clearTimer() {
    clearTimeout(this.timer)
    this.timer = null
    this.deadline = null
  }
  // timer ran out: everyone who did nothing counts as "allow"
  expire() {
    if (this.phase === 'response') this.resolveAction()
    else if (this.phase === 'blockResponse') {
      this.say(`${this.name(this.action.actor)} accepts the block`)
      this.endTurn()
    }
  }
  announce(kind, winner, loser, char) {
    this.event = { id: ++this.eventSeq, kind, winner, loser, char } // kind: bluff | honest
  }

  // ---------- lobby ----------
  addPlayer(name) {
    this.assert(this.phase === 'lobby', 'Game already started')
    this.assert(this.players.length < MAX_PLAYERS, 'Room is full (max 6)')
    name = String(name || '').trim().slice(0, 16)
    this.assert(name, 'Enter a name')
    this.assert(!this.players.some((p) => p.name.toLowerCase() === name.toLowerCase()), 'Name already taken')
    const p = { id: randomBytes(8).toString('hex'), name, coins: 0, cards: [], connected: true, socketId: null }
    this.players.push(p)
    if (!this.hostId) this.hostId = p.id
    this.say(`${name} joined`)
    return p
  }

  removePlayer(id) {
    this.players = this.players.filter((p) => p.id !== id)
    if (this.hostId === id) this.hostId = this.players[0]?.id ?? null
  }

  start(pid) {
    this.assert(this.phase === 'lobby', 'Already started')
    this.assert(pid === this.hostId, 'Only the host can start')
    this.assert(this.players.length >= MIN_PLAYERS, `Need at least ${MIN_PLAYERS} players`)
    this.deck = shuffle(CHARS.flatMap((c) => [c, c, c]))
    for (const p of this.players) {
      p.coins = 2
      p.cards = [this.deck.pop(), this.deck.pop()].map((char) => ({ char, revealed: false }))
    }
    this.log = []
    this.winner = null
    this.turn = Math.floor(Math.random() * this.players.length)
    this.say('Game started!')
    this.beginTurn()
  }

  rematch(pid) {
    this.assert(this.phase === 'over', 'Game not over')
    this.assert(pid === this.hostId, 'Only the host can restart')
    this.reset()
    for (const p of this.players) {
      p.cards = []
      p.coins = 0
    }
    this.players = this.players.filter((p) => p.connected)
    if (!this.get(this.hostId)) this.hostId = this.players[0]?.id ?? null
  }

  beginTurn() {
    this.phase = 'action'
    this.action = null
    this.say(`— ${this.current.name}'s turn —`)
  }

  // ---------- turn actions ----------
  act(pid, { type, target }) {
    this.assert(this.phase === 'action', 'Not action phase')
    this.assert(this.current.id === pid, 'Not your turn')
    const def = ACTIONS[type]
    this.assert(def, 'Unknown action')
    const me = this.get(pid)
    if (me.coins >= 10) this.assert(type === 'coup', 'You have 10+ coins, you must Coup')
    this.assert(me.coins >= (def.cost ?? 0), 'Not enough coins')
    let t = null
    if (def.target) {
      t = this.get(target)
      this.assert(t && t.id !== pid && isAlive(t), 'Pick a valid target')
    }
    me.coins -= def.cost ?? 0
    this.action = { type, actor: pid, target: t?.id ?? null, challengeUsed: false, blocker: null, blockChar: null }

    const tn = t ? ` → ${t.name}` : ''
    if (type === 'income') {
      me.coins += 1
      this.say(`${me.name} takes Income (+1)`)
      return this.endTurn()
    }
    if (type === 'coup') {
      this.say(`${me.name} launches a Coup${tn} (-7)`)
      return this.requestLose(t.id, 'endTurn')
    }
    const claim = def.char ? ` claiming ${def.char.toUpperCase()}` : ''
    const label = { foreignAid: 'Foreign Aid', tax: 'Tax', assassinate: 'Assassinate', steal: 'Steal', exchange: 'Exchange' }[type]
    this.say(`${me.name} uses ${label}${tn}${claim}`)
    this.startResponse()
  }

  // ---------- response window (challenge / block) ----------
  optionsFor(pid) {
    const a = this.action
    const def = ACTIONS[a.type]
    const p = this.get(pid)
    if (!p || !isAlive(p) || pid === a.actor) return null
    const canChallenge = !!def.char && !a.challengeUsed
    const canBlock = !!def.blockedBy && (!def.target || a.target === pid)
    if (!canChallenge && !canBlock) return null
    return { canChallenge, blockChars: canBlock ? def.blockedBy : [] }
  }

  startResponse() {
    this.waiting = this.players.map((p) => p.id).filter((id) => this.optionsFor(id))
    this.responded = new Set()
    if (!this.waiting.length) return this.resolveAction()
    this.phase = 'response'
    this.startTimer(RESPONSE_MS)
  }

  respond(pid, { kind, char }) {
    if (this.phase === 'response') {
      this.assert(this.waiting.includes(pid), 'Nothing to respond to')
      const opts = this.optionsFor(pid)
      if (kind === 'pass') {
        this.responded.add(pid)
        // everyone allowed: keep a short grace window so decisions can still be changed
        if (this.waiting.every((id) => this.responded.has(id)) && this.deadline - Date.now() > GRACE_MS) this.startTimer(GRACE_MS)
      } else if (kind === 'challenge') {
        this.assert(opts.canChallenge, 'Cannot challenge this')
        this.challengeAction(pid)
      } else if (kind === 'block') {
        this.assert(opts.blockChars.includes(char), 'Cannot block with that')
        this.action.blocker = pid
        this.action.blockChar = char
        this.say(`${this.name(pid)} blocks with ${char.toUpperCase()}`)
        this.phase = 'blockResponse'
        this.startTimer(RESPONSE_MS)
      } else this.assert(false, 'Bad response')
    } else if (this.phase === 'blockResponse') {
      this.assert(pid === this.action.actor, 'Only the acting player can respond to a block')
      if (kind === 'pass') {
        this.say(`${this.name(pid)} accepts the block`)
        this.endTurn()
      } else if (kind === 'challenge') this.challengeBlock(pid)
      else this.assert(false, 'Bad response')
    } else this.assert(false, 'Nothing to respond to')
  }

  returnAndDraw(card) {
    this.deck.push(card.char)
    shuffle(this.deck)
    card.char = this.deck.pop()
  }

  challengeAction(challenger) {
    const a = this.action
    const def = ACTIONS[a.type]
    const actor = this.get(a.actor)
    this.clearTimer()
    this.say(`${this.name(challenger)} challenges ${actor.name}!`)
    const card = hidden(actor).find((c) => c.char === def.char)
    if (card) {
      this.announce('honest', actor.id, challenger, def.char)
      this.say(`${actor.name} reveals ${def.char.toUpperCase()} — challenge failed`)
      this.returnAndDraw(card)
      a.challengeUsed = true
      this.requestLose(challenger, 'afterChallenge')
    } else {
      this.announce('bluff', challenger, actor.id, def.char)
      this.say(`${actor.name} has no ${def.char.toUpperCase()} — bluff caught!`)
      actor.coins += def.cost ?? 0 // refund
      this.requestLose(actor.id, 'endTurn')
    }
  }

  challengeBlock(challenger) {
    const a = this.action
    const blocker = this.get(a.blocker)
    this.clearTimer()
    this.say(`${this.name(challenger)} challenges ${blocker.name}'s block!`)
    const card = hidden(blocker).find((c) => c.char === a.blockChar)
    if (card) {
      this.announce('honest', blocker.id, challenger, a.blockChar)
      this.say(`${blocker.name} reveals ${a.blockChar.toUpperCase()} — block stands`)
      this.returnAndDraw(card)
      this.requestLose(challenger, 'endTurn')
    } else {
      this.announce('bluff', challenger, blocker.id, a.blockChar)
      this.say(`${blocker.name} has no ${a.blockChar.toUpperCase()} — block fails!`)
      this.requestLose(blocker.id, 'resolveAction')
    }
  }

  // ---------- losing influence ----------
  requestLose(pid, next) {
    const p = this.get(pid)
    const h = hidden(p)
    if (h.length === 0) return this.proceed(next)
    if (h.length === 1) return this.reveal(p, h[0], next)
    this.lose = { player: pid, next }
    this.phase = 'lose'
  }

  chooseLose(pid, index) {
    this.assert(this.phase === 'lose' && this.lose.player === pid, 'Not your choice')
    const p = this.get(pid)
    const card = p.cards[index]
    this.assert(card && !card.revealed, 'Pick an unrevealed card')
    this.reveal(p, card, this.lose.next)
  }

  reveal(p, card, next) {
    card.revealed = true
    this.lose = null
    this.say(`${p.name} loses ${card.char.toUpperCase()}${isAlive(p) ? '' : ' and is eliminated'}`)
    this.proceed(next)
  }

  proceed(next) {
    if (this.checkWin()) return
    if (next === 'endTurn') this.endTurn()
    else if (next === 'resolveAction') this.resolveAction()
    else if (next === 'afterChallenge') this.startResponse()
  }

  // ---------- resolution ----------
  resolveAction() {
    this.clearTimer()
    const a = this.action
    const actor = this.get(a.actor)
    const target = a.target ? this.get(a.target) : null
    switch (a.type) {
      case 'foreignAid':
        actor.coins += 2
        this.say(`${actor.name} gets +2 coins`)
        break
      case 'tax':
        actor.coins += 3
        this.say(`${actor.name} collects +3 coins`)
        break
      case 'steal': {
        if (!isAlive(target)) break
        const n = Math.min(2, target.coins)
        target.coins -= n
        actor.coins += n
        this.say(`${actor.name} steals ${n} from ${target.name}`)
        break
      }
      case 'assassinate':
        if (!isAlive(target)) break
        this.say(`${target.name} is assassinated`)
        return this.requestLose(target.id, 'endTurn')
      case 'exchange': {
        const drawn = [this.deck.pop(), this.deck.pop()].filter(Boolean)
        this.exchangePool = [...hidden(actor).map((c) => c.char), ...drawn]
        this.phase = 'exchange'
        return
      }
    }
    this.endTurn()
  }

  chooseExchange(pid, keep) {
    this.assert(this.phase === 'exchange' && this.action.actor === pid, 'Not your exchange')
    const actor = this.get(pid)
    const slots = hidden(actor)
    this.assert(
      Array.isArray(keep) && keep.length === slots.length && new Set(keep).size === keep.length &&
        keep.every((i) => Number.isInteger(i) && i >= 0 && i < this.exchangePool.length),
      `Pick exactly ${slots.length} card(s)`,
    )
    const kept = keep.map((i) => this.exchangePool[i])
    const rest = this.exchangePool.filter((_, i) => !keep.includes(i))
    slots.forEach((c, i) => (c.char = kept[i]))
    this.deck.push(...rest)
    shuffle(this.deck)
    this.exchangePool = null
    this.say(`${actor.name} finishes exchanging`)
    this.endTurn()
  }

  checkWin() {
    const alive = this.players.filter(isAlive)
    if (alive.length > 1) return false
    this.clearTimer()
    this.phase = 'over'
    this.winner = alive[0]?.id ?? null
    this.say(`🏆 ${alive[0]?.name} wins!`)
    return true
  }

  endTurn() {
    this.clearTimer()
    if (this.checkWin()) return
    do {
      this.turn = (this.turn + 1) % this.players.length
    } while (!isAlive(this.current))
    this.beginTurn()
  }

  // ---------- per-player view (hides secrets) ----------
  view(pid) {
    const a = this.action
    let waitingFor = []
    if (this.phase === 'response') waitingFor = this.waiting.filter((id) => !this.responded.has(id))
    else if (this.phase === 'blockResponse' || this.phase === 'exchange') waitingFor = [a.actor]
    else if (this.phase === 'lose') waitingFor = [this.lose.player]
    else if (this.phase === 'action') waitingFor = [this.current.id]

    return {
      code: this.code,
      phase: this.phase,
      you: pid,
      hostId: this.hostId,
      turn: this.phase === 'lobby' ? null : this.current?.id,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        coins: p.coins,
        connected: p.connected,
        alive: this.phase === 'lobby' ? true : isAlive(p),
        cards: p.cards.map((c) => (p.id === pid || c.revealed ? { char: c.char, revealed: c.revealed } : { revealed: false })),
      })),
      action: a && { type: a.type, actor: a.actor, target: a.target, blocker: a.blocker, blockChar: a.blockChar },
      waitingFor,
      myOptions: this.phase === 'response' && this.waiting.includes(pid) ? { ...this.optionsFor(pid), passed: this.responded.has(pid) } : null,
      timeLeft: this.deadline ? Math.max(0, this.deadline - Date.now()) : null,
      event: this.event,
      iAmBlocked: this.phase === 'blockResponse' && a.actor === pid,
      losing: this.phase === 'lose' ? this.lose.player : null,
      exchangePool: this.phase === 'exchange' && a.actor === pid ? this.exchangePool : null,
      winner: this.winner,
      deckCount: this.deck.length,
      log: this.log,
    }
  }
}
