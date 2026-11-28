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
  const [gEmail, setGEmail] = useState("");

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
    try { setGEmail(localStorage.getItem("giveaway-email") || ""); } catch {}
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
        body: JSON.stringify({ voterId: id, round: data.current, picks, email: gEmail }),
      });
      const d = await res.json();
      if (d.ok) {
        setSaved(true);
        if (gEmail.trim()) { try { localStorage.setItem("giveaway-email", gEmail.trim()); } catch {} }
        const extra =
          d.giveaway === "added" ? " +1 giveaway entry added! 🎁"
          : d.giveaway === "already" ? " (Your giveaway entry for this round is already counted.)"
          : d.giveaway === "not-entered" ? " Enter the giveaway first to earn a bonus entry for voting."
          : "";
        setMsg("🎄 Votes are in! You can change them until this round closes." + extra);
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
            <div style={S.giveBox}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>🎁 Playing the 12 Days giveaway?</div>
              <div style={S.small}>Add the email you entered with and get +1 giveaway entry for each round you vote in.</div>
              <input
                type="email"
                value={gEmail}
                onChange={(e) => setGEmail(e.target.value)}
                placeholder="Giveaway email (optional)"
                style={S.input}
              />
              <a href="/giveaway" style={{ ...S.small, color: "#f4c430", display: "inline-block" }}>Not entered yet? Enter free →</a>
            </div>
            <button style={S.cta} onClick={submit} disabled={busy || Object.keys(picks).length === 0}>
              {busy ? "Sending to Santa..." : saved ? "Update my votes" : allPicked ? "Submit my votes 🎄" : "Submit my votes"}
            </button>
            {msg && <div style={{ ...S.small, color: msg.startsWith("🎄") ? "#2ecc71" : "#ff8a8a" }}>{msg}</div>}
          </section>
        )}

      </div>

      <section style={S.treeCard}>
        <div style={{ ...S.title, textAlign: "center" }}>🎄 The Bracket</div>
        <p style={{ ...S.small, textAlign: "center", marginTop: 0 }}>
          Ties go to the higher seed. One ballot per device, so play fair, elves. 😉 Swipe sideways on your phone to see it all.
        </p>
        <div style={{ overflowX: "auto", paddingBottom: 8 }}>
          <BracketTree data={data} />
        </div>
      </section>
    </div>
  );
}

const COL_H = 560;
const BOX_W = 168;
const GOLD = "rgba(244,196,48,.7)";

function Box({ data, m, round, hide }: { data: Data; m: Matchup; round: Round; hide: boolean }) {
  const live = round.status === "open";
  return (
    <div style={{ ...S.tBox, ...(live ? S.tLive : {}) }}>
      {[m.a, m.b].map((mv, i) => {
        const won = !hide && m.winner != null && m.winner === mv;
        const lost = !hide && m.winner != null && m.winner !== mv;
        const name = mv == null ? "TBD" : data.movies[mv];
        return (
          <div key={i} title={name} style={{ ...S.tRow, ...(i === 0 ? { borderBottom: "1px solid rgba(255,255,255,.1)" } : {}), ...(won ? S.won : {}), ...(lost ? S.lost : {}) }}>
            <span style={S.seedSm}>{mv == null ? "" : mv + 1}</span>
            <span style={S.tName}>{name}</span>
            {won && <span>⭐</span>}
          </div>
        );
      })}
    </div>
  );
}

function Column({ data, r, from, to, side }: { data: Data; r: number; from: number; to: number; side: "left" | "right" }) {
  const round = data.rounds[r];
  const ms = round.matchups.slice(from, to + 1).map((m, i) => ({ m, idx: from + i }));
  const groups: { m: Matchup; idx: number }[][] = [];
  if (ms.length === 1) groups.push(ms);
  else for (let i = 0; i < ms.length; i += 2) groups.push(ms.slice(i, i + 2));
  const outer = side === "left" ? "right" : "left";
  return (
    <div style={{ display: "flex", flexDirection: "column", height: COL_H, width: BOX_W, margin: "0 14px" }}>
      {groups.map((g, gi) => (
        <div key={gi} style={{ flex: 1, position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-around" }}>
          {g.map(({ m, idx }) => <Box key={idx} data={data} m={m} round={round} hide={false} />)}
          {g.length === 2 && (
            <div style={{
              position: "absolute", top: "25%", bottom: "25%", [outer]: -14, width: 14,
              borderTop: `2px solid ${GOLD}`, borderBottom: `2px solid ${GOLD}`,
              [side === "left" ? "borderRight" : "borderLeft"]: `2px solid ${GOLD}`,
            } as React.CSSProperties} />
          )}
          <div style={{
            position: "absolute", top: "50%", [outer]: g.length === 2 ? -28 : -14, width: 14,
            borderTop: `2px solid ${GOLD}`,
          } as React.CSSProperties} />
        </div>
      ))}
    </div>
  );
}

function BracketTree({ data }: { data: Data }) {
  const final = data.rounds[3];
  const hideFinal = !data.revealed;
  const heads = [0, 1, 2].map((r) => data.rounds[r]);
  const head = (r: Round) => (
    <div style={{ width: BOX_W, margin: "0 14px", textAlign: "center" }}>
      <div style={{ fontWeight: 700, fontSize: 12.5 }}>{r.name}</div>
      <div style={{ fontSize: 10.5, color: "#cfe3d2" }}>
        {r.status === "open" ? "🟢 Voting now" : `${dateET(r.opensAt + 60000)} - ${dateET(r.endsAt)}`}
      </div>
    </div>
  );
  return (
    <div style={{ minWidth: 7 * (BOX_W + 28) + 40, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
        {heads.map((r, i) => <div key={i}>{head(r)}</div>)}
        <div style={{ width: BOX_W + 40, textAlign: "center" }}>
          <div style={{ fontWeight: 700, fontSize: 12.5, color: "#f4c430" }}>{final.name}</div>
          <div style={{ fontSize: 10.5, color: "#cfe3d2" }}>{final.status === "open" ? "🟢 Voting now" : `${dateET(final.opensAt + 60000)} - ${dateET(final.endsAt)}`}</div>
        </div>
        {[...heads].reverse().map((r, i) => <div key={i}>{head(r)}</div>)}
      </div>
      <div style={{ display: "flex", justifyContent: "center", alignItems: "stretch" }}>
        <Column data={data} r={0} from={0} to={3} side="left" />
        <Column data={data} r={1} from={0} to={1} side="left" />
        <Column data={data} r={2} from={0} to={0} side="left" />
        <div style={{ width: BOX_W + 40, height: COL_H, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 14 }}>
          <div style={{ fontSize: 34 }}>🏆</div>
          <div style={{ width: BOX_W + 20 }}>
            <Box data={data} m={final.matchups[0]} round={final} hide={hideFinal} />
          </div>
          <div style={S.champSlot}>
            {data.revealed && data.champion != null ? (
              <>
                <div style={{ fontSize: 10.5, letterSpacing: ".15em", color: "#f4c430" }}>CHAMPION</div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>{data.movies[data.champion]}</div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 10.5, letterSpacing: ".15em", color: "#f4c430" }}>CHAMPION</div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🎁 Revealed Christmas Day</div>
              </>
            )}
          </div>
        </div>
        <Column data={data} r={2} from={1} to={1} side="right" />
        <Column data={data} r={1} from={2} to={3} side="right" />
        <Column data={data} r={0} from={4} to={7} side="right" />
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
  giveBox: { marginTop: 16, padding: 12, borderRadius: 12, background: "rgba(244,196,48,.1)", border: "1px dashed rgba(244,196,48,.5)" },
  input: {
    width: "100%", boxSizing: "border-box", marginTop: 8, padding: "10px 12px", borderRadius: 10,
    border: "1px solid rgba(255,255,255,.18)", background: "rgba(0,0,0,.3)", color: "#fdf6ff", fontSize: 14, fontFamily: "inherit",
  },
  cta: {
    width: "100%", marginTop: 16, padding: "13px 0", borderRadius: 999, border: "none", fontWeight: 700, fontSize: 15,
    color: "#fff", background: "linear-gradient(90deg,#c8102e,#e63946)", boxShadow: "0 0 18px rgba(230,57,70,.5)",
    cursor: "pointer", fontFamily: "inherit",
  },
  treeCard: {
    position: "relative", zIndex: 1, maxWidth: 1500, margin: "22px auto 0", padding: "18px 12px",
    background: "rgba(8,28,18,.62)", borderTop: "1px solid rgba(244,196,48,.35)", borderBottom: "1px solid rgba(244,196,48,.35)",
    backdropFilter: "blur(3px)",
  },
  tBox: { width: "100%", borderRadius: 8, overflow: "hidden", border: "1px solid rgba(255,255,255,.18)", background: "rgba(0,0,0,.35)" },
  tLive: { border: "1.5px solid #2ecc71", boxShadow: "0 0 10px rgba(46,204,113,.35)" },
  tRow: { display: "flex", alignItems: "center", gap: 6, minHeight: 26, padding: "4px 8px", fontSize: 11.5, lineHeight: 1.25 },
  tName: { flex: 1, whiteSpace: "normal", overflowWrap: "anywhere" },
  champSlot: {
    width: BOX_W + 20, textAlign: "center", padding: "10px 8px", borderRadius: 12,
    background: "linear-gradient(135deg, rgba(244,196,48,.25), rgba(230,57,70,.25))", border: "2px solid #f4c430",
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
