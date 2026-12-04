"use client";

import { useState } from "react";

type Played = { title: string; artist: string; name?: string; message?: string; videoUrl?: string; ts: number };
type Ep = { date: string; songs: Played[]; published?: boolean; theme?: string; episodeUrl?: string };

const SHOW_NAMES: Record<string, string> = {
  "midnight-something-special": "The Midnight Something Special",
  "hooks-harmony": "Hooks + Harmony",
};

function prettyDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  if (!y || !m || !day) return d;
  return new Date(y, m - 1, day).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

function esc(t: string) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export default function EpisodeEditor({
  ep,
  index,
  show,
  apiPrefix,
  onSaved,
  onPdf,
}: {
  ep: Ep;
  index: number;
  show: string;
  apiPrefix: string;
  onSaved: () => void;
  onPdf: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [songs, setSongs] = useState<Played[]>(ep.songs);
  const [theme, setTheme] = useState(ep.theme || "");
  const isHH = show === "hooks-harmony";
  const [epUrl, setEpUrl] = useState(ep.episodeUrl || "");
  const [date, setDate] = useState(ep.date);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(payload: { delete?: boolean; songs?: Played[]; published?: boolean; theme?: string; episodeUrl?: string; newDate?: string }) {
    setBusy(true);
    const res = await fetch(`${apiPrefix}/episode-edit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ index, date: ep.date, ...payload }),
    });
    const data = await res.json();
    setBusy(false);
    if (data.error) { setNote(data.error); return false; }
    setNote("Saved!");
    onSaved();
    return true;
  }

  function update(i: number, field: keyof Played, value: string) {
    setSongs((prev) => prev.map((s, j) => (j === i ? { ...s, [field]: value } : s)));
  }

  async function copyPost() {
    const showName = SHOW_NAMES[show] || "the show";
    const title = `Last Week on ${showName} (${prettyDate(ep.date)})`;
    const themeLine = isHH && ep.theme ? `This week's theme: ${ep.theme}` : "";
    const intro = "Here's everything we played. Tap any song to watch it again.";
    const outro = "Want your song on the next one? Send it in at jackieespada.com/request";
    const watch = ep.episodeUrl ? "Watch the full episode" : "";
    const missing = ep.songs.filter((s) => !s.videoUrl).length;

    const html =
      `<h2>${esc(title)}</h2>${themeLine ? `<p><strong>${esc(themeLine)}</strong></p>` : ""}<p>${esc(intro)}</p><ol>` +
      ep.songs
        .map((s) => {
          const song = s.videoUrl ? `<a href="${esc(s.videoUrl)}">${esc(s.title)}</a>` : esc(s.title);
          return `<li>${song} by ${esc(s.artist)}${s.name ? ` (requested by ${esc(s.name)})` : ""}</li>`;
        })
        .join("") +
      `</ol>${watch ? `<p><a href="${esc(ep.episodeUrl!)}">${watch} ▶</a></p>` : ""}<p>${esc(outro)}</p>`;
    const text =
      `${title}\n\n${themeLine ? themeLine + "\n\n" : ""}${intro}\n\n` +
      ep.songs
        .map((s, i) => `${i + 1}. ${s.title} by ${s.artist}${s.name ? ` (requested by ${s.name})` : ""}${s.videoUrl ? `\n   ${s.videoUrl}` : ""}`)
        .join("\n") +
      `${watch ? `\n\n${watch}: ${ep.episodeUrl}` : ""}\n\n${outro}`;

    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
    } catch {
      await navigator.clipboard.writeText(text);
    }
    setNote(
      missing
        ? `Copied! Heads up: ${missing} song${missing > 1 ? "s" : ""} still need a video link. Tap Edit to add them.`
        : "Copied! Paste it into a new Substack post."
    );
  }

  const small: React.CSSProperties = {
    background: "transparent", border: "1px solid var(--gold)", color: "var(--gold)",
    borderRadius: 8, padding: "4px 9px", fontSize: 11.5, cursor: "pointer",
  };
  const input: React.CSSProperties = {
    width: "100%", padding: "6px 8px", borderRadius: 6, border: "1px solid var(--wire)",
    background: "#150d09", color: "var(--ink)", fontSize: 12.5,
  };

  return (
    <details style={{ marginBottom: 12 }}>
      <summary style={{ cursor: "pointer", fontSize: 13, color: "var(--gold)" }}>
        {ep.date}{isHH && ep.theme ? ` · ${ep.theme}` : ""} ({ep.songs.length} songs){ep.published ? " · on site" : ""}
      </summary>

      {!editing && !ep.episodeUrl && (
        <div style={{ fontSize: 12, color: "#e88a8a", marginTop: 6 }}>No full episode link yet.</div>
      )}
      {!editing && isHH && !ep.theme && (
        <div style={{ fontSize: 12, color: "#e88a8a", marginTop: 6 }}>No theme yet. Tap Edit to add it.</div>
      )}
      {!editing && (
        <ol style={{ margin: "8px 0", paddingLeft: 20, fontSize: 13, color: "var(--ink-dim)" }}>
          {ep.songs.map((s, j) => (
            <li key={j}>
              {s.title} - {s.artist}
              {s.name ? ` (req. ${s.name})` : ""}
              {!s.videoUrl && <span style={{ color: "#e88a8a" }}> · no link</span>}
            </li>
          ))}
        </ol>
      )}

      {editing && (
        <div style={{ margin: "10px 0" }}>
          <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
            <input type="date" style={{ ...input, width: 160 }} value={date} onChange={(e) => setDate(e.target.value)} />
            <input style={input} value={epUrl} onChange={(e) => setEpUrl(e.target.value)} placeholder="Full episode link (YouTube or Rumble)" />
          </div>
          {isHH && (
            <input style={{ ...input, marginBottom: 10 }} value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Theme of the week (e.g. 80s Slow Jams)" />
          )}
          {songs.map((s, i) => (
            <div key={i} style={{ border: "1px solid var(--wire)", borderRadius: 10, padding: 8, marginBottom: 8 }}>
              <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                <input style={input} value={s.title} onChange={(e) => update(i, "title", e.target.value)} placeholder="Song" />
                <input style={input} value={s.artist} onChange={(e) => update(i, "artist", e.target.value)} placeholder="Artist" />
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <input style={input} value={s.name || ""} onChange={(e) => update(i, "name", e.target.value)} placeholder="Requested by" />
                <input style={input} value={s.videoUrl || ""} onChange={(e) => update(i, "videoUrl", e.target.value)} placeholder="Video link" />
                <button style={{ ...small, borderColor: "#7a3a3a", color: "#e88a8a" }} onClick={() => setSongs((p) => p.filter((_, j) => j !== i))}>✕</button>
              </div>
            </div>
          ))}
          <button style={small} onClick={() => setSongs((p) => [...p, { title: "", artist: "", ts: Date.now() }])}>+ Add song</button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
        {editing ? (
          <>
            <button style={{ ...small, background: "var(--gold)", color: "#1a0f08" }} disabled={busy}
              onClick={async () => { if (await save({ songs, episodeUrl: epUrl, ...(isHH ? { theme } : {}), ...(date !== ep.date ? { newDate: date } : {}) })) setEditing(false); }}>
              {busy ? "Saving..." : "Save"}
            </button>
            <button style={small} onClick={() => { setSongs(ep.songs); setEditing(false); }}>Cancel</button>
            <button
              style={{ ...small, borderColor: "#7a3a3a", color: "#e88a8a", marginLeft: "auto" }}
              disabled={busy}
              onClick={async () => {
                if (!confirm(`Are you sure you want to delete the ${ep.date} setlist (${ep.songs.length} songs)? This can't be undone.`)) return;
                if (await save({ delete: true })) setEditing(false);
              }}
            >
              Delete setlist
            </button>
          </>
        ) : (
          <>
            <button style={small} onClick={() => { setSongs(ep.songs); setTheme(ep.theme || ""); setEpUrl(ep.episodeUrl || ""); setDate(ep.date); setEditing(true); setNote(""); }}>Edit</button>
            <button style={small} onClick={copyPost}>Copy Substack post</button>
            <button style={small} onClick={onPdf}>⬇ PDF</button>
            <label style={{ fontSize: 12, color: "var(--ink-dim)", display: "flex", gap: 5, alignItems: "center" }}>
              <input type="checkbox" checked={!!ep.published} disabled={busy}
                onChange={(e) => save({ published: e.target.checked })} />
              Show on site
            </label>
          </>
        )}
      </div>
      {note && <div style={{ fontSize: 12, color: "var(--gold)", marginTop: 6 }}>{note}</div>}
    </details>
  );
}
