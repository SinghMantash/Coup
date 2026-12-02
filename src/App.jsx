import { useEffect, useRef, useState } from 'react'
import { socket, emit } from './socket'
import Card from './Card'
import './App.css'

const ACTIONS = [
  { type: 'income', label: 'Income +1', info: 'Safe' },
  { type: 'foreignAid', label: 'Foreign Aid +2', info: 'Duke can block' },
  { type: 'coup', label: 'Coup (7)', info: 'Target loses a card', target: true, cost: 7 },
  { type: 'tax', char: 'duke', label: 'Tax +3', info: 'Duke' },
  { type: 'assassinate', char: 'assassin', label: 'Assassinate (3)', info: 'Assassin · Contessa blocks', target: true, cost: 3 },
  { type: 'steal', char: 'captain', label: 'Steal 2', info: 'Captain · Captain/Ambassador blocks', target: true },
  { type: 'exchange', char: 'ambassador', label: 'Exchange', info: 'Ambassador' },
]

const upper = (s) => s?.toUpperCase()

function flyCoins(from, to, n) {
  if (!from || !to) return
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  const sx = a.left + a.width / 2, sy = a.top + a.height / 2
  const ex = b.left + b.width / 2, ey = b.top + b.height / 2
  for (let i = 0; i < Math.min(n, 6); i++) {
    const el = document.createElement('div')
    el.className = 'fly-coin'
    el.textContent = '🪙'
    document.body.appendChild(el)
    const jx = (Math.random() - 0.5) * 24, jy = (Math.random() - 0.5) * 24
    const mx = (sx + ex) / 2 + jx, my = Math.min(sy, ey) - 40 + jy
    const anim = el.animate(
      [
        { transform: `translate(${sx}px,${sy}px) scale(.5)`, opacity: 0 },
        { transform: `translate(${sx + jx}px,${sy + jy}px) scale(1.3)`, opacity: 1, offset: 0.15 },
        { transform: `translate(${mx}px,${my}px) scale(1.2)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${ex}px,${ey}px) scale(.9)`, opacity: 1, offset: 0.92 },
        { transform: `translate(${ex}px,${ey}px) scale(.4)`, opacity: 0 },
      ],
      { duration: 1000, delay: i * 120, easing: 'ease-in-out', fill: 'backwards' },
    )
    anim.onfinish = () => el.remove()
  }
}
const coinEl = (id) => document.querySelector(`[data-pid="${id}"] .coins`)
const bankEl = () => document.querySelector('[data-bank]')

function Landing({ roomFromUrl, onEnter }) {
  const [name, setName] = useState(localStorage.getItem('coup:name') || '')
  const [code, setCode] = useState(roomFromUrl || '')
  const [err, setErr] = useState('')

  const go = async (create) => {
    try {
      localStorage.setItem('coup:name', name)
      const c = code.trim().toUpperCase()
      const res = create
        ? await emit('create', { name })
        : await emit('join', { code: c, name, playerId: localStorage.getItem(`coup:${c}`) })
      onEnter(res)
    } catch (e) {
      setErr(e.message)
    }
  }

  return (
    <div className="center">
      <h1>🎭 Coup</h1>
      {err && <div className="err">{err}</div>}
      <input placeholder="Your name" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} />
      {roomFromUrl ? (
        <button className="primary" disabled={!name.trim()} onClick={() => go(false)}>Join room {roomFromUrl}</button>
      ) : (
        <>
          <button className="primary" disabled={!name.trim()} onClick={() => go(true)}>Create new game</button>
          <div className="muted">or join with a code</div>
          <div className="row">
            <input placeholder="ROOM" value={code} maxLength={4} style={{ width: 100 }} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button disabled={!name.trim() || code.length !== 4} onClick={() => go(false)}>Join</button>
          </div>
        </>
      )}
    </div>
  )
}

const CHAR_LIST = [
  ['duke', 'Tax: take 3 coins', 'Blocks Foreign Aid'],
  ['assassin', 'Pay 3 coins: kill an influence', 'Blocked by Contessa'],
  ['captain', 'Steal 2 coins from a player', 'Blocks stealing'],
  ['ambassador', 'Swap cards with the deck', 'Blocks stealing'],
  ['contessa', 'No action of her own', 'Blocks assassination'],
]

function Rules() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="fab" aria-label="How to play" onClick={() => setOpen(true)}>📜<span> How to play</span></button>
      {open && (
        <div className="modal-bg" onClick={() => setOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setOpen(false)}>✕</button>
            <h2>📜 How to play</h2>
            <p className="goal">🎯 Be the <b>last player with a card</b>. Everyone starts with 2 secret cards &amp; 2 coins.</p>
            <div className="sticker-row">
              <span className="sticker s1">🪙 Income +1</span>
              <span className="sticker s2">💰 Foreign Aid +2</span>
              <span className="sticker s3">💥 Coup — 7 coins</span>
            </div>
            <p className="muted">Hit 10+ coins and you <b>must</b> Coup!</p>
            <div className="char-list">
              {CHAR_LIST.map(([c, a, b], i) => (
                <div className="char-item" key={c} style={{ animationDelay: `${i * 80}ms` }}>
                  <Card c={{ char: c }} size="sm" />
                  <div><b>{c.toUpperCase()}</b><div>{a}</div><div className="muted">🛡️ {b}</div></div>
                </div>
              ))}
            </div>
            <div className="tip">🤥 <b>Bluff!</b> You can claim any character. Anyone can <b>challenge</b> you: if you really have it, they lose a card (you draw a fresh one). If you were lying, <b>you</b> lose a card.</div>
            <div className="tip">🛡️ Foreign Aid can be blocked by anyone. Steal &amp; Assassinate only by their target.</div>
          </div>
        </div>
      )}
    </>
  )
}

function Lobby({ s }) {
  const [err, setErr] = useState('')
  const link = `${location.origin}/?room=${s.code}`
  const host = s.hostId === s.you
  return (
    <div className="center" style={{ maxWidth: 520 }}>
      <h1>Room {s.code}</h1>
      <div className="muted">Share this link with friends:</div>
      <div className="share">{link}</div>
      <button onClick={() => navigator.clipboard?.writeText(link)}>Copy link</button>
      <div className="card-box">
        <h3>Players ({s.players.length}/6)</h3>
        {s.players.map((p) => (
          <div key={p.id}>{p.name}{p.id === s.hostId && ' 👑'}{p.id === s.you && ' (you)'}</div>
        ))}
      </div>
      {err && <div className="err">{err}</div>}
      {host ? (
        <button className="primary" disabled={s.players.length < 2} onClick={() => emit('start').catch((e) => setErr(e.message))}>
          {s.players.length < 2 ? 'Need 2+ players' : 'Start game'}
        </button>
      ) : (
        <div className="muted">Waiting for the host to start…</div>
      )}
    </div>
  )
}

function ChallengeResult({ s }) {
  const ev = s.event
  const seen = useRef(ev?.id) // don't replay an old result on (re)mount
  const [shown, setShown] = useState(null)
  useEffect(() => {
    if (!ev || ev.id === seen.current) return
    seen.current = ev.id
    setShown(ev)
    const t = setTimeout(() => setShown(null), 3000)
    return () => clearTimeout(t)
  }, [ev])
  if (!shown) return null
  const nm = (id) => s.players.find((p) => p.id === id)?.name
  const bluff = shown.kind === 'bluff'
  const mine = shown.winner === s.you ? 'win' : shown.loser === s.you ? 'lose' : 'watch'
  const claimer = bluff ? shown.loser : shown.winner
  return (
    <div className={`result ${mine} ${bluff ? 'bluff' : 'honest'}`} key={shown.id}>
      <div className="result-inner">
        <div className="result-title">
          {mine === 'win' ? '🏆 YOU WON!' : mine === 'lose' ? '💀 YOU LOST!' : bluff ? '🤥 BLUFF CAUGHT!' : '🛡️ CHALLENGE FAILED!'}
        </div>
        <div className="result-card">
          {bluff ? <Card c={{ char: shown.char, revealed: true }} size="lg" /> : <Card c={{ char: shown.char }} size="lg" />}
        </div>
        <div className="result-sub">
          {bluff ? `${nm(claimer)} had no ${upper(shown.char)}` : `${nm(claimer)} really had ${upper(shown.char)}`}
          <br />
          {nm(shown.loser)} loses an influence
        </div>
      </div>
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} className="spark" style={{ left: `${(i * 53) % 100}%`, animationDelay: `${(i % 7) * 0.1}s` }}>{mine === 'lose' ? '💥' : mine === 'win' ? '✨' : '❔'}</span>
      ))}
    </div>
  )
}

function Game({ s }) {
  const [err, setErr] = useState('')
  const [target, setTarget] = useState(null)
  const [keep, setKeep] = useState([])
  const [confirm, setConfirm] = useState(null)
  const send = (ev, data) => emit(ev, data).then(() => setErr('')).catch((e) => setErr(e.message))

  const me = s.players.find((p) => p.id === s.you)
  const nm = (id) => s.players.find((p) => p.id === id)?.name
  const myTurn = s.phase === 'action' && s.turn === s.you
  const a = s.action
  const hiddenCount = me.cards.filter((c) => !c.revealed).length
  const ask = (claim, go) =>
    setConfirm({ title: '⚔️ Challenge?', yes: 'Yes, challenge', go, body: <>{claim}. If they really have it, <b>you lose a card</b>. If they're bluffing, they do.</> })
  // claiming a character you don't hold is a bluff: ask for confirmation first
  const guard = (char, what, go) =>
    !char || me.cards.some((c) => !c.revealed && c.char === char) ? go() : setConfirm({ title: '🤥 Bluff?', yes: 'Yes, bluff', go, body: <>You don't have <b>{upper(char)}</b>. <b>{what}</b> would be a bluff — if someone challenges, you lose a card.</> })

  useEffect(() => { setKeep([]); setTarget(null) }, [s.phase, s.turn])

  // coin flight animation: diff coins between consecutive states
  const prevCoins = useRef(null)
  useEffect(() => {
    const now = Object.fromEntries(s.players.map((p) => [p.id, p.coins]))
    const old = prevCoins.current
    prevCoins.current = now
    if (!old) return
    const gain = [], loss = []
    for (const p of s.players) {
      const d = now[p.id] - (old[p.id] ?? now[p.id])
      if (d > 0) gain.push([p.id, d])
      else if (d < 0) loss.push([p.id, -d])
    }
    if (gain.length === 1 && loss.length === 1) flyCoins(coinEl(loss[0][0]), coinEl(gain[0][0]), Math.min(gain[0][1], loss[0][1]))
    else {
      for (const [id, n] of loss) flyCoins(coinEl(id), bankEl(), n)
      for (const [id, n] of gain) flyCoins(bankEl(), coinEl(id), n)
    }
  }, [s.players])

  const status = (() => {
    if (s.phase === 'over') return `🏆 ${nm(s.winner)} wins!`
    const who = s.waitingFor.map(nm).join(', ')
    if (s.phase === 'action') return myTurn ? 'Your turn — choose an action' : `Waiting for ${who}…`
    if (s.phase === 'response') return `Waiting for ${who} to challenge / block / pass`
    if (s.phase === 'blockResponse') return `${nm(a.actor)} may challenge ${nm(a.blocker)}'s block`
    if (s.phase === 'lose') return `${nm(s.losing)} must lose an influence`
    if (s.phase === 'exchange') return `${nm(a.actor)} is exchanging cards…`
  })()

  const lastEvent = [...s.log].reverse().find((l) => !l.startsWith('—'))
  const mustCoup = myTurn && me.coins >= 10
  const enemies = s.players.filter((p) => p.id !== s.you && p.alive)
  const tgt = target ?? (enemies.length === 1 ? enemies[0].id : null)

  return (
    <>
      {err && <div className="err">{err}</div>}
      {s.phase === 'over' && <Confetti />}
      <ChallengeResult s={s} />
      {lastEvent && <div className="banner" key={s.log.length}>{logIcon(lastEvent)} {lastEvent}</div>}
      <div className="card-box status" data-bank>
        <h3>{status}</h3>
        <span className="muted">Room {s.code} · Deck {s.deckCount}</span>
      </div>

      <div className="players" style={{ gridTemplateColumns: `repeat(${s.players.length <= 2 ? s.players.length : s.players.length === 4 ? 2 : 3}, 1fr)` }}>
        {s.players.map((p) => (
          <div key={p.id} data-pid={p.id} className={`player ${p.id === s.you ? 'me' : ''} ${s.turn === p.id ? 'turn' : ''} ${s.waitingFor.includes(p.id) ? 'waiting' : ''} ${p.alive ? '' : 'dead'}`}>
            {s.turn === p.id && s.phase !== 'over' && <div className="turn-tag">▶ TURN</div>}
            <div className="nm">
              <span>{p.id === s.hostId ? '👑 ' : ''}{p.name}{p.id === s.you && ' (you)'}{!p.connected && ' 📴'}</span>
              <span className="coins pop" key={p.coins}>🪙 {p.coins}</span>
            </div>
            <div className="cards">{p.cards.map((c, i) => <Card key={i} c={c} size="md" delay={i * 150} mine={p.id === s.you} />)}</div>
            {!p.alive && <div className="out">💀 OUT</div>}
          </div>
        ))}
      </div>

      <div className="card-box">
        <h3>🎙️ Play-by-play</h3>
        <Log lines={s.log} />
      </div>

      {confirm && (
        <div className="modal-bg" onClick={() => setConfirm(null)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <h2>{confirm.title}</h2>
            <p>{confirm.body}</p>
            <div className="row">
              <button className="danger" onClick={() => { const go = confirm.go; setConfirm(null); go() }}>{confirm.yes}</button>
              <button onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* ----- my controls: pinned to the bottom of the screen ----- */}
      {(myTurn || (s.phase === 'response' && s.myOptions) || (s.phase === 'blockResponse' && s.iAmBlocked) ||
        (s.phase === 'lose' && s.losing === s.you) || s.exchangePool || s.phase === 'over') && (
        <div className="dock">
          {myTurn && (
            <>
              <h3>Your turn{mustCoup ? ' — you must Coup!' : ''}</h3>
              <div className="targets">
                {enemies.map((p) => (
                  <button key={p.id} className={tgt === p.id ? 'primary' : ''} onClick={() => setTarget(p.id)}>🎯 {p.name}</button>
                ))}
              </div>
              <div className="actions">
                {ACTIONS.map((x) => {
                  const off = (mustCoup && x.type !== 'coup') || me.coins < (x.cost ?? 0) || (x.target && !tgt)
                  return (
                    <button key={x.type} disabled={off} onClick={() => guard(x.char, x.label, () => send('act', { type: x.type, target: tgt }))}>
                      {x.label}<small>{x.target && !tgt ? 'pick a target' : x.info}</small>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {s.phase === 'response' && a && s.myOptions && (
            <>
              <h3>{nm(a.actor)}: {a.type}{a.target ? ` → ${nm(a.target)}` : ''}</h3>
              <div className="actions">
                <button onClick={() => send('respond', { kind: 'pass' })}>✅ Allow</button>
                {s.myOptions.canChallenge && <button className="danger" onClick={() => ask(`${nm(a.actor)} claims ${upper(ACTIONS.find((x) => x.type === a.type)?.char)}`, () => send('respond', { kind: 'challenge' }))}>⚔️ Challenge</button>}
                {s.myOptions.blockChars.map((c) => (
                  <button key={c} className="primary" onClick={() => guard(c, `Block with ${upper(c)}`, () => send('respond', { kind: 'block', char: c }))}>🛡️ Block with {upper(c)}</button>
                ))}
              </div>
            </>
          )}

          {s.phase === 'blockResponse' && s.iAmBlocked && (
            <>
              <h3>{nm(a.blocker)} blocks with {upper(a.blockChar)}</h3>
              <div className="actions">
                <button onClick={() => send('respond', { kind: 'pass' })}>Accept block</button>
                <button className="danger" onClick={() => ask(`${nm(a.blocker)} claims ${upper(a.blockChar)}`, () => send('respond', { kind: 'challenge' }))}>⚔️ Challenge block</button>
              </div>
            </>
          )}

          {s.phase === 'lose' && s.losing === s.you && (
            <>
              <h3>Tap a card to lose</h3>
              <div className="cards pick">
                {me.cards.map((c, i) => !c.revealed && <Card key={i} c={c} size="lg" onClick={() => send('lose', { index: i })} />)}
              </div>
            </>
          )}

          {s.exchangePool && (
            <>
              <h3>Keep {hiddenCount} card{hiddenCount > 1 ? 's' : ''} ({keep.length}/{hiddenCount})</h3>
              <div className="cards pick">
                {s.exchangePool.map((c, i) => (
                  <Card key={i} c={{ char: c }} size="lg" sel={keep.includes(i)}
                    onClick={() => setKeep((k) => (k.includes(i) ? k.filter((x) => x !== i) : [...k, i]))} />
                ))}
              </div>
              <button className="primary wide" disabled={keep.length !== hiddenCount} onClick={() => send('exchange', { keep })}>Confirm</button>
            </>
          )}

          {s.phase === 'over' && (
            s.hostId === s.you
              ? <button className="primary wide" onClick={() => send('rematch')}>Back to lobby</button>
              : <div className="muted">Waiting for host to start a rematch…</div>
          )}
        </div>
      )}
    </>
  )
}

const logIcon = (l) =>
  /wins/.test(l) ? '🏆' : /challenges/.test(l) ? '⚔️' : /bluff|has no|fails/.test(l) ? '🤥' : /blocks|block stands|accepts/.test(l) ? '🛡️'
  : /loses|eliminated|assassinated/.test(l) ? '💀' : /Coup/.test(l) ? '💥' : /steals/.test(l) ? '🦹' : /coins|Income/.test(l) ? '🪙'
  : /reveals/.test(l) ? '🃏' : /exchang/i.test(l) ? '🔄' : /joined/.test(l) ? '👋' : /started/.test(l) ? '🎬' : '🎲'

function Log({ lines }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.scrollTo({ top: 1e6, behavior: 'smooth' }) }, [lines])
  return (
    <div className="log" ref={ref}>
      {lines.map((l, i) =>
        l.startsWith('—') ? (
          <div key={i} className="turn-divider"><span>{l.replace(/—/g, '').trim()}</span></div>
        ) : (
          <div key={i} className={`bubble ${i === lines.length - 1 ? 'new' : ''}`}><span className="ic">{logIcon(l)}</span>{l}</div>
        ),
      )}
    </div>
  )
}

const CONFETTI = Array.from({ length: 40 }, (_, i) => ({ left: (i * 37) % 100, delay: (i % 10) * 0.25, e: ['🎉', '✨', '🪙', '🎊', '👑'][i % 5] }))
function Confetti() {
  return <div className="confetti">{CONFETTI.map((c, i) => <span key={i} style={{ left: `${c.left}%`, animationDelay: `${c.delay}s` }}>{c.e}</span>)}</div>
}

export default function App() {
  const roomFromUrl = new URLSearchParams(location.search).get('room')?.toUpperCase()
  const [state, setState] = useState(null)
  const [connected, setConnected] = useState(socket.connected)
  const [session, setSession] = useState(null) // {code, playerId}

  useEffect(() => {
    const onState = (s) => setState(s)
    const onConn = () => setConnected(true)
    const onDisc = () => setConnected(false)
    socket.on('state', onState)
    socket.on('connect', onConn)
    socket.on('disconnect', onDisc)
    return () => { socket.off('state', onState); socket.off('connect', onConn); socket.off('disconnect', onDisc) }
  }, [])

  // auto-rejoin on reconnect / page refresh
  useEffect(() => {
    const code = session?.code ?? roomFromUrl
    const pid = code && localStorage.getItem(`coup:${code}`)
    if (connected && pid && !state) {
      emit('join', { code, playerId: pid }).then((r) => setSession(r)).catch(() => localStorage.removeItem(`coup:${code}`))
    }
    if (connected && session && state) emit('join', { code: session.code, playerId: session.playerId }).catch(() => {})
  }, [connected]) // eslint-disable-line

  const enter = (res) => {
    localStorage.setItem(`coup:${res.code}`, res.playerId)
    history.replaceState(null, '', `?room=${res.code}`)
    setSession(res)
  }

  if (!state) return <><Landing roomFromUrl={roomFromUrl} onEnter={enter} /><Rules /></>
  return (
    <>
      {!connected && <div className="err">Reconnecting…</div>}
      {state.phase === 'lobby' ? <Lobby s={state} /> : <Game s={state} />}
      <Rules />
    </>
  )
}
