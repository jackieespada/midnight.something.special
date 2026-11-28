"use client";

import { useEffect, useState } from "react";
import { Snow, Lights, FestiveFonts } from "@/components/Festive";

type Matchup = { a: number | null; b: number | null; votesA: number; votesB: number; winner: number | null };
type Round = { name: string; status: "upcoming" | "open" | "closed"; opensAt: number; endsAt: number; matchups: Matchup[] };
type Data = {
  title: string;
  movies: string[];
  rounds: Round[];
  current: number;
  revealAt: number;
  revealed: boolean;
  champion: number | null;
  voters: number;
  myPicks: Record<number, number> | null;
};

function voterId(): string {
  try {
    let id = localStorage.getItem("bracket-voter");
    if (!id) {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      id = Array.from(bytes).map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 24);
      localStorage.setItem("bracket-voter", id);
    }
    return id;
  } catch {
    return "anon" + Math.random().toString(36).slice(2, 14);
  }
}

function countdown(ms: number) {
  if (ms <= 0) return "0m";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s}s`;
}

function dateET(ms: number) {
  return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
}

export default function BracketPage() {
  const [data, setData] = useState<Data | null>(null);
  const [now, setNow] = useState(Date.now());
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [id, setId] = useState("");

  async function load(v = id) {
    const d: Data = await fetch(`/api/bracket?voter=${v}`, { cache: "no-store" }).then((r) => r.json());
    setData(d);
    if (d.myPicks) {
      setPicks(d.myPicks);
      setSaved(true);
    }
  }

  useEffect(() => {
    const v = voterId();
    setId(v);
    load(v).catch(() => {});
    const t = setInterval(() => setNow(Date.now()), 1000);
    const r = setInterval(() => load(v).catch(() => {}), 60000);
    return () => { clearInterval(t); clearInterval(r); };
  }, []);

  async function submit() {
    if (!data) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/bracket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voterId: id, round: data.current, picks }),
      });
      const d = await res.json();
      if (d.ok) {
        setSaved(true);
        setMsg("🎄 Votes are in! You can change them until this round closes.");
        await load();
      } else {
        setMsg(d.error || "Something went wrong.");
      }
    } catch {
      setMsg("Something went wrong. Try again in a moment.");
    }
    setBusy(false);
  }

  if (!data) {
    return (
      <div style={S.page}>
        <FestiveFonts />
        <Snow />
        <Lights />
        <div style={{ ...S.wrap, textAlign: "center", paddingTop: 80 }}>Loading the North Pole... ❄</div>
      </div>
    );
  }

  const movie = (i: number | null) => (i == null ? "TBD" : data.movies[i]);
  const seed = (i: number | null) => (i == null ? "" : `#${i + 1}`);
  const cur = data.current >= 0 ? data.rounds[data.current] : null;
  const isFinal = data.current === 3;
  const firstOpens = data.rounds[0].opensAt;
  const notYet = now < firstOpens;
  const allDone = data.rounds.every((r) => r.status === "closed");
  const allPicked = cur ? cur.matchups.every((_, m) => picks[m] != null) : false;

  return (
    <div style={S.page}>
      <FestiveFonts />
      <Snow />
      <Lights />
      <div style={S.wrap}>
        <a href="/" style={S.back}>‹ Back to jackieespada.com</a>

        <header style={S.header}>
          <div style={S.kicker}>🎬 VOTE EVERY ROUND 🍿</div>
          <h1 style={S.h1}>{data.title}</h1>
          <p style={S.lead}>16 holiday classics. One champion. You decide who moves on, and the winner is revealed Christmas morning.</p>
          <div style={S.countdown}>
            {notYet && <>Voting opens in <b>{countdown(firstOpens - now)}</b></>}
            {cur && <>{cur.name} voting closes in <b>{countdown(cur.endsAt - now)}</b></>}
            {allDone && !data.revealed && <>🎁 Champion revealed in <b>{countdown(data.revealAt - now)}</b></>}
            {data.revealed && <>🎄 Merry Christmas! The votes are in.</>}
          </div>
          <div style={S.statLine}><b>{data.voters}</b> people have voted so far</div>
        </header>

        {data.revealed && data.champion != null && (
          <section style={S.champ}>
            <div style={{ fontSize: 44 }}>🏆</div>
            <div style={S.kicker}>YOUR ULTIMATE CHRISTMAS MOVIE</div>
            <div style={S.champName}>{movie(data.champion)}</div>
            <div style={S.small}>Thank you for voting! 🎄</div>
          </section>
        )}

        {cur && (
          <section style={S.card}>
            <div style={S.title}>🗳 {cur.name}: cast your votes</div>
            <p style={S.small}>Tap your pick in each matchup, then hit submit. You can change your votes until {dateET(cur.endsAt)} at 11:59 PM ET.</p>
            {cur.matchups.map((m, i) => {
              const total = m.votesA + m.votesB;
              const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
              const showResults = saved && !isFinal && total > 0;
              return (
                <div key={i} style={S.match}>
                  {[m.a, m.b].map((mv, side) => {
                    const chosen = mv != null && picks[i] === mv;
                    const v = side === 0 ? m.votesA : m.votesB;
                    return (
                      <button
                        key={side}
                        disabled={mv == null}
                        onClick={() => { if (mv != null) { setPicks({ ...picks, [i]: mv }); setSaved(false); } }}
                        style={{ ...S.pick, ...(chosen ? S.pickOn : {}) }}
                      >
                        {showResults && <span style={{ ...S.pctFill, width: `${pct(v)}%` }} />}
                        <span style={S.seed}>{seed(mv)}</span>
                        <span style={{ flex: 1, textAlign: "left", position: "relative" }}>{movie(mv)}</span>
                        {chosen && <span style={{ position: "relative" }}>✓</span>}
                        {showResults && <span style={S.pct}>{pct(v)}%</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
            {isFinal && <p style={S.small}>🤫 Championship votes stay secret until Christmas morning.</p>}
            <button style={S.cta} onClick={submit} disabled={busy || Object.keys(picks).length === 0}>
              {busy ? "Sending to Santa..." : saved ? "Update my votes" : allPicked ? "Submit my votes 🎄" : "Submit my votes"}
            </button>
            {msg && <div style={{ ...S.small, color: msg.startsWith("🎄") ? "#2ecc71" : "#ff8a8a" }}>{msg}</div>}
          </section>
        )}

        <section style={S.card}>
          <div style={S.title}>🎄 The full bracket</div>
          {data.rounds.map((r, ri) => (
            <div key={ri} style={{ marginBottom: 18 }}>
              <div style={S.roundHead}>
                <span>{r.name}</span>
                <span style={S.roundDates}>
                  {r.status === "open" ? "🟢 Voting now" : r.status === "closed" ? "Done" : `Opens ${dateET(r.opensAt + 60000)}`}
                  {" · "}ends {dateET(r.endsAt)}
                </span>
              </div>
              <div style={S.grid}>
                {r.matchups.map((m, mi) => {
                  const hideFinal = ri === 3 && !data.revealed;
                  return (
                    <div key={mi} style={S.mini}>
                      {[m.a, m.b].map((mv, side) => {
                        const won = !hideFinal && m.winner != null && m.winner === mv;
                        const lost = !hideFinal && m.winner != null && m.winner !== mv;
                        return (
                          <div key={side} style={{ ...S.miniRow, ...(won ? S.won : {}), ...(lost ? S.lost : {}) }}>
                            <span style={S.seedSm}>{seed(mv)}</span>
                            <span style={{ flex: 1 }}>{movie(mv)}</span>
                            {won && <span>⭐</span>}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          <p style={S.small}>Ties go to the higher seed. One ballot per device, so play fair, elves. 😉</p>
        </section>
      </div>
    </div>
  );
}

const S: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh", color: "#fdf6ff", fontFamily: "'Poppins', sans-serif", paddingBottom: 60,
    background:
      "radial-gradient(circle at 15% 8%, rgba(230,57,70,.35), transparent 42%), radial-gradient(circle at 85% 18%, rgba(244,196,48,.18), transparent 40%), linear-gradient(180deg, #0d2b1d 0%, #123826 45%, #4a0f1c 100%)",
  },
  wrap: { maxWidth: 760, margin: "0 auto", padding: "0 18px", position: "relative", zIndex: 1 },
  back: { display: "inline-block", marginTop: 10, color: "#cfe3d2", fontSize: 13, textDecoration: "none" },
  header: { textAlign: "center", padding: "22px 0 6px" },
  kicker: { fontSize: 12, letterSpacing: ".2em", color: "#f4c430", fontWeight: 700 },
  h1: {
    margin: "8px 0", lineHeight: 1.15, fontWeight: 700, fontSize: 42, color: "#fffaf0",
    fontFamily: "'Dancing Script', 'Poppins', cursive", textShadow: "0 0 18px rgba(244,196,48,.45), 0 2px 0 #7a1020",
  },
  lead: { color: "#e8f1e4", fontSize: 14.5, margin: "0 auto", maxWidth: 480, lineHeight: 1.55 },
  countdown: {
    display: "inline-block", marginTop: 16, padding: "10px 18px", borderRadius: 999,
    background: "rgba(230,57,70,.22)", border: "1px solid rgba(244,196,48,.6)", fontSize: 14,
  },
  statLine: { marginTop: 10, fontSize: 12.5, color: "#cfe3d2" },
  card: {
    marginTop: 18, background: "rgba(8,28,18,.62)", border: "1px solid rgba(244,196,48,.35)",
    backdropFilter: "blur(3px)", borderRadius: 18, padding: 18,
  },
  champ: {
    marginTop: 18, textAlign: "center", padding: "26px 18px", borderRadius: 20,
    background: "linear-gradient(135deg, rgba(244,196,48,.28), rgba(230,57,70,.28))", border: "2px solid #f4c430",
    boxShadow: "0 0 40px rgba(244,196,48,.35)",
  },
  champName: { fontSize: 34, fontWeight: 800, margin: "8px 0", color: "#fffaf0" },
  title: { fontSize: 13, textTransform: "uppercase", letterSpacing: ".14em", color: "#f4c430", fontWeight: 700, marginBottom: 10 },
  small: { fontSize: 12, color: "#cfe3d2", marginTop: 8, lineHeight: 1.5 },
  match: { marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,.08)", display: "flex", flexDirection: "column", gap: 6 },
  pick: {
    position: "relative", overflow: "hidden", display: "flex", alignItems: "center", gap: 10, width: "100%",
    padding: "11px 14px", borderRadius: 12, border: "1px solid rgba(255,255,255,.16)", background: "rgba(0,0,0,.25)",
    color: "#fdf6ff", fontSize: 14.5, fontFamily: "inherit", cursor: "pointer",
  },
  pickOn: { border: "2px solid #f4c430", background: "rgba(200,16,46,.35)", fontWeight: 700 },
  pctFill: { position: "absolute", left: 0, top: 0, bottom: 0, background: "rgba(46,204,113,.18)" },
  pct: { position: "relative", fontWeight: 700, color: "#f4c430", fontSize: 13 },
  seed: { position: "relative", fontSize: 11, fontWeight: 700, color: "#f4c430", minWidth: 26 },
  cta: {
    width: "100%", marginTop: 16, padding: "13px 0", borderRadius: 999, border: "none", fontWeight: 700, fontSize: 15,
    color: "#fff", background: "linear-gradient(90deg,#c8102e,#e63946)", boxShadow: "0 0 18px rgba(230,57,70,.5)",
    cursor: "pointer", fontFamily: "inherit",
  },
  roundHead: { display: "flex", justifyContent: "space-between", gap: 10, fontWeight: 700, fontSize: 14, marginBottom: 8, flexWrap: "wrap" },
  roundDates: { fontWeight: 400, fontSize: 12, color: "#cfe3d2" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 8 },
  mini: { borderRadius: 10, overflow: "hidden", border: "1px solid rgba(255,255,255,.12)" },
  miniRow: { display: "flex", gap: 8, alignItems: "center", padding: "7px 10px", fontSize: 13, background: "rgba(0,0,0,.22)" },
  won: { background: "rgba(244,196,48,.22)", fontWeight: 700 },
  lost: { opacity: 0.45, textDecoration: "line-through" },
  seedSm: { fontSize: 10.5, fontWeight: 700, color: "#f4c430", minWidth: 22 },
};
