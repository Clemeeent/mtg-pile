const PIP_COLORS: Record<string, string> = {
  W: 'bg-[#f8f0d8] text-[#3a3320]',
  U: 'bg-[#9fd3f0] text-[#0d3247]',
  B: 'bg-[#b0a5a0] text-[#1a1412]',
  R: 'bg-[#f0a08a] text-[#4a1408]',
  G: 'bg-[#a3d5ab] text-[#123a1a]',
  C: 'bg-ink-400 text-ink-950',
}

function pipClass(symbol: string): string {
  // Hybrid / phyrexian pips ("W/U", "2/R", "U/P") take the first colour we know.
  const colour = symbol.split('/').find((part) => PIP_COLORS[part])
  return colour ? PIP_COLORS[colour] : 'bg-ink-700 text-ink-100'
}

export function ManaCost({ cost, className = '' }: { cost: string; className?: string }) {
  const symbols = cost.match(/\{[^}]+\}/g)
  if (!symbols?.length) return null

  return (
    <span className={`inline-flex flex-wrap items-center gap-[3px] ${className}`}>
      {symbols.map((raw, i) => {
        const symbol = raw.slice(1, -1)
        return (
          <span
            key={`${symbol}-${i}`}
            className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-[11px] font-bold leading-none ${pipClass(symbol)}`}
            title={symbol}
          >
            {symbol.replace('/', '')}
          </span>
        )
      })}
    </span>
  )
}
