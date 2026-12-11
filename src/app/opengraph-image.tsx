import { ImageResponse } from "next/og";

export const alt = "WPI Association of Gujarat | World Powerlifting India";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background:
            "radial-gradient(circle at top right, #4c1408 0%, #160502 55%, #080201 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            fontSize: "20px",
            fontWeight: 800,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "#e6501b",
          }}
        >
          <span>WPI ASSOCIATION OF GUJARAT &bull; ESTD. 1975</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "66px",
              fontWeight: 900,
              lineHeight: 1.05,
              textTransform: "uppercase",
              letterSpacing: "-0.02em",
            }}
          >
            <span>World Powerlifting India</span>
            <span>Gujarat Governing Body</span>
          </div>
          <div
            style={{
              fontSize: "26px",
              color: "#d4d4d8",
              maxWidth: "900px",
              lineHeight: 1.35,
            }}
          >
            Sanctioned Championships, Live Platform Scoring, IPF Technical Rules, Official Rankings &amp; Coaching Academy.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.16)",
            paddingTop: "20px",
            fontSize: "18px",
            color: "#a1a1aa",
          }}
        >
          <span>LIVE ARENA &bull; CHAMPIONSHIPS &bull; LEADERBOARD &bull; VERIFY</span>
          <span style={{ color: "#e6501b", fontWeight: 700 }}>OFFICIAL PORTAL</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
