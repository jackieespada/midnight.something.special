"use client";

import { useEffect, useRef, useState } from "react";
import FallingHearts, { heartPath } from "@/components/FallingHearts";
import { entriesFor } from "@/lib/bracket-entries";
import type { BracketSettings, BracketState, Entrant } from "@/lib/brackets";

// Draw-day prize wheel for a bracket. Each person's slice is sized by how many
// entries they have. The server picks and saves the winner with the same
// draw the admin tab uses, then the wheel spins to land on them. Only first
// names and last initials are ever drawn here, so it's safe on stream.

type Snap = { settings: BracketSettings; state: BracketState; entrants: Entrant[]; error?: string };
type Slice = { id: string; label: string; entries: number; start: number; end: number; color: string };

const TAU = Math.PI * 2;
const COLORS = ["#d7193f", "#fff4dc", "#8e1030", "#ffe98a", "#ff8fab", "#b9f0d4"];
const LIGHT = ["#fff4dc", "#ffe98a", "#ff8fab", "#b9f0d4"];
const PRETEND: [string, number][] = [
  ["Dana R.", 4], ["Mike T.", 2], ["Lisa W.", 3], ["Carl B.", 1], ["Tasha G.", 4],
  ["Joan P.", 1], ["Steve K.", 3], ["Nina F.", 2], ["Big Al", 4], ["Ruth M.", 2],
];

function shortName(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.` : parts[0];
}

function buildSlices(people: { id: string; label: string; entries: number }[]): Slice[] {
  const total = people.reduce((n, p) => n + p.entries, 0);
  let a = 0;
  return people.map((p, i) => {
    const start = a;
    a += (p.entries / total) * TAU;
    // Keep the last slice from matching the first one it sits next to.
    const clash = i > 0 && i === people.length - 1 && i % COLORS.length === 0;
    return { ...p, start, end: a, color: COLORS[clash ? 2 : i % COLORS.length] };
  });
}

// Same people the server draws from: eligible, and not the current winner.
function pool(d: Snap) {
  return d.entrants
    .filter((e) => !e.disqualified && e.emailKey !== d.state.winner?.emailKey && e.rounds.length > 0)
    .map((e) => ({ id: e.emailKey, label: shortName(e.name), entries: entriesFor(e) }));
}

export default function SongWheel({ slug }: { slug: string }) {
  const [d, setD] = useState<Snap | null>(null);
  const [practice, setPractice] = useState(true);
  const [slices, setSlices] = useState<Slice[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [landed, setLanded] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  const wheel = useRef<HTMLCanvasElement | null>(null);
  const party = useRef<HTMLCanvasElement | null>(null);
  const angle = useRef(0);
  const frame = useRef(0);

  function show(s: Snap, rehearse: boolean) {
    const people = pool(s);
    const pretend = PRETEND.map(([label, entries], i) => ({ id: `pretend${i}`, label, entries }));
    const next = buildSlices(rehearse && !people.length ? pretend : people);
    setSlices(next);
    return next;
  }

  async function load(): Promise<Snap> {
    const res = await fetch(`/api/brackets/admin?slug=${slug}`, { cache: "no-store" });
    if (res.status === 401) throw new Error("Log in to your admin first, then open the wheel again.");
    const s: Snap = await res.json();
    if (!res.ok) throw new Error(s.error || "The wheel couldn't load. Refresh the page.");
    setD(s);
    return s;
  }

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    load().then((s) => {
      const rehearse = Date.now() < s.settings.closes[3];
      setPractice(rehearse);
      show(s, rehearse);
    }).catch((e) => setError(e instanceof Error ? e.message : "The wheel couldn't load. Refresh the page."));
    return () => { clearInterval(t); cancelAnimationFrame(frame.current); };
  }, []);

  function paint(list: Slice[]) {
    const c = wheel.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const r = c.width / 2;
    ctx.clearRect(0, 0, c.width, c.width);
    ctx.save();
    ctx.translate(r, r);
    ctx.rotate(angle.current);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const s of list) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r - 20, s.start, s.end);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      const size = s.end - s.start;
      if (size < 0.045) continue; // too thin to read; the winner card shows the name
      ctx.save();
      ctx.rotate(s.start + size / 2);
      ctx.fillStyle = LIGHT.includes(s.color) ? "#4d0a1d" : "#ffffff";
      ctx.font = `700 ${Math.max(18, Math.min(42, size * 200))}px Poppins, sans-serif`;
      ctx.fillText(s.label.length > 16 ? s.label.slice(0, 15) + "…" : s.label, r - 46, 0, r - 190);
      ctx.restore();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(r, r, r - 14, 0, TAU);
    ctx.lineWidth = 24;
    ctx.strokeStyle = "#4d0a1d";
    ctx.stroke();
    const shape = heartPath();
    const heart = (x: number, y: number, size: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.fill(shape);
      ctx.restore();
    };
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      ctx.fillStyle = i % 2 ? "#fff4dc" : "#ff8fab";
      heart(r + Math.cos(a) * (r - 14), r + Math.sin(a) * (r - 14), 17);
    }
    ctx.beginPath();
    ctx.arc(r, r, 92, 0, TAU);
    ctx.fillStyle = "#4d0a1d";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(r, r, 78, 0, TAU);
    ctx.fillStyle = "#fff4dc";
    ctx.fill();
    ctx.fillStyle = "#d7193f";
    heart(r, r + 4, 84);
  }

  useEffect(() => { paint(slices); }, [slices]);

  function hearts() {
    const c = party.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const bits = Array.from({ length: 150 }, (_, i) => ({
      x: c.width / 2, y: c.height / 3, vx: (Math.random() - 0.5) * 17, vy: Math.random() * -15 - 4,
      size: 14 + Math.random() * 22, turn: Math.random() * TAU, color: COLORS[i % COLORS.length],
    }));
    const shape = heartPath();
    const began = performance.now();
    const tick = (t: number) => {
      ctx.clearRect(0, 0, c.width, c.height);
      for (const b of bits) {
        b.vy += 0.35; b.x += b.vx; b.y += b.vy; b.turn += 0.05;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.turn);
        ctx.fillStyle = b.color;
        ctx.scale(b.size, b.size);
        ctx.fill(shape);
        ctx.restore();
      }
      if (t - began < 4500) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, c.width, c.height);
    };
    requestAnimationFrame(tick);
  }

  async function spin(redraw = false) {
    if (spinning) return;
    setError("");
    setLanded(null);
    setAgain(false);
    setSpinning(true);
    try {
      let list = slices;
      let winnerId: string;
      if (practice) {
        const total = list.reduce((n, s) => n + s.entries, 0);
        if (!total) throw new Error("There's nobody on the wheel yet.");
        let ticket = Math.random() * total;
        winnerId = (list.find((s) => (ticket -= s.entries) < 0) || list[list.length - 1]).id;
      } else {
        list = show(await load(), false); // newest list, so the wheel matches the draw
        if (!list.length) throw new Error("There's nobody left on the wheel to draw.");
        const res = await fetch("/api/brackets/admin", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, action: "draw", redraw }),
        });
        const s: Snap = await res.json();
        if (s.error || !s.state?.winner) throw new Error(s.error || "The draw didn't go through. Try again.");
        winnerId = s.state.winner.emailKey;
        setD(s); // the slices stay as they were until it lands
      }
      const hit = list.find((s) => s.id === winnerId);
      if (!hit) throw new Error("A winner was picked, but the wheel lost their slice. Their name is in your admin.");

      // The pointer sits at the top. Stop somewhere comfortably inside their slice.
      const stop = -Math.PI / 2 - (hit.start + (hit.end - hit.start) * (0.2 + Math.random() * 0.6));
      const from = angle.current;
      const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const to = stop + TAU * (Math.ceil((from - stop) / TAU) + (quick ? 0 : 7));
      const length = quick ? 600 : 7000;
      const began = performance.now();
      const step = (t: number) => {
        const p = Math.max(0, Math.min(1, (t - began) / length));
        angle.current = from + (to - from) * (1 - Math.pow(1 - p, 4));
        paint(list);
        if (p < 1) { frame.current = requestAnimationFrame(step); return; }
        setLanded(hit.label);
        setSpinning(false);
        hearts();
      };
      frame.current = requestAnimationFrame(step);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The draw didn't go through. Try again.");
      setSpinning(false);
    }
  }

  const ready = !!d && now >= d.settings.closes[3];
  const saved = !practice && !spinning ? d?.state.winner?.display ?? null : null;
  const name = landed ?? saved;
  const entries = slices.reduce((n, s) => n + s.entries, 0);

  return (
    <div className="sw">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <FallingHearts />
      <canvas ref={party} className="sw-party" aria-hidden />
      <main>
        <a href="/site-admin">‹ Back to admin</a>
        <h1>{d?.settings.title || "Prize Wheel"}</h1>
        <p>{d ? `One spin. One winner. A ${d.settings.prize}.` : error ? "" : "Getting the wheel ready..."}</p>
        <div className="sw-stage">
          <svg viewBox="0 0 60 66" aria-hidden><path d="M30 64 L6 24 C-4 6 20 -4 30 12 C40 -4 64 6 54 24 Z" fill="#ffe98a" stroke="#4d0a1d" strokeWidth="4" /></svg>
          <canvas ref={wheel} width={1000} height={1000} role="img" aria-label={`Prize wheel with ${slices.length} people on it`} />
        </div>
        {practice && d && <div className="sw-practice">Practice mode. Nothing is saved.</div>}

        <div aria-live="polite">
          {name && (
            <div className="sw-win">
              <p>{practice ? "Practice winner" : "We have a winner!"}</p>
              <h2>{name}</h2>
              {!practice && <p>{d?.settings.prize}</p>}
            </div>
          )}
          {error && <p className="sw-error">{error}</p>}
        </div>

        {d && (
          <div className="sw-controls">
            {practice || !(landed || saved) ? (
              <button className="sw-spin" onClick={() => spin()} disabled={spinning || !slices.length || (!practice && !ready)}>
                {spinning ? "Spinning..." : practice ? "Practice spin" : "Spin the wheel"}
              </button>
            ) : again ? (
              <>
                <p>Spin for somebody new? {name} comes off the wheel and can't win this one.</p>
                <button className="sw-spin" onClick={() => spin(true)}>Yes, spin again</button>
                <button className="sw-quiet" onClick={() => setAgain(false)}>Never mind</button>
              </>
            ) : (
              <button className="sw-quiet" onClick={() => { setLanded(null); setAgain(true); show(d, false); }}>They didn't claim it, spin again</button>
            )}
            {!practice && !ready && <p>The real spin turns on when the championship closes.</p>}
            <label>
              <input id="sw-practice" type="checkbox" checked={practice} disabled={spinning}
                onChange={(e) => { setPractice(e.target.checked); setLanded(null); setAgain(false); setError(""); show(d, e.target.checked); }} />
              Practice mode{pool(d).length ? "" : " (with pretend people)"}
            </label>
            <p className="sw-small">{slices.length} people, {entries} entries. Bigger slice, more entries. No emails show up here.</p>
          </div>
        )}
      </main>
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&family=Yellowtail&display=swap');
.sw{min-height:100vh;background:#ffc9d6;color:#4d0a1d;font:16px/1.5 Poppins,sans-serif;text-align:center;overflow-x:clip}
.sw *{box-sizing:border-box}
.sw main{position:relative;z-index:1;max-width:680px;margin:0 auto;padding:14px 16px 40px}
.sw p,.sw h1,.sw h2{margin:0}
.sw a{display:block;text-align:left;padding:10px 0;font-size:14px;color:#8e1030}
.sw h1{font:400 clamp(36px,9vw,58px)/1 Yellowtail,'Brush Script MT',cursive;color:#8e1030;margin:4px 0 8px;text-wrap:balance}
.sw button{font:700 16px Poppins,sans-serif;cursor:pointer}
.sw :focus-visible{outline:3px solid #4d0a1d;outline-offset:3px}
.sw-party{position:fixed;inset:0;pointer-events:none;z-index:5}
.sw-stage{position:relative;width:min(560px,100%);margin:26px auto 0}
.sw-stage canvas{display:block;width:100%;height:auto;filter:drop-shadow(0 10px 0 rgba(142,16,48,.25))}
.sw-stage svg{position:absolute;z-index:1;left:50%;top:-20px;width:52px;transform:translateX(-50%)}
.sw-practice{display:inline-block;margin-top:20px;padding:5px 18px;border-radius:14px;background:#ffe98a;font-weight:700}
.sw-win{margin-top:20px;padding:22px 18px;border-radius:18px;background:#d7193f;color:#fff}
.sw-win h2{font-size:clamp(36px,10vw,56px);line-height:1.15}
.sw-error{margin-top:16px!important;color:#a00020;font-weight:600}
.sw-controls{display:flex;flex-direction:column;align-items:center;gap:14px;margin-top:20px}
.sw-spin{min-height:64px;padding:0 46px;border:0;border-radius:32px;background:#d7193f;color:#fff;font-size:22px!important;box-shadow:0 5px 0 #8e1030}
.sw-spin:disabled{background:#c98797;color:#4d0a1d;box-shadow:none;cursor:default}
.sw-quiet{min-height:46px;padding:0 20px;border:2px solid #8e1030;border-radius:24px;background:none;color:#8e1030}
.sw-controls label{display:flex;gap:10px;align-items:center;min-height:44px}
.sw-controls input{width:22px;height:22px;accent-color:#d7193f}
.sw-small{font-size:14px}
`;
