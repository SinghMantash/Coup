import { useEffect, useRef, useState } from 'react'
import { socket, emit } from './socket'
import Card from './Card'
import './App.css'

const ACTIONS = [
  { type: 'income', label: 'Income +1', info: 'Safe' },
  { type: 'foreignAid', label: 'Foreign Aid +2', info: 'Duke can block' },
  { type: 'coup', label: 'Coup (7)', info: 'Target loses a card', target: true, cost: 7 },
  { type: 'tax', label: 'Tax +3', info: 'Duke' },
  { type: 'assassinate', label: 'Assassinate (3)', info: 'Assassin · Contessa blocks', target: true, cost: 3 },
  { type: 'steal', label: 'Steal 2', info: 'Captain · Captain/Ambassador blocks', target: true },
  { type: 'exchange', label: 'Exchange', info: 'Ambassador' },
]

const upper = (s) => s?.toUpperCase()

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
      <button className="fab" onClick={() => setOpen(true)}>📜 How to play</button>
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
        <button className="primary" disabled={s.players.length < 3} onClick={() => emit('start').catch((e) => setErr(e.message))}>
          {s.players.length < 3 ? 'Need 3+ players' : 'Start game'}
        </button>
      ) : (
        <div className="muted">Waiting for the host to start…</div>
      )}
    </div>
  )
}

function Game({ s }) {
  const [err, setErr] = useState('')
  const [target, setTarget] = useState(null)
  const [keep, setKeep] = useState([])
  const send = (ev, data) => emit(ev, data).then(() => setErr('')).catch((e) => setErr(e.message))

  const me = s.players.find((p) => p.id === s.you)
  const nm = (id) => s.players.find((p) => p.id === id)?.name
  const myTurn = s.phase === 'action' && s.turn === s.you
  const a = s.action
  const hiddenCount = me.cards.filter((c) => !c.revealed).length

  useEffect(() => { setKeep([]); setTarget(null) }, [s.phase, s.turn])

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

  return (
    <>
      {err && <div className="err">{err}</div>}
      {s.phase === 'over' && <Confetti />}
      {lastEvent && <div className="banner" key={s.log.length}>{logIcon(lastEvent)} {lastEvent}</div>}
      <div className="card-box status">
        <h3>{status}</h3>
        <span className="muted">Room {s.code} · Deck {s.deckCount}</span>
      </div>

      <div className="players" style={{ gridTemplateColumns: `repeat(${s.players.length <= 2 ? s.players.length : s.players.length === 4 ? 2 : 3}, 1fr)` }}>
        {s.players.map((p) => (
          <div key={p.id} className={`player ${p.id === s.you ? 'me' : ''} ${s.turn === p.id ? 'turn' : ''} ${s.waitingFor.includes(p.id) ? 'waiting' : ''} ${p.alive ? '' : 'dead'}`}>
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

      {/* ----- my controls ----- */}
      {myTurn && (
        <div className="card-box">
          <h3>Choose action</h3>
          <div className="row" style={{ marginBottom: 10 }}>
            {ACTIONS.map((x) => {
              const off = (mustCoup && x.type !== 'coup') || me.coins < (x.cost ?? 0) || (x.target && !target)
              return (
                <button key={x.type} disabled={off} title={x.info} onClick={() => send('act', { type: x.type, target })}>
                  {x.label}
                </button>
              )
            })}
          </div>
          <div className="muted">Target (for Coup / Assassinate / Steal):</div>
          <div className="row">
            {enemies.map((p) => (
              <button key={p.id} className={target === p.id ? 'primary' : ''} onClick={() => setTarget(p.id)}>{p.name}</button>
            ))}
          </div>
        </div>
      )}

      {s.phase === 'response' && a && (
        <div className="card-box">
          <h3>{nm(a.actor)}: {a.type}{a.target ? ` → ${nm(a.target)}` : ''}</h3>
          {s.myOptions ? (
            <div className="row">
              <button onClick={() => send('respond', { kind: 'pass' })}>Allow</button>
              {s.myOptions.canChallenge && <button className="danger" onClick={() => send('respond', { kind: 'challenge' })}>Challenge</button>}
              {s.myOptions.blockChars.map((c) => (
                <button key={c} className="primary" onClick={() => send('respond', { kind: 'block', char: c })}>Block with {upper(c)}</button>
              ))}
            </div>
          ) : (
            <div className="muted">{s.waitingFor.length ? 'Waiting for others…' : ''}</div>
          )}
        </div>
      )}

      {s.phase === 'blockResponse' && s.iAmBlocked && (
        <div className="card-box">
          <h3>{nm(a.blocker)} blocks with {upper(a.blockChar)}</h3>
          <div className="row">
            <button onClick={() => send('respond', { kind: 'pass' })}>Accept block</button>
            <button className="danger" onClick={() => send('respond', { kind: 'challenge' })}>Challenge block</button>
          </div>
        </div>
      )}

      {s.phase === 'lose' && s.losing === s.you && (
        <div className="card-box">
          <h3>Choose a card to lose</h3>
          <div className="cards">
            {me.cards.map((c, i) => !c.revealed && <Card key={i} c={c} size="lg" onClick={() => send('lose', { index: i })} />)}
          </div>
        </div>
      )}

      {s.exchangePool && (
        <div className="card-box">
          <h3>Keep {hiddenCount} card{hiddenCount > 1 ? 's' : ''}</h3>
          <div className="cards">
            {s.exchangePool.map((c, i) => (
              <Card key={i} c={{ char: c }} size="lg" sel={keep.includes(i)}
                onClick={() => setKeep((k) => (k.includes(i) ? k.filter((x) => x !== i) : [...k, i]))} />
            ))}
          </div>
          <button className="primary" style={{ marginTop: 10 }} disabled={keep.length !== hiddenCount} onClick={() => send('exchange', { keep })}>Confirm</button>
        </div>
      )}

      {s.phase === 'over' && (
        s.hostId === s.you
          ? <button className="primary" onClick={() => send('rematch')}>Back to lobby</button>
          : <div className="muted">Waiting for host to start a rematch…</div>
      )}

      <div className="card-box">
        <h3>🎙️ Play-by-play</h3>
        <Log lines={s.log} />
      </div>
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
