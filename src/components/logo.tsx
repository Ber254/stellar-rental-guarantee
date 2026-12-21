/**
 * Safexy brand mark — two parties holding one deposit.
 *
 * Two symmetric brackets (the guarantor and the landlord) holding a single
 * rounded square between them (the deposit in escrow). Geometric, solid, no
 * gradients: it reads as a vault glyph at 16px and survives one-color printing.
 * See MD/BRAND_IDENTITY.md for the full identity brief.
 */
export function SafexyMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      fill="none"
      role="img"
      aria-label="Safexy"
    >
      <path
        d="M23 8 H15 A8 8 0 0 0 7 16 V32 A8 8 0 0 0 15 40 H23"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M25 8 H33 A8 8 0 0 1 41 16 V32 A8 8 0 0 1 33 40 H25"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <rect x="17" y="17" width="14" height="14" rx="4.5" fill="var(--accent, #c6f24e)" />
    </svg>
  );
}
