"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { ShowState } from "../../../lib/state";
import { formatTip } from "../../../lib/format";

const REQUEST_URL_FALLBACK = "https://jackieespada.com/request?show=hooks-harmony";
const MAX_QUEUE = 20;

const hhTheme = {
  "--stage": "#0d1117",
  "--stage2": "#161c26",
  "--haze": "#692dad",
  "--wire": "#234249",
  "--live": "#00c3da",
  "--signal": "#c401b0",
  "--gold": "#00c3da",
  "--ink": "#eaf6f8",
  "--ink-dim": "#7fa3ab",
} as React.CSSProperties;

export default function HooksHarmonyOverlayPage() {
  const [state, setState] = useState<ShowState | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [requestUrl, setRequestUrl] = useState(REQUEST_URL_FALLBACK);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setRequestUrl(`${window.location.origin}/request?show=hooks-harmony`);
    }
  }, []);

  useEffect(() => {
    if (!requestUrl) return;
    QRCode.toDataURL(requestUrl, { margin: 1, color: { dark: "#0d1117", light: "#ffffff" } }).then(setQrDataUrl);
  }, [requestUrl]);

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/hooks-harmony/state");
      const data = await res.json();
      setState(data);
    }
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  const queueList = state?.queue || [];
  const firstPickIndex = state?.firstPicksFirst ? queueList.findIndex((r) => r.tipped || !r.round || r.round < 2) : -1;
  const upNext = queueList[firstPickIndex === -1 ? 0 : firstPickIndex] || null;
  const queueCount = state?.queue?.length ?? 0;
  const isOpen = state?.requestsOpen !== false && queueCount < MAX_QUEUE;

  // Add ?bg=christmas to the overlay URL in OBS for the holiday background.
  const [bgSrc, setBgSrc] = useState("/hooks-harmony-bg.webm");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("bg") === "christmas") setBgSrc("/hooks-harmony-christmas-bg.webm");
  }, []);

  return (
    <div style={{ ...hhTheme, width: "1920px", height: "1080px", position: "relative", background: "transparent", overflow: "hidden" }}>
      <video key={bgSrc} autoPlay muted loop playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}>
        <source src={bgSrc} type="video/webm" />
      </video>

      <div style={{ position: "absolute", inset: 0 }}>
        <div style={panelStyle("left")}>
          {state?.theme && (
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: ".06em",
                textTransform: "uppercase",
                color: "#08181a",
                background: "var(--gold)",
                borderRadius: 999,
                padding: "4px 12px",
                display: "inline-block",
                marginBottom: 10,
              }}
            >
              {state.theme}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 8 }}>
            <span style={dotStyle} />
            <span style={tagStyle}>Now playing</span>
            <span style={{ display: "flex", gap: 4, alignItems: "flex-end", height: 16, marginLeft: 4 }}>
              {[0, 1, 2, 3].map((i) => (
                <i key={i} style={{ width: 3.5, background: "var(--gold)", display: "block", borderRadius: 1, animation: `eq 1s ease-in-out infinite ${i * 0.15}s` }} />
              ))}
            </span>
          </div>
                    {state?.nowPlaying?.vip && <div style={vipBadgeStyle}>{state.nowPlaying.founding ? "★ FOUNDING VIP REQUEST" : "★ VIP REQUEST"}</div>}
          <div style={{ fontWeight: 700, fontSize: 30, lineHeight: 1.15, color: "#fff" }}>{state?.nowPlaying?.title || "—"}</div>
          <div style={{ color: "#a8dbe2", fontSize: 20, marginTop: 6 }}>{state?.nowPlaying?.artist || ""}</div>
          {formatTip(state?.nowPlaying?.tipCents) && (
            <div style={tipBadgeStyle}>💸 {formatTip(state?.nowPlaying?.tipCents)} request</div>
          )}
          {state?.nowPlaying?.name && (
            <div style={{ color: "var(--gold)", fontSize: 15, marginTop: 6 }}>requested by {state.nowPlaying.name}</div>
          )}
          {state?.nowPlaying?.message && (
            <div style={{ color: "#fff", fontSize: 15, marginTop: 8, fontStyle: "italic", lineHeight: 1.3 }}>
              "{state.nowPlaying.message}"
            </div>
          )}

          <div style={{ height: 1, background: "rgba(0,195,218,.35)", margin: "18px 0" }} />

          <div style={miniPillStyle}>
            <div style={miniTagStyle}>Last played</div>
            <div style={miniTitleStyle}>{state?.lastPlayed?.title || "—"}</div>
            <div style={miniArtistStyle}>{state?.lastPlayed?.artist || ""}</div>
          </div>
          <div style={{ ...miniPillStyle, marginTop: 12 }}>
            <div style={miniTagStyle}>Up next</div>
                        {upNext?.vip && <div style={{ ...vipBadgeStyle, fontSize: 12, marginTop: 4, marginBottom: 2 }}>{upNext.founding ? "★ FOUNDING VIP" : "★ VIP"}</div>}
            <div style={miniTitleStyle}>{upNext?.title || "—"}</div>
            {formatTip(upNext?.tipCents) && <div style={{ ...miniArtistStyle, color: "var(--gold)", fontWeight: 700 }}>💸 {formatTip(upNext?.tipCents)}</div>}
            <div style={miniArtistStyle}>{upNext?.artist || ""}</div>
          </div>
        </div>

        <div style={{ position: "absolute", top: "50%", right: "99px", transform: "translateY(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <VacancySign isOpen={isOpen} />
          <div style={boxVisualStyle()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 8 }}>
              <span style={dotStyle} />
              <span style={tagStyle}>Request</span>
            </div>
            {qrDataUrl && <img src={qrDataUrl} alt="QR code to request a song" style={{ width: "100%", borderRadius: 6 }} />}
            <div style={{ color: "var(--ink-dim)", fontSize: 14, marginTop: 10, wordBreak: "break-all" }}>jackieespada.com/request</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function VacancySign({ isOpen }: { isOpen: boolean }) {
  const color = isOpen ? "#39ff6a" : "#ff3b3b";
  return (
    <div
      style={{
        background: "rgba(8,12,15,.92)",
        border: `2px solid ${color}`,
        borderRadius: 12,
        padding: "10px 22px",
        textAlign: "center",
        boxShadow: `0 0 18px ${color}, 0 0 6px ${color}`,
      }}
    >
      <div style={{ fontSize: 11, letterSpacing: ".15em", color: "var(--ink-dim)", textTransform: "uppercase", marginBottom: 2 }}>
        Requests
      </div>
      <div
        style={{
          fontSize: 20,
          fontWeight: 800,
          letterSpacing: ".1em",
          color,
          textShadow: `0 0 8px ${color}, 0 0 18px ${color}`,
          animation: isOpen ? "pulse 2.2s infinite" : "none",
        }}
      >
        {isOpen ? "OPEN" : "CLOSED"}
      </div>
    </div>
  );
}

function panelStyle(side: "left" | "right"): React.CSSProperties {
  return {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    [side]: "99px",
    background: "rgba(13,17,23,.9)",
    border: "3px solid var(--gold)",
    borderRadius: 18,
    padding: 28,
    width: "320px",
    boxShadow: "0 0 20px rgba(0,195,218,.4)",
    textAlign: "center",
  } as React.CSSProperties;
}

function boxVisualStyle(): React.CSSProperties {
  return {
    background: "rgba(13,17,23,.9)",
    border: "3px solid var(--gold)",
    borderRadius: 18,
    padding: 28,
    width: "320px",
    boxShadow: "0 0 20px rgba(0,195,218,.4)",
    textAlign: "center",
  };
}

const dotStyle: React.CSSProperties = {
  width: 10,
  height: 10,
  borderRadius: "50%",
  background: "var(--gold)",
  boxShadow: "0 0 8px var(--gold)",
  animation: "pulse 1.6s infinite",
};

const tagStyle: React.CSSProperties = {
  fontSize: 18,
  letterSpacing: ".1em",
  textTransform: "uppercase",
  color: "var(--gold)",
  fontWeight: 700,
};

const vipBadgeStyle: React.CSSProperties = {
  display: "inline-block",
  fontSize: 14,
  fontWeight: 800,
  letterSpacing: ".12em",
  color: "#0a0a0a",
  background: "var(--gold)",
  borderRadius: 999,
  padding: "3px 12px",
  marginBottom: 8,
};
const miniPillStyle: React.CSSProperties = {
  background: "rgba(0,0,0,.3)",
  border: "1px solid rgba(0,195,218,.3)",
  borderRadius: 10,
  padding: "10px 14px",
  textAlign: "center",
};

const miniTagStyle: React.CSSProperties = {
  fontSize: 15,
  letterSpacing: ".04em",
  color: "var(--gold)",
  textTransform: "uppercase",
  fontWeight: 700,
};

const miniTitleStyle: React.CSSProperties = {
  fontSize: 22,
  fontWeight: 700,
  color: "#fff",
  lineHeight: 1.2,
  marginTop: 3,
};

const miniArtistStyle: React.CSSProperties = {
  fontSize: 18,
  color: "#c8a8d8",
  marginTop: 2,
};

const tipBadgeStyle: React.CSSProperties = {
  display: "inline-block",
  marginBottom: 8,
  padding: "3px 12px",
  borderRadius: 999,
  fontSize: 14,
  fontWeight: 800,
  color: "#1a0f08",
  background: "linear-gradient(90deg, #f4c430, #ffe08a)",
  boxShadow: "0 0 12px rgba(244,196,48,.55)",
};
