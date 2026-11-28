"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Snow, Lights, FestiveFonts } from "@/components/Festive";

// Draw-night prize wheel. Every eligible player gets a slice sized by their
// number of entries. The winner is picked on the server with the same secure
// weighted draw as the admin tab, and the wheel then spins to land on them.
// Emails are never shown on this page, so it's safe to share on stream.

type Entrant = {
  emailKey: string;
  nickname: string;
  disqualified?: boolean;
  breakdown: { total: number };
};
type Winner = { emailKey: string; nickname: string; prize: string };
type Settings = { title: string; prizes: string[]; winners: Winner[] };

const SLICE_COLORS = ["#c8102e", "#1f7a3f", "#f4c430", "#fffaf0", "#7a1020", "#2ecc71"];
const TEXT_ON = (c: string) => (c === "#f4c430" || c === "#fffaf0" || c === "#2ecc71" ? "#1a0f08" : "#fffaf0");
const SPIN_MS = 7000;

type Slice = { e: Entrant; start: number; end: number; color: string };

export default function PrizeWheel() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [entrants, setEntrants] = useState<Entrant[]>([]);
  const [prize, setPrize] = useState("");
  const [rotation, setRotation] = useState(0); // radians
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<Winner | null>(null);
  const [error, setError] = useState("");
  const [practice, setPractice] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);

  async function load() {
    const d = await fetch("/api/giveaway/admin", { cache: "no-store" }).then((r) => r.json());
    if (d.settings) {
      setSettings(d.settings);
      setPrize((p) => p || nextPrize(d.settings) || "");
    }
    setEntrants(d.entrants || []);
  }

  function nextPrize(s: Settings) {
    const won = new Set(s.winners.map((w) => w.prize));
    return s.prizes.find((p) => !won.has(p)) || s.prizes[0];
  }

  useEffect(() => { load(); }, []);

  // Everyone still eligible: not disqualified and hasn't already won.
  const slices: Slice[] = useMemo(() => {
    const already = new Set((settings?.winners || []).map((w) => w.emailKey));
    let pool = entrants.filter((e) => !e.disqualified && !already.has(e.emailKey) && e.breakdown.total > 0);
    if (practice && pool.length === 0) {
      // Pretend players so Jackie can rehearse before anyone has entered.
      pool = [
        ["Cocoa Queen", 9], ["TinselTom", 4], ["Jingle Jen", 12], ["Grinch Fan", 2], ["Nana B", 6],
        ["Midnight Mike", 8], ["Overthinker22", 3], ["Elf on a Shelf", 5], ["Sugarplum", 1], ["Die Hard Dave", 7],
      ].map(([n, t], i) => ({ emailKey: `demo${i}`, nickname: n as string, breakdown: { total: t as number } }));
    }
    const total = pool.reduce((n, e) => n + e.breakdown.total, 0);
    let a = 0;
    return pool.map((e, i) => {
      const size = (e.breakdown.total / total) * Math.PI * 2;
      const s = { e, start: a, end: a + size, color: SLICE_COLORS[i % SLICE_COLORS.length] };
      a += size;
      return s;
    });
  }, [entrants, settings, practice]);

  const totalEntries = slices.reduce((n, s) => n + s.e.breakdown.total, 0);

  // Draw the wheel whenever it turns.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const size = c.width;
    const r = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(r, r);
    ctx.rotate(rotation);
    if (slices.length === 0) {
      ctx.fillStyle = "rgba(255,255,255,.1)";
      ctx.beginPath();
      ctx.arc(0, 0, r - 8, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of slices) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r - 8, s.start, s.end);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.25)";
      ctx.lineWidth = 1;
      ctx.stroke();
      const angle = s.end - s.start;
      if (angle > 0.07) {
        ctx.save();
        const mid = s.start + angle / 2;
        ctx.rotate(mid);
        const screen = (((mid + rotation) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const flip = screen > Math.PI / 2 && screen < (Math.PI * 3) / 2;
        if (flip) {
          ctx.rotate(Math.PI);
          ctx.translate(-(r - 24) * 2 + 0, 0);
        }
        ctx.textAlign = flip ? "left" : "right";
        ctx.textBaseline = "middle";
        ctx.fillStyle = TEXT_ON(s.color);
        const fontPx = Math.max(11, Math.min(22, angle * 120));
        ctx.font = `700 ${fontPx}px Poppins, sans-serif`;
        const label = s.e.nickname.length > 16 ? s.e.nickname.slice(0, 15) + "…" : s.e.nickname;
        ctx.fillText(label, r - 24, 0);
        ctx.restore();
      }
    }
    ctx.restore();
    // gold rim with bulbs
    ctx.beginPath();
    ctx.arc(r, r, r - 6, 0, Math.PI * 2);
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#f4c430";
    ctx.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(r + Math.cos(a) * (r - 6), r + Math.sin(a) * (r - 6), 4, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? "#fffaf0" : "#c8102e";
      ctx.fill();
    }
    // center
    ctx.beginPath();
    ctx.arc(r, r, 46, 0, Math.PI * 2);
    ctx.fillStyle = "#0d2b1d";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#f4c430";
    ctx.stroke();
    ctx.font = "34px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🎁", r, r + 2);
  }, [rotation, slices]);

  function confetti() {
    const c = confettiRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const colors = ["#c8102e", "#f4c430", "#2ecc71", "#fffaf0", "#ff7eb6"];
    const parts = Array.from({ length: 220 }, () => ({
      x: c.width / 2, y: c.height / 3,
      vx: (Math.random() - 0.5) * 16, vy: Math.random() * -14 - 4,
      s: Math.random() * 7 + 4, c: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
    }));
    const startT = performance.now();
    const tick = (t: number) => {
      ctx.clearRect(0, 0, c.width, c.height);
      for (const p of parts) {
        p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      }
      if (t - startT < 4500) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, c.width, c.height);
    };
    requestAnimationFrame(tick);
  }

  async function spin() {
    if (spinning) return;
    if (slices.length === 0) { setError("No eligible players on the wheel yet. Try practice mode."); return; }
    if (!practice && !prize) { setError("Pick a prize first, or add prizes in the Giveaway settings."); return; }
    setError("");
    setWinner(null);
    setSpinning(true);
    let w: Winner | null = null;
    if (practice) {
      // Practice spin: picked right here and never saved.
      let ticket = Math.random() * totalEntries;
      const pick = slices.find((s) => (ticket -= s.e.breakdown.total) < 0) || slices[slices.length - 1];
      w = { emailKey: pick.e.emailKey, nickname: pick.e.nickname, prize: `${prize || "Practice prize"} (practice spin, not saved)` };
    } else try {
      const res = await fetch("/api/giveaway/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "draw", prize }),
      });
      const d = await res.json();
      if (!d.winner) throw new Error(d.error || "Couldn't draw a winner.");
      w = { emailKey: d.winner.emailKey, nickname: d.winner.nickname, prize: d.winner.prize };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't draw a winner.");
      setSpinning(false);
      return;
    }

    // Land the pointer (at the top) somewhere inside the winner's slice.
    const slice = slices.find((s) => s.e.emailKey === w!.emailKey);
    const pointer = -Math.PI / 2;
    const inside = slice ? slice.start + (slice.end - slice.start) * (0.2 + Math.random() * 0.6) : 0;
    const base = pointer - inside;
    const current = rotation;
    const turns = 6 + Math.floor(Math.random() * 3);
    let target = base + Math.PI * 2 * Math.ceil((current - base) / (Math.PI * 2));
    target += Math.PI * 2 * turns;

    const startT = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 4);
    const step = (t: number) => {
      const p = Math.min(1, (t - startT) / SPIN_MS);
      setRotation(current + (target - current) * ease(p));
      if (p < 1) requestAnimationFrame(step);
      else {
        setWinner(w);
        setSpinning(false);
        confetti();
      }
    };
    requestAnimationFrame(step);
  }

  async function afterWinner() {
    if (practice) { setWinner(null); return; }
    // Reload so the winner's slice is removed for the next prize.
    await load();
    setWinner(null);
    setRotation(0);
    setPrize("");
  }

  useEffect(() => {
    if (settings && !prize) setPrize(nextPrize(settings) || "");
  }, [settings, prize]);

  return (
    <div style={S.page}>
      <FestiveFonts />
      <Snow />
      <Lights />
      <canvas ref={confettiRef} style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 5 }} />
      <div style={S.wrap}>
        <a href="/site-admin" style={S.back}>‹ Back to admin</a>
        <h1 style={S.h1}>{settings?.title || "12 Days of Christmas with Jackie"}</h1>
        <div style={S.sub}>{slices.length} players · {totalEntries} entries on the wheel</div>

        <div style={S.stage}>
          <div style={S.pointer} />
          <canvas ref={canvasRef} width={560} height={560} style={S.wheel} />
        </div>

        {winner ? (
          <div style={S.winnerCard}>
            <div style={S.kicker}>🎉 WE HAVE A WINNER 🎉</div>
            <div style={S.winnerName}>{winner.nickname}</div>
            <div style={S.prize}>{winner.prize}</div>
            <button style={S.next} onClick={afterWinner}>Next prize →</button>
          </div>
        ) : (
          <div style={S.controls}>
            <select style={S.select} value={prize} onChange={(e) => setPrize(e.target.value)} disabled={spinning}>
              {(settings?.prizes || []).length === 0 && <option value="">No prizes loaded yet</option>}
              {(settings?.prizes || []).map((p) => (
                <option key={p} value={p}>
                  {settings?.winners.some((w) => w.prize === p) ? "✓ " : ""}{p}
                </option>
              ))}
            </select>
            <button style={S.spin} onClick={spin} disabled={spinning || slices.length === 0}>
              {spinning ? "Spinning..." : practice ? "PRACTICE SPIN" : "SPIN 🎄"}
            </button>
            <label style={{ fontSize: 13, color: "#cfe3d2", display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={practice} onChange={(e) => { setPractice(e.target.checked); setWinner(null); }} disabled={spinning} />
              Practice mode (nothing is saved{entrants.length === 0 ? ", uses pretend players" : ""})
            </label>
            {error && <div style={{ color: "#ff8a8a", fontSize: 13 }}>{error}</div>}
          </div>
        )}

        {settings && settings.winners.length > 0 && (
          <div style={S.list}>
            <div style={S.kicker}>WINNERS SO FAR</div>
            {settings.winners.map((w) => (
              <div key={w.emailKey} style={{ fontSize: 14, marginTop: 6 }}>🏆 <b>{w.nickname}</b> · {w.prize}</div>
            ))}
          </div>
        )}
        <p style={S.note}>
          The winner is picked by the same secure random draw as the admin tab, weighted by entries. The wheel just shows it in style.
          Emails never appear on this page, so it's safe to share on stream.
        </p>
      </div>
    </div>
  );
}

const S: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh", color: "#fdf6ff", fontFamily: "'Poppins', sans-serif", paddingBottom: 40,
    background:
      "radial-gradient(circle at 15% 8%, rgba(230,57,70,.35), transparent 42%), radial-gradient(circle at 85% 18%, rgba(244,196,48,.18), transparent 40%), linear-gradient(180deg, #0d2b1d 0%, #123826 45%, #4a0f1c 100%)",
  },
  wrap: { maxWidth: 720, margin: "0 auto", padding: "0 18px", textAlign: "center", position: "relative", zIndex: 1 },
  back: { display: "block", textAlign: "left", marginTop: 8, color: "#cfe3d2", fontSize: 13, textDecoration: "none" },
  h1: {
    margin: "6px 0 2px", fontSize: 40, fontWeight: 700, color: "#fffaf0",
    fontFamily: "'Dancing Script', 'Poppins', cursive", textShadow: "0 0 18px rgba(244,196,48,.45), 0 2px 0 #7a1020",
  },
  sub: { fontSize: 13, color: "#cfe3d2" },
  stage: { position: "relative", width: "min(560px, 92vw)", margin: "18px auto 0" },
  wheel: { width: "100%", height: "auto", display: "block", filter: "drop-shadow(0 0 26px rgba(244,196,48,.35))" },
  pointer: {
    position: "absolute", top: -6, left: "50%", transform: "translateX(-50%)", zIndex: 2,
    width: 0, height: 0, borderLeft: "18px solid transparent", borderRight: "18px solid transparent",
    borderTop: "34px solid #f4c430", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.5))",
  },
  controls: { display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginTop: 20 },
  select: {
    padding: "10px 14px", borderRadius: 12, border: "1px solid rgba(244,196,48,.5)", background: "rgba(0,0,0,.4)",
    color: "#fdf6ff", fontSize: 14, fontFamily: "inherit", maxWidth: "100%",
  },
  spin: {
    padding: "16px 54px", borderRadius: 999, border: "none", fontSize: 22, fontWeight: 800, letterSpacing: ".08em",
    color: "#fff", background: "linear-gradient(90deg,#c8102e,#e63946)", boxShadow: "0 0 24px rgba(230,57,70,.6)",
    cursor: "pointer", fontFamily: "inherit",
  },
  winnerCard: {
    marginTop: 20, padding: "20px 18px", borderRadius: 20, border: "2px solid #f4c430",
    background: "linear-gradient(135deg, rgba(244,196,48,.28), rgba(230,57,70,.28))", boxShadow: "0 0 40px rgba(244,196,48,.35)",
  },
  kicker: { fontSize: 12, letterSpacing: ".2em", color: "#f4c430", fontWeight: 700 },
  winnerName: { fontSize: 38, fontWeight: 800, margin: "6px 0" },
  prize: { fontSize: 15, color: "#fffaf0" },
  next: {
    marginTop: 14, padding: "10px 22px", borderRadius: 999, border: "none", background: "#2ecc71", color: "#0d2b1d",
    fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
  },
  list: { marginTop: 22, padding: 14, borderRadius: 14, background: "rgba(8,28,18,.62)", border: "1px solid rgba(244,196,48,.35)" },
  note: { fontSize: 11.5, color: "#cfe3d2", marginTop: 18, lineHeight: 1.5 },
};
