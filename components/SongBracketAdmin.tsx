"use client";

import { useEffect, useState } from "react";
import { entriesFor, type Bonus } from "@/lib/bracket-entries";
import type { BracketSettings, BracketState, Entrant, RoundView, SecretWord } from "@/lib/brackets";

type Snap = { settings: BracketSettings; state: BracketState; voters: number; entrants: Entrant[]; words: SecretWord[]; rounds: RoundView[]; error?: string };

const ROUNDS = ["Round 1", "Round 2", "Final Four", "Championship"];
const LABEL = { upcoming: "not open yet", open: "voting now", counting: "closed, waiting on your reveal", done: "revealed" };

function toLocalInput(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const nice = (ms: number) => new Date(ms).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function SongBracketAdmin({ slug }: { slug: string }) {
  const [d, setD] = useState<Snap | null>(null);
  const [form, setForm] = useState<BracketSettings | null>(null);
  const [songs, setSongs] = useState("");
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState<null | "reveal" | "draw" | "redraw">(null);
  const [word, setWord] = useState("");
  const [wordLabel, setWordLabel] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  function fillForm(s: BracketSettings) {
    setForm(s);
    setSongs(s.contenders.map((c) => `${c.name} | ${c.by}`).join("\n"));
  }

  async function load(first = false) {
    try {
      const res = await fetch(`/api/brackets/admin?slug=${slug}`, { cache: "no-store" });
      const s: Snap = await res.json();
      if (!res.ok) throw new Error(s.error);
      setD(s);
      if (first) fillForm(s.settings);
    } catch {
      setNote("Couldn't load the bracket. Refresh the page, or log in again.");
    }
  }
  useEffect(() => {
    load(true);
    const t = setInterval(() => load(), 30000);
    return () => clearInterval(t);
  }, []);

  async function post(payload: object, ok: string) {
    setBusy(true);
    setNote("");
    try {
      const res = await fetch("/api/brackets/admin", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, ...payload }),
      });
      const s: Snap = await res.json();
      if (s.error) setNote(s.error);
      else { setD(s); setNote(ok); return s; }
    } catch {
      setNote("That didn't go through. Try again.");
    } finally {
      setBusy(false);
      setAsk(null);
    }
    return null;
  }

  if (!d || !form) return <p style={A.dim}>{note || "Loading bracket..."}</p>;

  const song = (i: number | null) => (i == null ? "?" : d.settings.contenders[i].name);
  const cr = d.rounds.findIndex((r) => r.status === "counting");
  const cur = d.rounds.findIndex((r) => r.status === "open");
  const ties = cr >= 0 ? d.rounds[cr].matchups.map((m, i) => ({ m, i })).filter((x) => x.m.tied) : [];
  const unbroken = ties.filter((x) => x.m.winner == null).length;
  const eligible = d.entrants.filter((e) => !e.disqualified);
  const newsletter = d.entrants.filter((e) => e.newsletter);
  const finished = Date.now() >= d.settings.closes[3];
  const started = Date.now() >= d.settings.opensAt;

  function downloadList() {
    // A leading = + - or @ would run as a formula in a spreadsheet, so quote it out.
    const cell = (v: string) => `"${v.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const csv = ["email,first_name", ...newsletter.map((e) => `${cell(e.email)},${cell(e.name.split(" ")[0])}`)].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `${slug}-email-list.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function save() {
    const contenders = songs.split("\n").filter((l) => l.trim()).map((l) => {
      const [name, ...by] = l.split("|");
      return { name: name.trim(), by: by.join("|").trim() };
    });
    if (contenders.length !== 16) { setNote(`You need exactly 16 songs (you have ${contenders.length}).`); return; }
    post({ action: "save", settings: { ...form, contenders } }, "Bracket saved.").then((s) => s && fillForm(s.settings));
  }

  const dateField = (label: string, value: number, set: (n: number) => void) => (
    <label key={label} style={A.field}>{label}
      <input type="datetime-local" style={A.input} value={Number.isFinite(value) ? toLocalInput(value) : ""} onChange={(e) => set(new Date(e.target.value).getTime())} />
    </label>
  );

  return (
    <div>
      {note && <div role="status" style={A.note}>{note}</div>}
      <p style={A.dim}>{d.voters} devices have voted · {d.entrants.length} in the giveaway · public page at <a href={`/bracket/${slug}`} style={{ color: "#e8a13c" }}>/bracket/{slug}</a></p>

      <div style={A.hero}>
        {cr >= 0 ? (
          <>
            <b style={{ fontSize: 18 }}>{ROUNDS[cr]} is closed and hidden from fans</b>
            {ties.map(({ m, i }) => (
              <div key={i} style={{ margin: "12px 0" }}>
                <div>It's a tie, {m.votesA} to {m.votesB}. Who moves on?</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                  {[m.a, m.b].map((c) => (
                    <button key={c} disabled={busy} style={m.winner === c ? A.go : A.quiet}
                      onClick={() => post({ action: "tiebreak", round: cr, match: i, pick: c }, `${song(c)} gets the tiebreaker.`)}>{song(c)}</button>
                  ))}
                </div>
              </div>
            ))}
            {ask === "reveal" ? (
              <div style={{ marginTop: 12 }}>
                <p style={{ margin: "0 0 8px" }}>Show everybody the winners{cr < 3 ? ` and open ${ROUNDS[cr + 1]}` : ""}? You can't take it back.</p>
                <button style={A.go} disabled={busy} onClick={() => post({ action: "reveal", round: cr }, cr < 3 ? `${ROUNDS[cr]} revealed. ${ROUNDS[cr + 1]} is open!` : "The champion is out!")}>Yes, reveal it</button>{" "}
                <button style={A.quiet} onClick={() => setAsk(null)}>Not yet</button>
              </div>
            ) : (
              <button style={{ ...A.go, ...A.big, ...(unbroken ? { opacity: 0.45 } : {}) }} disabled={!!unbroken || busy} onClick={() => setAsk("reveal")}>
                {unbroken ? "Break the tie to reveal" : `Reveal ${ROUNDS[cr]} winners`}
              </button>
            )}
            <p style={A.dim}>If you forget, it reveals itself {nice(d.settings.backups[cr])}. Any tie you haven't broken by then goes to the first song listed.</p>
          </>
        ) : cur >= 0 ? (
          <><b style={{ fontSize: 18 }}>{ROUNDS[cur]} is open</b><p style={A.dim}>Voting closes {nice(d.settings.closes[cur])}. Your reveal button shows up here right after.</p></>
        ) : d.rounds[3].status === "done" ? (
          <b style={{ fontSize: 18 }}>Champion: {song(d.rounds[3].matchups[0].winner)}</b>
        ) : (
          <><b style={{ fontSize: 18 }}>Voting opens {nice(d.settings.opensAt)}</b><p style={A.dim}>It opens by itself. Nothing to tap.</p></>
        )}
      </div>

      <h3 style={A.h3}>Votes</h3>
      {d.rounds.map((r, ri) => r.status === "upcoming" ? null : (
        <div key={ri} style={{ marginBottom: 16 }}>
          <b>{r.name}</b> <span style={A.dim}>({LABEL[r.status]})</span>
          {r.matchups.map((m, mi) => (
            <div key={mi} style={A.row}>
              <span style={{ flex: 1, fontWeight: m.winner === m.a || m.votesA > m.votesB ? 700 : 400 }}>{song(m.a)} ({m.votesA})</span>
              <span style={A.dim}>vs</span>
              <span style={{ flex: 1, textAlign: "right", fontWeight: m.winner === m.b || m.votesB > m.votesA ? 700 : 400 }}>({m.votesB}) {song(m.b)}</span>
            </div>
          ))}
        </div>
      ))}
      {!started && <p style={A.dim}>Every count shows up here once voting opens. Fans never see the championship votes early, but you do.</p>}

      <h3 style={A.h3}>Secret words</h3>
      <p style={A.dim}>Add the word right before you say it on air. Turn it off when you want it to stop working. Each person can use 4 total, and they work until the championship closes.</p>
      <label style={A.field}>Secret word<input id="sb-new-word" style={A.input} value={word} onChange={(e) => setWord(e.target.value)} /></label>
      <label style={A.field}>Which show (just for you)<input style={A.input} value={wordLabel} onChange={(e) => setWordLabel(e.target.value)} /></label>
      <button style={A.go} disabled={busy || !word.trim()} onClick={() => post({ action: "addWord", word, label: wordLabel }, `"${word.trim()}" is live. Go say it!`).then((s) => { if (s) { setWord(""); setWordLabel(""); } })}>Add word</button>
      {[...d.words].reverse().map((w) => (
        <div key={w.id} style={{ ...A.row, opacity: w.active ? 1 : 0.6 }}>
          <span style={{ flex: 1, minWidth: 140 }}><b>{w.word}</b>{w.label && ` ${w.label}`}<br /><span style={A.dim}>{d.entrants.filter((e) => e.words?.includes(w.id)).length} used it{w.active ? "" : ", turned off"}</span></span>
          <button style={A.quiet} disabled={busy} onClick={() => post({ action: "toggleWord", id: w.id }, "Updated.")}>{w.active ? "Turn off" : "Turn on"}</button>
        </div>
      ))}

      <h3 style={A.h3}>Gift card drawing</h3>
      <a href={`/site-admin/wheel/${slug}`} target="_blank" rel="noreferrer" style={{ ...A.go, ...A.big, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", textDecoration: "none" }}>Open the prize wheel</a>
      <p style={A.dim}>{finished ? "Ready to spin. Only a first name and last initial show up, so it's safe on stream." : `You can practice any time. The real spin turns on when the championship closes, ${nice(d.settings.closes[3])}.`}</p>
      {d.state.winner ? (
        <div style={A.hero}>
          <b style={{ fontSize: 22 }}>{d.state.winner.display}</b>
          <div style={{ marginTop: 8 }}>
            {showEmail ? <span>{d.state.winner.name}, {d.state.winner.email}</span> : <button style={A.quiet} onClick={() => setShowEmail(true)}>Show email (not on stream!)</button>}
          </div>
          <div style={{ marginTop: 8 }}>
            {ask === "redraw" ? (
              <>
                <p style={{ margin: "0 0 8px" }}>Draw somebody new? {d.state.winner.display} won't be able to win this one.</p>
                <button style={A.go} disabled={busy} onClick={() => { setShowEmail(false); post({ action: "draw", redraw: true }, "New winner drawn."); }}>Yes, draw again</button>{" "}
                <button style={A.quiet} onClick={() => setAsk(null)}>Never mind</button>
              </>
            ) : <button style={A.quiet} onClick={() => setAsk("redraw")}>They didn't claim it, draw again</button>}
          </div>
        </div>
      ) : (
        <>
          <p style={A.dim}>{eligible.length} {eligible.length === 1 ? "person" : "people"}, {eligible.reduce((n, e) => n + entriesFor(e), 0)} entries so far.</p>
          {finished && (ask === "draw" ? (
            <div>
              <p style={{ margin: "0 0 8px" }}>Pick the winner right now, without the wheel?</p>
              <button style={A.go} disabled={busy} onClick={() => post({ action: "draw" }, "We have a winner!")}>Yes, pick</button>{" "}
              <button style={A.quiet} onClick={() => setAsk(null)}>Never mind</button>
            </div>
          ) : <button style={A.quiet} onClick={() => setAsk("draw")}>Or draw quietly, no wheel</button>)}
        </>
      )}

      <details style={{ marginTop: 14 }}>
        <summary style={{ cursor: "pointer", padding: "8px 0" }}>Everybody in the giveaway ({d.entrants.length}). Shows emails, so not on stream.</summary>
        <p style={A.dim}>Substack and Telegram bonuses are on the honor system, so check them before you spin.</p>
        {d.entrants.map((e) => (
          <div key={e.emailKey} style={{ ...A.row, opacity: e.disqualified ? 0.55 : 1 }}>
            <span style={{ flex: 1, minWidth: 180, overflowWrap: "anywhere" }}><b>{e.name}</b> {e.email}<br /><span style={A.dim}>{entriesFor(e)} {entriesFor(e) === 1 ? "entry" : "entries"}{e.words?.length ? ` · ${e.words.length} secret ${e.words.length === 1 ? "word" : "words"}` : ""}{e.newsletter ? " · wants your emails" : ""}</span></span>
            <button style={A.quiet} disabled={busy} onClick={() => post({ action: "eligible", emailKey: e.emailKey, eligible: !!e.disqualified }, "Updated.")}>{e.disqualified ? "Let back in" : "Take out"}</button>
            {(["substack", "telegram"] as Bonus[]).filter((b) => e.bonus?.includes(b) || e.denied?.includes(b)).map((b) => {
              const on = !!e.bonus?.includes(b);
              return (
                <div key={b} style={{ flexBasis: "100%", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ flex: 1, minWidth: 160 }}>{b === "substack" ? "Substack +1" : `Telegram +1 (${e.telegramName || "no name"})`}{on ? "" : ", taken back"}</span>
                  <button style={A.quiet} disabled={busy} onClick={() => post({ action: "bonus", emailKey: e.emailKey, bonus: b, on: !on }, "Updated.")}>{on ? "Take it back" : "Give it back"}</button>
                </div>
              );
            })}
          </div>
        ))}
      </details>

      <h3 style={A.h3}>Email list signups</h3>
      <p style={A.dim}>{newsletter.length} {newsletter.length === 1 ? "person" : "people"} checked the box to join your list. Download them, then import the file into Kit.</p>
      <button style={{ ...A.quiet, ...(newsletter.length ? {} : { opacity: 0.45 }) }} disabled={!newsletter.length} onClick={downloadList}>Download for Kit</button>

      <details style={{ marginTop: 28 }}>
        <summary style={{ cursor: "pointer", padding: "8px 0", color: "#e8a13c", fontWeight: 700 }}>Settings</summary>
        <label style={A.field}>Title<input style={A.input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        {started && <p style={{ color: "#e88a8a", fontSize: 13 }}>Voting has started. Fix typos only. Moving songs around now would move their votes too.</p>}
        <label style={A.field}>Songs, one per line, like: Song | Artist. Lines 1 and 2 face each other, then 3 and 4, and so on.
          <textarea style={{ ...A.input, minHeight: 330 }} value={songs} onChange={(e) => setSongs(e.target.value)} /></label>
        {form.groups.map((g, i) => (
          <label key={i} style={A.field}>Group {i + 1} (songs {i * 4 + 1} to {i * 4 + 4})
            <input style={A.input} value={g} onChange={(e) => setForm({ ...form, groups: form.groups.map((x, j) => (j === i ? e.target.value : x)) })} /></label>
        ))}
        <label style={A.field}>Prize<input style={A.input} value={form.prize} onChange={(e) => setForm({ ...form, prize: e.target.value })} /></label>
        <label style={A.field}>When and where you draw<input style={A.input} value={form.drawText} onChange={(e) => setForm({ ...form, drawText: e.target.value })} /></label>
        <p style={A.dim}>All times below are in your own time zone.</p>
        {dateField("Voting opens", form.opensAt, (n) => setForm({ ...form, opensAt: n }))}
        {ROUNDS.map((r, i) => (
          <div key={r}>
            {dateField(`${r} closes`, form.closes[i], (n) => setForm({ ...form, closes: form.closes.map((x, j) => (j === i ? n : x)) }))}
            {dateField(`${r} reveals itself if you forget`, form.backups[i], (n) => setForm({ ...form, backups: form.backups.map((x, j) => (j === i ? n : x)) }))}
          </div>
        ))}
        <button style={{ ...A.go, marginTop: 12 }} disabled={busy} onClick={save}>Save bracket</button>
      </details>
    </div>
  );
}

const A: Record<string, React.CSSProperties> = {
  dim: { color: "#c2a488", fontSize: 13.5, margin: "8px 0" },
  note: { position: "sticky", top: 8, zIndex: 2, background: "#e8a13c", color: "#1a0f08", borderRadius: 10, padding: "10px 14px", marginBottom: 14, fontWeight: 700 },
  hero: { background: "#2c1c14", border: "1px solid #7a4d2c", borderRadius: 14, padding: 18, margin: "14px 0" },
  h3: { color: "#e8a13c", fontSize: 17, margin: "28px 0 8px" },
  row: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", background: "#241610", border: "1px solid #4a3220", borderRadius: 10, padding: "10px 12px", marginTop: 6, fontSize: 14 },
  field: { display: "block", margin: "12px 0", fontSize: 13.5, color: "#c2a488" },
  input: { display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, padding: "10px 11px", borderRadius: 8, border: "1px solid #5a3a24", background: "#150d09", color: "#fbeedd", fontSize: 16, fontFamily: "inherit" },
  go: { minHeight: 44, padding: "10px 20px", borderRadius: 999, border: "none", background: "#e8a13c", color: "#1a0f08", fontWeight: 700, fontSize: 15, cursor: "pointer" },
  quiet: { minHeight: 44, padding: "9px 16px", borderRadius: 999, border: "1px solid #7a4d2c", background: "transparent", color: "#fbeedd", fontSize: 14, cursor: "pointer" },
  big: { width: "100%", minHeight: 58, fontSize: 18, marginTop: 12 },
};
