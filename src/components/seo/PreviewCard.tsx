import { ImageResponse } from "next/og";

import { site } from "@/lib/site";

/*
 * The link preview for one page (a lesson, a lecture, a circuit): the same
 * look as the site's own card, with the page's title. Shown when a link is
 * shared, and by search engines and AI assistants that show a picture
 * next to a result.
 */

export const previewSize = { width: 1200, height: 630 };
export const previewType = "image/png";

type Card = {
  /** Small line above the title, e.g. "Lesson" or "Quantum circuit". */
  kicker: string;
  title: string;
  subtitle?: string;
  tags?: string[];
};

// The image font has no ket brackets: |Φ+⟩ is drawn as |Φ+>, the usual plain-text form.
const drawable = (text: string) => text.replace(/⟨/g, "<").replace(/⟩/g, ">");
const clip = (text: string, max: number) => {
  const plain = drawable(text);
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
};

export function previewCard({ kicker, title, subtitle, tags = [] }: Card): ImageResponse {
  const heading = clip(title, 90);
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
          <div style={{ display: "flex", fontSize: 28, color: "#93c5fd", marginBottom: 18 }}>{kicker}</div>
          <div
            style={{
              display: "flex",
              fontSize: heading.length > 45 ? 60 : 72,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: -2,
              maxWidth: 1040,
            }}
          >
            {heading}
          </div>
          {subtitle && (
            <div style={{ display: "flex", marginTop: 24, fontSize: 28, color: "rgba(255,255,255,0.7)", maxWidth: 1000, lineHeight: 1.35 }}>
              {clip(subtitle, 150)}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap" }}>
          {tags.slice(0, 4).map((tag) => (
            <div
              key={tag}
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
              {tag}
            </div>
          ))}
        </div>
      </div>
    ),
    previewSize,
  );
}
