import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Safexy — Tu depósito de alquiler, protegido para los dos";

/**
 * Social preview card (WhatsApp / LinkedIn / Twitter) — the brand identity in
 * one image: ink base, signal lime, the two-parties mark. See MD/BRAND_IDENTITY.md.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0b0f14",
          color: "#f5f2ea",
          padding: "72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
          <svg width="88" height="88" viewBox="0 0 48 48" fill="none">
            <path
              d="M23 8 H15 A8 8 0 0 0 7 16 V32 A8 8 0 0 0 15 40 H23"
              stroke="#f5f2ea"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <path
              d="M25 8 H33 A8 8 0 0 1 41 16 V32 A8 8 0 0 1 33 40 H25"
              stroke="#f5f2ea"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <rect x="17" y="17" width="14" height="14" rx="4.5" fill="#c6f24e" />
          </svg>
          <div style={{ fontSize: 56, fontWeight: 800, letterSpacing: -1 }}>safexy</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div
            style={{
              fontSize: 76,
              fontWeight: 800,
              lineHeight: 1.05,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div>Tu depósito de alquiler,</div>
            <div>protegido para los dos</div>
          </div>
          <div style={{ fontSize: 32, color: "#9aa7b4", maxWidth: "80%" }}>
            El dinero se libera solo cuando garante y locador se ponen de acuerdo.
            Sin intermediarios ni letra chica.
          </div>
        </div>
        <div style={{ display: "flex", gap: "48px", fontSize: 28, color: "#9aa7b4" }}>
          <div style={{ color: "#c6f24e", fontWeight: 700 }}>100% USDC</div>
          <div>0,5% comisión</div>
          <div>Escrow no custodial en Stellar</div>
        </div>
      </div>
    ),
    size,
  );
}
