/** Three fish moving as one: a shoal. Drawn as offset strokes so it stays crisp at 16px. */
export function Logo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path d="M3 8.5c3-2.6 7-2.6 10 0-3 2.6-7 2.6-10 0Z" fill="currentColor" opacity=".45" />
      <path d="M8 13c3-2.6 7-2.6 10 0-3 2.6-7 2.6-10 0Z" fill="currentColor" opacity=".75" />
      <path d="M5 17.5c3-2.6 7-2.6 10 0-3 2.6-7 2.6-10 0Z" fill="currentColor" />
      <path d="M13 8.5l2.2-1.6v3.2L13 8.5ZM18 13l2.2-1.6v3.2L18 13ZM15 17.5l2.2-1.6v3.2L15 17.5Z" fill="currentColor" opacity=".8" />
    </svg>
  );
}
