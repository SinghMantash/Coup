const INFO = {
  duke: { name: 'Duke', sub: ['Draw three coins', 'Block foreign aid'], bg: '#643c6b', fg: '#e8aacb' },
  assassin: { name: 'Assassin', sub: ['Pay three coins', 'to assassinate'], bg: '#424242', fg: '#9aa5a5' },
  captain: { name: 'Captain', sub: ['Steal two coins', 'Block stealing'], bg: '#284170', fg: '#85c6ee' },
  ambassador: { name: 'Ambassador', sub: ['Exchange two cards', 'Block stealing'], bg: '#5c8f66', fg: '#97c795' },
  contessa: { name: 'Contessa', sub: ['Block assassination'], bg: '#a05543', fg: '#ebb86d' },
}

function Icon({ char, fg, bg }) {
  switch (char) {
    case 'duke':
      return (
        <g fill={fg}>
          <polygon points="50,6 60,32 90,30 68,48 78,78 50,62 22,78 32,48 10,30 40,32" />
          <circle cx="50" cy="50" r="19" fill={bg} />
          <polygon points="50,40 53,47 61,48 55,53 57,61 50,57 43,61 45,53 39,48 47,47" />
        </g>
      )
    case 'assassin':
      return (
        <g fill={fg}>
          <path d="M16 50 C16 24 34 12 50 12 C66 12 84 24 84 50 L84 62 L68 62 L64 76 L36 76 L32 62 L16 62 Z" />
          <path d="M28 52 H44 L36 60 Z M72 52 H56 L64 60 Z M50 56 L58 70 H42 Z" fill={bg} />
          <path d="M44 22 l8 8 M52 22 l-8 8" stroke={bg} strokeWidth="4" />
          <rect x="38" y="80" width="24" height="10" />
        </g>
      )
    case 'captain':
      return (
        <g fill={fg}>
          <polygon points="50,6 64,28 55,28 55,52 45,52 45,28 36,28" />
          <polygon points="18,48 50,70 82,48 82,60 50,84 18,60" />
          <polygon points="18,66 50,88 82,66 82,78 50,100 18,78" transform="translate(0,-8)" />
        </g>
      )
    case 'ambassador':
      return (
        <g fill={fg}>
          <polygon points="50,32 68,50 50,68 32,50" />
          <polygon points="38,6 62,6 50,20" />
          <polygon points="38,94 62,94 50,80" />
          <polygon points="6,38 6,62 20,50" />
          <polygon points="94,38 94,62 80,50" />
        </g>
      )
    case 'contessa':
      return (
        <g fill={fg}>
          <polygon points="26,22 74,22 96,44 50,92 4,44" />
          <path d="M34 62 V50 A16 16 0 0 1 66 50 V62 L58 72 H42 Z" fill={bg} />
          <path d="M44 52 V68 M50 52 V70 M56 52 V68" stroke={fg} strokeWidth="3" />
        </g>
      )
    default:
      return null
  }
}

// size: 'sm' | 'md' | 'lg'
export default function Card({ c, size = 'md', onClick, sel, delay = 0, mine }) {
  const hiddenFace = !c.char
  const info = INFO[c.char]
  const cls = ['gcard', size, c.revealed && 'lost', sel && 'sel', onClick && 'clickable', hiddenFace && 'back', mine && !c.revealed && 'mine']
    .filter(Boolean)
    .join(' ')
  return (
    <div className={cls} onClick={onClick} style={{ animationDelay: `${delay}ms` }}>
      <div className="face" style={{ ...(info ? { background: info.bg } : {}), animationDelay: `${delay}ms` }}>
        {hiddenFace ? (
          <div className="qm">?</div>
        ) : (
          <>
            <svg viewBox="0 0 100 100" className="icon">
              <Icon char={c.char} fg={info.fg} bg={info.bg} />
            </svg>
            <div className="cname">{info.name}</div>
            <div className="csub">{info.sub.map((l) => <div key={l}>{l}</div>)}</div>
          </>
        )}
        {c.revealed && <div className="x">✕</div>}
      </div>
    </div>
  )
}
