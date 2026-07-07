export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path
        d="M22 12 H42 L52 22 V42 L42 52 H22 L12 42 V22 Z"
        fill="none"
        stroke="var(--gold)"
        strokeWidth="2.4"
        strokeLinejoin="round"
        opacity="0.85"
      />
      <rect x="21" y="36" width="5.5" height="8" rx="1.4" fill="var(--muted)" />
      <rect x="29.25" y="30" width="5.5" height="14" rx="1.4" fill="var(--gold)" />
      <rect x="37.5" y="24" width="5.5" height="20" rx="1.4" fill="var(--upheld)" />
      <path
        d="M23 25.5 l3.6 3.6 L34 21.5"
        fill="none"
        stroke="var(--upheld)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <a className="logo" href="#top" aria-label="TrustScore home">
      <LogoMark size={size} />
      <span className="logo-word">
        Trust<b>Score</b>
      </span>
    </a>
  );
}
