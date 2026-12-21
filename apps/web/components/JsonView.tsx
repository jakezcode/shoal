/** Small JSON highlighter: keys, strings, numbers and literals. No dependency needed for this. */
const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

export function JsonView({ value, className = "" }: { value: unknown; className?: string }) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  const out: React.ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    if (m[1] && m[2]) {
      out.push(<span key={k++} className="text-[oklch(82%_0.09_205)]">{m[1]}</span>, m[2]);
    } else if (m[1]) {
      out.push(<span key={k++} className="text-[oklch(85%_0.11_140)]">{m[1]}</span>);
    } else if (m[3]) {
      out.push(<span key={k++} className="text-[oklch(78%_0.13_320)]">{m[3]}</span>);
    } else if (m[4]) {
      out.push(<span key={k++} className="text-[oklch(85%_0.12_75)]">{m[4]}</span>);
    }
    last = at + m[0].length;
  }
  out.push(text.slice(last));
  return <pre className={`font-mono text-[12px] leading-[1.65] whitespace-pre text-mist-soft ${className}`}>{out}</pre>;
}
