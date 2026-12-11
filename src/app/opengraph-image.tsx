import { ImageResponse } from "next/og";

import { site } from "@/lib/site";

// The preview card shown when a link to the site is shared or cited.
export const alt = `${site.name}: ${site.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const FEATURES = ["Lessons", "Quantum Lab", "Qiskit · Cirq · PennyLane", "AI Tutor", "Certificates"];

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
          padding: 72,
          color: "#ffffff",
          background: "linear-gradient(135deg, #05070d 0%, #0b1424 55%, #1a1033 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", fontSize: 30, fontWeight: 600, letterSpacing: -0.5 }}>
          <div style={{ display: "flex", width: 18, height: 18, borderRadius: 9, background: "#3b82f6", marginRight: 16 }} />
          {site.name}
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -3, maxWidth: 980 }}>
            Learn quantum computing by building it.
          </div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 30, color: "rgba(255,255,255,0.7)", maxWidth: 940, lineHeight: 1.35 }}>
            Structured lessons, a live circuit simulator, in-browser coding and an AI tutor.
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap" }}>
          {FEATURES.map((feature) => (
            <div
              key={feature}
              style={{
                display: "flex",
                marginRight: 14,
                padding: "12px 22px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.09)",
                fontSize: 24,
                color: "rgba(255,255,255,0.9)",
              }}
            >
              {feature}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
