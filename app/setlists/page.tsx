"use client";

import { useEffect, useMemo, useState } from "react";

type Played = { title: string; artist: string; name?: string; videoUrl?: string; ts?: number };
type Episode = { date: string; songs: Played[]; published?: boolean; theme?: string; episodeUrl?: string };
type ShowKey = "mss" | "hh";

const SHOWS: Record<ShowKey, { label: string; api: string }> = {
  mss: { label: "The Midnight Something Special", api: "/api/state" },
  hh: { label: "Hooks + Harmony", api: "/api/hooks-harmony/state" },
};

function prettyDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  if (!y || !m || !day) return d;
  return new Date(y, m - 1, day).toLocaleDateString("en-US", {
    weekday: "short", month: "long", day: "numeric", year: "numeric",
  });
}

function SongTitle({ s }: { s: Played }) {
  if (!s.videoUrl) return <b>{s.title}</b>;
  return (
    <a href={s.videoUrl} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ink)", fontWeight: 700 }}>
      {s.title} ▶
    </a>
  );
}

export default function SetlistsPage() {
  const [show, setShow] = useState<ShowKey>("mss");
  const [episodes, setEpisodes] = useState<Episode[] | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("show");
    if (q === "hh" || q === "hooks-harmony") setShow("hh");
  }, []);

  useEffect(() => {
    setEpisodes(null);
    fetch(SHOWS[show].api, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => setEpisodes(Array.isArray(data.episodes) ? data.episodes.filter((e: Episode) => e.published) : []))
      .catch(() => setEpisodes([]));
  }, [show]);

  const latest = episodes && episodes.length > 0 ? episodes[0] : null;

  const topSongs = useMemo(() => {
    if (!episodes) return [];
    const counts: Record<string, { title: string; artist: string; n: number }> = {};
    episodes.forEach((ep) =>
      ep.songs.forEach((s) => {
        const k = `${s.title.toLowerCase().trim()}|${s.artist.toLowerCase().trim()}`;
        if (!counts[k]) counts[k] = { title: s.title, artist: s.artist, n: 0 };
        counts[k].n += 1;
      })
    );
    return Object.values(counts).filter((c) => c.n > 1).sort((a, b) => b.n - a.n).slice(0, 10);
  }, [episodes]);

  const totalSongs = episodes ? episodes.reduce((n, ep) => n + ep.songs.length, 0) : 0;
  const term = search.trim().toLowerCase();
  const matches = (s: Played) =>
    !term || `${s.title} ${s.artist} ${s.name || ""}`.toLowerCase().includes(term);
  const filtered = (episodes || [])
    .map((ep) => ({ ...ep, songs: ep.songs.filter(matches) }))
    .filter((ep) => ep.songs.length > 0);

  return (
    <div style={st.page}>
      <div style={st.wrap}>
        <a href="/" style={st.back}>‹ jackieespada.com</a>
        <h1 style={st.h1}>Setlist Archive</h1>
        <p style={st.sub}>Every song we've played on the shows, newest first. Tap a song to watch it again!</p>

        <div style={st.tabs}>
          {(Object.keys(SHOWS) as ShowKey[]).map((k) => (
            <button key={k} onClick={() => setShow(k)} style={show === k ? st.tabOn : st.tab}>
              {SHOWS[k].label}
            </button>
          ))}
        </div>

        {episodes === null && <p style={st.dim}>Loading setlists...</p>}
        {episodes && episodes.length === 0 && (
          <p style={st.dim}>No setlists archived yet. Check back after the next show!</p>
        )}

        {latest && !term && (
          <div style={{ ...st.card, borderColor: "var(--gold)" }}>
            <div style={st.kicker}>LATEST SETLIST</div>
            <div style={st.date}>{prettyDate(latest.date)}{latest.theme ? ` · ${latest.theme}` : ""} · {latest.songs.length} songs</div>
            <ol style={st.list}>
              {latest.songs.map((s, i) => (
                <li key={i} style={st.li}>
                  <SongTitle s={s} /> <span style={st.dim}>by {s.artist}</span>
                  {s.name && <span style={st.req}> · requested by {s.name}</span>}
                </li>
              ))}
            </ol>
            {latest.episodeUrl && <a href={latest.episodeUrl} target="_blank" rel="noopener noreferrer" style={st.watch}>Watch the full episode ▶</a>}
          </div>
        )}

        {episodes && episodes.length > 0 && (
          <>
            <div style={st.stats}>
              {episodes.length} shows · {totalSongs} songs played
            </div>
            <input
              style={st.input}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search a song, artist, or your name"
            />

            {topSongs.length > 0 && !term && (
              <div style={st.card}>
                <div style={st.kicker}>MOST PLAYED</div>
                <ol style={st.list}>
                  {topSongs.map((s, i) => (
                    <li key={i} style={st.li}>
                      <b>{s.title}</b> <span style={st.dim}>by {s.artist}</span>
                      <span style={st.req}> · {s.n} times</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div style={st.kickerOut}>ALL-TIME ARCHIVE</div>
            {filtered.length === 0 && <p style={st.dim}>No songs match that search.</p>}
            {filtered.map((ep, i) => (
              <details key={ep.date + i} style={st.card} open={!!term}>
                <summary style={st.summary}>
                  {prettyDate(ep.date)}{ep.theme ? ` · ${ep.theme}` : ""} <span style={st.dim}>({ep.songs.length} songs)</span>
                </summary>
                <ol style={st.list}>
                  {ep.songs.map((s, j) => (
                    <li key={j} style={st.li}>
                      <SongTitle s={s} /> <span style={st.dim}>by {s.artist}</span>
                      {s.name && <span style={st.req}> · requested by {s.name}</span>}
                    </li>
                  ))}
                </ol>
                {ep.episodeUrl && <a href={ep.episodeUrl} target="_blank" rel="noopener noreferrer" style={st.watch}>Watch the full episode ▶</a>}
              </details>
            ))}
          </>
        )}

        <a href="/request" style={st.cta}>Request a song for the next show ›</a>
      </div>
    </div>
  );
}

const st: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", background: "var(--stage)", padding: "32px 16px 60px" },
  wrap: { maxWidth: 640, margin: "0 auto" },
  back: { color: "var(--ink-dim)", fontSize: 13, textDecoration: "none" },
  h1: { fontSize: 30, margin: "14px 0 4px", color: "var(--gold)" },
  sub: { color: "var(--ink-dim)", fontSize: 14, marginBottom: 18 },
  tabs: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 },
  tab: { padding: "9px 14px", borderRadius: 999, border: "1px solid var(--wire)", background: "transparent", color: "var(--ink)", fontSize: 13, cursor: "pointer" },
  tabOn: { padding: "9px 14px", borderRadius: 999, border: "1px solid var(--gold)", background: "var(--gold)", color: "#1a0f08", fontSize: 13, fontWeight: 700, cursor: "pointer" },
  card: { border: "1px solid var(--wire)", borderRadius: 18, padding: "14px 16px", marginBottom: 12, background: "var(--stage2)" },
  kicker: { fontSize: 11.5, letterSpacing: ".18em", fontWeight: 700, color: "var(--gold)" },
  kickerOut: { fontSize: 11.5, letterSpacing: ".18em", fontWeight: 700, color: "var(--gold)", margin: "20px 0 10px" },
  date: { fontSize: 15, fontWeight: 700, margin: "4px 0 6px" },
  summary: { cursor: "pointer", fontSize: 14, fontWeight: 700 },
  list: { margin: "8px 0 0", paddingLeft: 22 },
  li: { fontSize: 14, marginBottom: 5, lineHeight: 1.4 },
  dim: { color: "var(--ink-dim)" },
  req: { color: "var(--live)", fontSize: 12.5 },
  watch: { display: "inline-block", marginTop: 10, color: "var(--gold)", fontWeight: 700, fontSize: 13.5, textDecoration: "none" },
  stats: { color: "var(--ink-dim)", fontSize: 13, margin: "6px 0 10px" },
  input: { width: "100%", padding: "11px 14px", borderRadius: 12, border: "1px solid var(--wire)", background: "#150d09", color: "var(--ink)", fontSize: 14, marginBottom: 14 },
  cta: { display: "block", textAlign: "center", marginTop: 24, padding: "13px 18px", borderRadius: 999, background: "var(--gold)", color: "#1a0f08", fontWeight: 700, textDecoration: "none" },
};
