"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_WORDS } from "@/lib/bracket-entries";
import FallingHearts from "@/components/FallingHearts";

// Fan-vote bracket page. The look is a candy pink Valentine's jukebox: each
// matchup is a cream title strip with one song on each half.

type Matchup = { a: number | null; b: number | null; votesA: number | null; votesB: number | null; winner: number | null };
type Round = { name: string; status: "upcoming" | "open" | "counting" | "done"; opensAt: number | null; closesAt: number; matchups: Matchup[] };
type Data = {
  title: string; groups: string[]; contenders: { name: string; by: string }[];
  opensAt: number; closesAt: number; prize: string; drawText: string;
  rounds: Round[]; current: number; counting: number;
  champion: number | null; giftCardWinner: string | null;
  voters: number; myPicks: Record<number, number> | null;
};

const CANDY = ["#ffe98a", "#b9f0d4", "#c9d9ff", "#ffd0a8"];

const read = (k: string) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };

let fallbackId = "";
function voterId(): string {
  const saved = read("bracket-voter") || fallbackId;
  if (/^[a-z0-9]{12,40}$/.test(saved)) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  fallbackId = Array.from(bytes).map((b) => b.toString(36).padStart(2, "0")).join("");
  write("bracket-voter", fallbackId);
  return fallbackId;
}

function countdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s % 60}s`;
}

const day = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
function when(ms: number) {
  const date = new Date(ms).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" });
  const time = new Date(ms).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })
    .replace(":00", "").replace("12 PM", "noon");
  return `${date} at ${time} ET`;
}

export default function SongBracket({ slug }: { slug: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [honey, setHoney] = useState("");
  const [substack, setSubstack] = useState(false);
  const [telegram, setTelegram] = useState(false);
  const [telegramName, setTelegramName] = useState("");
  const [word, setWord] = useState("");
  const [wordMsg, setWordMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [links, setLinks] = useState<{ label: string; url: string }[]>([]);
  const seenRound = useRef<number | null>(null);

  async function load() {
    const res = await fetch(`/api/brackets/${slug}?voter=${voterId()}`, { cache: "no-store" });
    if (!res.ok) throw new Error("load failed");
    const d: Data = await res.json();
    setData(d);
    setFailed(false);
    // Only replace picks when the round changes, so a refresh never wipes a
    // choice someone just tapped but hasn't submitted.
    if (seenRound.current !== d.current) {
      seenRound.current = d.current;
      setPicks(d.myPicks || {});
      setSaved(!!d.myPicks);
      setMsg(null);
    }
  }

  useEffect(() => {
    const go = () => load().catch(() => setFailed(true));
    setNow(Date.now());
    setName(read("bracket-name"));
    setEmail(read("giveaway-email"));
    // Same links as the homepage, so they only ever need changing in one place.
    fetch("/api/site/state", { cache: "no-store" }).then((r) => r.json()).then((s) => setLinks(s.links || [])).catch(() => {});
    go();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(go, 30000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, []);

  async function send(url: string, body: object, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!d.ok) setMsg({ ok: false, text: d.error || "That didn't go through. Try again in a moment." });
      else {
        if (d.giveaway) { write("bracket-name", name.trim()); write("giveaway-email", email.trim()); }
        const extra =
          d.giveaway === "added" ? "You're in the gift card drawing for this round too."
          : d.giveaway === "bonus" ? "Your bonus entry is in too."
          : d.giveaway === "already" ? "Your gift card entry for this round was already counted."
          : d.giveaway === "ineligible" ? "That email isn't eligible for the gift card. Reach out to Jackie if that's a mistake."
          : "";
        setMsg({ ok: true, text: [done, extra].filter(Boolean).join(" ") });
        await load().catch(() => {});
        return true;
      }
    } catch {
      setMsg({ ok: false, text: "That didn't go through. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
    return false;
  }

  const entry = { name, email, agree, newsletter, substack, telegram, telegramName };
  const linkTo = (host: RegExp) => links.find((l) => host.test(l.url) && /^https?:\/\/[^/]+\/.+/.test(l.url))?.url;
  const socials = [
    ["Instagram", linkTo(/instagram\.com/i)], ["TikTok", linkTo(/tiktok\.com/i)], ["YouTube", linkTo(/youtube\.com/i)],
  ].filter((x): x is [string, string] => !!x[1]);

  async function vote() {
    if (!data) return;
    const ok = await send(`/api/brackets/${slug}`, { voterId: voterId(), round: data.current, picks, entry: playing ? entry : undefined },
      "Your votes are in! Change your mind any time before this round closes.");
    if (ok) setSaved(true);
  }

  async function redeem() {
    setBusy(true);
    setWordMsg(null);
    try {
      const res = await fetch(`/api/brackets/${slug}/word`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, word }) });
      const d = await res.json();
      if (d.ok) {
        write("giveaway-email", email.trim());
        setWord("");
        setWordMsg({ ok: true, text: `Got it! +1 entry. That's ${d.wordsUsed} of ${MAX_WORDS} secret words.` });
      } else setWordMsg({ ok: false, text: d.error || "That didn't go through. Try again." });
    } catch {
      setWordMsg({ ok: false, text: "That didn't go through. Check your connection and try again." });
    }
    setBusy(false);
  }

  if (!data) {
    return (
      <div className="sb"><Look /><p className="sb-load">{failed ? "The jukebox is stuck. Refresh the page to try again." : "Warming up the jukebox..."}</p></div>
    );
  }

  const song = (i: number | null) => (i == null ? null : data.contenders[i]);
  const cur = data.current >= 0 ? data.rounds[data.current] : null;
  const counting = data.counting >= 0 ? data.rounds[data.counting] : null;
  const champ = song(data.champion);
  const upcoming = !cur && !counting && !champ;
  const picked = Object.keys(picks).length;
  const total = cur ? cur.matchups.length : 0;

  return (
    <div className="sb">
      <Look />
      <FallingHearts />
      <main className="sb-wrap">
        <a className="sb-back" href="/">‹ Back to jackieespada.com</a>

        <header className="sb-head">
          <HeartRecord />
          <h1>{data.title}</h1>
          <p className="sb-lead">16 love songs. One champion. You decide who moves on, and somebody's favorite is going home every week.</p>
          <div className="sb-pill" role="status">
            {upcoming && <>Voting opens in <b>{countdown(data.opensAt - now)}</b></>}
            {cur && <>{cur.name} closes in <b>{countdown(cur.closesAt - now)}</b></>}
            {counting && <>{counting.name} is closed. Winners announced live on Hooks + Harmony!</>}
            {champ && <>The votes are in. We have a champion!</>}
          </div>
          {data.voters > 0 && <p className="sb-count"><b>{data.voters}</b> {data.voters === 1 ? "person has" : "people have"} voted so far</p>}
        </header>

        {champ && (
          <section className="sb-champ">
            <p>Your ultimate love song</p>
            <h2>{champ.name}</h2>
            <p>{champ.by}</p>
            {data.giftCardWinner && <p className="sb-won">Gift card winner: <b>{data.giftCardWinner}</b></p>}
          </section>
        )}

        {upcoming && (
          <section className="sb-card">
            <h2>Voting opens {when(data.opensAt)}</h2>
            <p>Look over the first round below and start picking your fights now. It's free, and there's a {data.prize} up for grabs.</p>
          </section>
        )}

        {counting && (
          <section className="sb-card">
            <h2>No peeking!</h2>
            <p>Voting for {counting.name} is closed. I'm announcing who made it live on Hooks + Harmony{data.counting < 3 ? ", and the next round opens right here as soon as I do" : ", along with the gift card winner"}.</p>
          </section>
        )}

        {cur && (
          <section className="sb-vote">
            <h2>{cur.name}: cast your votes</h2>
            <p>Tap one song in each matchup, then hit submit. You can change your votes until {when(cur.closesAt)}.</p>
            {cur.matchups.map((m, i) => {
              const sum = (m.votesA ?? 0) + (m.votesB ?? 0);
              const results = saved && m.votesA != null && sum > 0;
              const perGroup = cur.matchups.length / 4;
              const group = perGroup >= 1 && i % perGroup === 0 ? i / perGroup : -1;
              return (
                <div key={i}>
                  {group >= 0 && <h3 className="sb-candy" style={{ background: CANDY[group] }}>{data.groups[group]}</h3>}
                  <div className="sb-strip" role="group" aria-label={`Matchup ${i + 1}`}>
                    {[m.a, m.b].map((c, side) => {
                      const s = song(c);
                      const pct = results ? Math.round((((side ? m.votesB : m.votesA) ?? 0) / sum) * 100) : 0;
                      const on = c != null && picks[i] === c;
                      return (
                        <button key={side} type="button" className={on ? "on" : ""} aria-pressed={on} disabled={c == null}
                          onClick={() => { if (c != null) { setPicks({ ...picks, [i]: c }); setSaved(false); setMsg(null); } }}>
                          {results && <i style={{ width: `${pct}%` }} />}
                          <span className="sb-heart" aria-hidden>{on ? "\u2665\uFE0E" : "\u2661"}</span>
                          <span className="sb-song"><b>{s?.name}</b><small>{s?.by}</small></span>
                          {results && <span className="sb-pct">{pct}%</span>}
                        </button>
                      );
                    })}
                    <span className="sb-vs" aria-hidden>vs</span>
                  </div>
                </div>
              );
            })}
            {data.current === 3 && <p>Championship votes stay secret until I announce the winner.</p>}

            <div className="sb-gift">
              <label className="sb-check sb-big">
                <input id="sb-playing" type="checkbox" checked={playing} onChange={(e) => setPlaying(e.target.checked)} />
                <span>Put me in the drawing for the <b>{data.prize}</b></span>
              </label>
              <p>One free entry every round, plus bonus ones if you want them. Drawn {data.drawText}.</p>
              {playing && (
                <div className="sb-form">
                  <label htmlFor="sb-name">Your name</label>
                  <input id="sb-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                  <label htmlFor="sb-email">Email (so I can send it if you win)</label>
                  <input id="sb-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  <input name="website" className="sb-honey" tabIndex={-1} autoComplete="off" aria-hidden value={honey} onChange={(e) => setHoney(e.target.value)} />
                  <h4>Bonus entries (optional, one time each)</h4>
                  <label className="sb-check">
                    <input id="sb-substack" type="checkbox" checked={substack} onChange={(e) => setSubstack(e.target.checked)} />
                    <span><b>+1</b> I'm subscribed to Jackie's <a href="https://jackieespada.substack.com" target="_blank" rel="noreferrer">Substack</a> (free counts!)</span>
                  </label>
                  <label className="sb-check">
                    <input id="sb-telegram" type="checkbox" checked={telegram} onChange={(e) => setTelegram(e.target.checked)} />
                    <span><b>+1</b> I'm in the <a href={linkTo(/t\.me|telegram/i) || "https://t.me/JackieEspada"} target="_blank" rel="noreferrer">Telegram group</a></span>
                  </label>
                  {telegram && <>
                    <label htmlFor="sb-tgname">Your Telegram name or @username</label>
                    <input id="sb-tgname" value={telegramName} onChange={(e) => setTelegramName(e.target.value)} />
                  </>}
                  <p>Jackie checks these before the drawing, so only tap what's true.</p>
                  <h4>The fine print</h4>
                  <label className="sb-check">
                    <input id="sb-agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    <span>I'm 18 or older, I live in the US, and I agree to the <a href={`/bracket/${slug}/rules`} target="_blank" rel="noreferrer">official rules</a></span>
                  </label>
                  <label className="sb-check">
                    <input id="sb-news" type="checkbox" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} />
                    <span>Add me to Jackie's email list too (optional, doesn't change your odds)</span>
                  </label>
                  <button type="button" className="sb-link" disabled={busy}
                    onClick={() => send(`/api/brackets/${slug}/enter`, { ...entry, website: honey }, "")}>
                    Don't want to vote? Enter without voting
                  </button>
                </div>
              )}
            </div>

            <button type="button" className="sb-cta" onClick={vote} disabled={busy || !picked}>
              {busy ? "Sending..." : saved ? "Update my votes" : picked === total ? "Submit my votes" : `Submit my votes (${picked} of ${total} picked)`}
            </button>
            <p className={msg ? (msg.ok ? "sb-msg ok" : "sb-msg bad") : "sb-msg"} role="status">{msg?.text}</p>
            {socials.length > 0 && (
              <p className="sb-social">Come argue about it with me:{" "}
                {socials.map(([label, url], i) => <span key={label}>{i > 0 && " · "}<a href={url} target="_blank" rel="noreferrer">{label}</a></span>)}
              </p>
            )}
          </section>
        )}

        {(cur || counting) && now < data.closesAt && (
          <section className="sb-card sb-form sb-word">
            <h2>Heard the secret word?</h2>
            <p>I say one on my live shows. Type it here for +1 gift card entry, up to {MAX_WORDS} words.</p>
            <label htmlFor="sb-word">Secret word</label>
            <input id="sb-word" autoComplete="off" autoCapitalize="none" value={word} onChange={(e) => setWord(e.target.value)} />
            <label htmlFor="sb-word-email">The email you entered with</label>
            <input id="sb-word-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="button" className="sb-cta" disabled={busy || !word.trim() || !email.trim()} onClick={redeem}>Add my word</button>
            <p className={wordMsg ? (wordMsg.ok ? "sb-msg ok" : "sb-msg bad") : "sb-msg"} role="status">{wordMsg?.text}</p>
          </section>
        )}
      </main>

      <section className="sb-tree">
        <h2>The bracket</h2>
        <p className="sb-swipe">Swipe sideways to see it all.</p>
        <Tree data={data} />
        <p className="sb-fine">
          One ballot per device, so play fair. If a matchup ties, Jackie breaks it. No purchase necessary.{" "}
          <a href={`/bracket/${slug}/rules`}>Official giveaway rules</a>
        </p>
      </section>
    </div>
  );
}

function Tree({ data }: { data: Data }) {
  const box = (r: number, m: number) => {
    const mu = data.rounds[r].matchups[m];
    return (
      <div key={m} className={`sb-box ${data.rounds[r].status}`}>
        {[mu.a, mu.b].map((c, i) => (
          <div key={i} className={mu.winner == null ? "" : mu.winner === c ? "won" : "lost"}>
            {c == null ? "?" : data.contenders[c].name}
          </div>
        ))}
      </div>
    );
  };
  const col = (r: number, ms: number[], side: string) => (
    <div className={`sb-col ${side} ${ms.length > 1 ? "pairs" : ""} ${r > 0 ? "later" : ""}`}>
      <h3>{data.rounds[r].name}<small>closes {day(data.rounds[r].closesAt)}</small></h3>
      <div className="sb-boxes">
        {ms.map((m) => (
          <div key={m} className="sb-slot">
            {r === 0 && m % 2 === 0 && <span className="sb-candy" style={{ background: CANDY[m / 2] }}>{data.groups[m / 2]}</span>}
            {box(r, m)}
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="sb-scroll" tabIndex={0} role="region" aria-label="Full bracket, scrolls sideways">
      <div className="sb-cols">
        {col(0, [0, 1, 2, 3], "l")}{col(1, [0, 1], "l")}{col(2, [0], "l")}
        {col(3, [0], "mid")}
        {col(2, [1], "r")}{col(1, [2, 3], "r")}{col(0, [4, 5, 6, 7], "r")}
      </div>
    </div>
  );
}

const HEART = "M100 178 C30 128 8 92 8 58 C8 28 31 10 56 10 C76 10 92 21 100 38 C108 21 124 10 144 10 C169 10 192 28 192 58 C192 92 170 128 100 178 Z";

function HeartRecord() {
  return (
    <svg className="sb-record" viewBox="0 0 200 190" aria-hidden>
      <path d={HEART} fill="#d7193f" />
      {[0.9, 0.82, 0.74, 0.66, 0.58].map((k) => (
        <path key={k} d={HEART} fill="none" stroke="#a30d2e" strokeWidth="1.6" transform={`translate(${100 - 100 * k} ${86 - 86 * k}) scale(${k})`} />
      ))}
      <path d="M34 62 C34 44 46 34 60 33" fill="none" stroke="#ff9db4" strokeWidth="7" strokeLinecap="round" />
      <circle cx="100" cy="86" r="31" fill="#fff4dc" />
      <circle cx="100" cy="86" r="26" fill="none" stroke="#d7193f" strokeWidth="1.5" />
      <text x="100" y="77" textAnchor="middle" fontSize="11" fontWeight="700" fill="#8e1030" fontFamily="Poppins, sans-serif">LOVE</text>
      <circle cx="100" cy="86" r="4.5" fill="#ffc9d6" />
      <text x="100" y="104" textAnchor="middle" fontSize="9" fontWeight="600" fill="#8e1030" fontFamily="Poppins, sans-serif">side A</text>
    </svg>
  );
}

function Look() {
  return <style dangerouslySetInnerHTML={{ __html: CSS }} />;
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&family=Yellowtail&display=swap');
.sb{--cherry:#8e1030;--red:#d7193f;--cream:#fff4dc;--pink:#ffc9d6;position:relative;min-height:100vh;overflow-x:clip;background:var(--pink);color:#4d0a1d;font:16px/1.5 Poppins,sans-serif}
.sb *{box-sizing:border-box}
.sb h1,.sb h2,.sb h3,.sb p{margin:0}
.sb a{color:var(--cherry)}
.sb button,.sb input{font:inherit}
.sb :focus-visible{outline:3px solid #4d0a1d;outline-offset:2px}
.sb-load{padding:120px 20px;text-align:center}
.sb-wrap{position:relative;z-index:1;max-width:680px;margin:0 auto;padding:14px 16px 40px}
.sb-back{display:inline-block;padding:10px 0;font-size:14px}
.sb-head{text-align:center}
.sb-record{width:min(210px,52vw);filter:drop-shadow(0 8px 0 rgba(142,16,48,.25));transform-origin:50% 45%;animation:sb-rock 5s ease-in-out infinite}
.sb h1{font:400 clamp(42px,11.5vw,66px)/1 Yellowtail,'Brush Script MT',cursive;color:var(--cherry);margin:10px 0 12px;text-wrap:balance}
.sb-lead{max-width:32em;margin:0 auto!important;text-wrap:pretty}
.sb-pill{display:inline-block;margin-top:16px;padding:11px 20px;border-radius:26px;background:var(--cherry);color:#fff;font-size:15px}
.sb-count{margin-top:10px!important;font-size:14px}
.sb-card,.sb-champ{margin-top:24px;padding:22px 20px;border-radius:18px;background:var(--cream)}
.sb-card h2,.sb-vote>h2,.sb-tree h2{font-size:21px;line-height:1.25;color:var(--cherry);margin-bottom:6px}
.sb-champ{text-align:center;background:var(--red);color:#fff;padding:30px 20px}
.sb-champ h2{font:400 clamp(38px,10vw,58px)/1.05 Yellowtail,'Brush Script MT',cursive;margin:8px 0 6px}
.sb-champ .sb-won{margin-top:18px;padding-top:14px;border-top:1px solid rgba(255,255,255,.4)}
.sb-vote{margin-top:30px}
.sb-candy{display:table;margin:24px auto 8px!important;padding:5px 18px;border-radius:14px;color:#8e1030;font-size:15px;font-weight:700;line-height:1.4;box-shadow:inset 0 -3px 0 rgba(77,10,29,.13)}
.sb-strip{position:relative;margin-top:12px;border-radius:10px;overflow:hidden;background:var(--cream);border:3px solid var(--red)}
.sb-strip button{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:68px;padding:11px 16px;border:0;background:none;color:#4d0a1d;text-align:left;cursor:pointer}
.sb-strip button+button{border-top:3px solid var(--red)}
.sb-strip button.on{background:#ffb3c5}
@media(hover:hover){.sb-strip button:not(.on):hover{background:#ffe6d6}}
.sb-strip button>*{position:relative}
.sb-strip button>i{position:absolute;inset:auto auto 0 0;height:6px;background:var(--red)}
.sb-heart{flex:none;width:26px;text-align:center;font-size:26px;line-height:1;color:var(--red)}
.sb-song{flex:1;min-width:0}
.sb-song b{display:block;line-height:1.25}
.sb-song small{font-size:13.5px;color:#7a2a40}
.sb-pct{font-weight:700;font-size:18px;color:var(--cherry)}
.sb-vs{position:absolute;right:50%;top:50%;transform:translate(50%,-50%);padding:0 12px;border-radius:12px;background:var(--red);color:#fff;font-size:13px;font-weight:700;line-height:22px;pointer-events:none}
.sb-vote>p{margin-top:8px}
.sb-gift{margin-top:26px;padding:18px;border-radius:18px;background:var(--cream)}
.sb-gift>p{margin-left:34px;font-size:14px}
.sb-check{display:flex;gap:12px;align-items:flex-start;padding:7px 0;font-size:14.5px;cursor:pointer}
.sb-check.sb-big{font-size:16px}
.sb-check input{flex:none;width:22px;height:22px;margin:0;accent-color:var(--red)}
.sb-form{margin-top:12px;padding-top:12px;border-top:2px dotted #e79aae}
.sb-form>label:not(.sb-check){display:block;margin-top:8px;font-size:14px;font-weight:600}
.sb-form>input{width:100%;margin:4px 0 6px;padding:11px 13px;border-radius:10px;border:2px solid #d98a9e;background:#fff;color:#4d0a1d}
.sb-form h4{margin:18px 0 4px;font-size:15px;color:var(--cherry)}
.sb-form>p{font-size:14px}
.sb-social{text-align:center}
.sb-card.sb-form{margin-top:24px;padding:22px 20px;border-top:0}
.sb-word .sb-msg{margin-top:12px}
.sb-form>.sb-honey{display:none}
.sb-link{display:block;padding:11px 0;border:0;background:none;color:var(--cherry);text-decoration:underline;cursor:pointer;text-align:left;font-size:14.5px}
.sb-cta{width:100%;min-height:56px;margin-top:18px;border:0;border-radius:28px;background:var(--red);color:#fff;font-weight:700;font-size:17px!important;box-shadow:0 5px 0 var(--cherry);cursor:pointer}
.sb-cta:active{transform:translateY(4px);box-shadow:0 1px 0 var(--cherry)}
.sb-cta:disabled{background:#c98797;box-shadow:none;cursor:default;color:#4d0a1d}
.sb-msg{min-height:1.5em;text-align:center;font-weight:600}
.sb-msg.bad{color:#a00020}
.sb-tree>*{position:relative;z-index:1}
.sb-tree{padding:34px 0 44px;background:var(--cherry);color:#ffe3ea;text-align:center}
.sb-tree h2{color:#fff}
.sb-scroll{overflow-x:auto;padding:20px 16px 12px}
.sb-cols{display:flex;gap:26px;width:max-content;margin:0 auto}
.sb-col{display:flex;flex-direction:column;width:176px}
.sb-col h3{font-size:14.5px;color:#fff}
.sb-col h3 small{display:block;font-weight:400;font-size:13px;color:#ffc9d6}
.sb-boxes{flex:1;display:flex;flex-direction:column;min-height:560px}
.sb-slot{position:relative;flex:1;display:flex;flex-direction:column;justify-content:center}
.sb-slot .sb-candy{position:absolute;top:2px;left:50%;transform:translateX(-50%);margin:0!important;padding:1px 14px;font-size:13px}
.sb-box{border-radius:8px;overflow:hidden;background:var(--cream);color:#4d0a1d;font-size:13px;line-height:1.3;text-align:left}
.sb-box>div{display:flex;align-items:center;min-height:42px;padding:4px 10px}
.sb-box>div+div{border-top:2px solid var(--red)}
.sb-box.upcoming{background:#b04a64;color:#fff}
.sb-box.upcoming>div+div{border-color:#8e1030}
.sb-box.open{box-shadow:0 0 0 3px #ffe98a}
.sb-box .won{background:#ffb3c5;font-weight:700}
.sb-box .lost{color:#8f5f6b;text-decoration:line-through}
.sb-slot::before,.sb-slot::after{content:"";position:absolute;border:0 solid #e07f98}
.sb-col.l .sb-slot::after{left:100%}
.sb-col.r .sb-slot::after{right:100%}
.sb-col:not(.pairs) .sb-slot::after{top:50%;width:13px;border-top-width:2px}
.sb-col.pairs .sb-slot::after{width:13px;height:50%}
.sb-col.pairs .sb-slot:nth-child(odd)::after{top:50%;border-top-width:2px}
.sb-col.pairs .sb-slot:nth-child(even)::after{bottom:50%;border-bottom-width:2px}
.sb-col.l.pairs .sb-slot::after{border-right-width:2px}
.sb-col.r.pairs .sb-slot::after{border-left-width:2px}
.sb-col.later .sb-slot::before{top:50%;width:13px;border-top-width:2px}
.sb-col.l.later .sb-slot::before,.sb-col.mid .sb-slot::before{right:100%}
.sb-col.r.later .sb-slot::before,.sb-col.mid .sb-slot::after{left:100%}
@media(min-width:1440px){.sb-swipe{display:none}}
.sb-fine{padding:0 16px;font-size:14px}
.sb-tree a{color:#fff}
@keyframes sb-rock{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
@media (prefers-reduced-motion:reduce){.sb *{animation:none!important}}
`;
