// Fan-vote brackets, one per slug. Every bracket keeps its own votes, giveaway
// entries and results, so starting a new one never touches an old one.
//
// The Christmas Movie Bracket lives in lib/bracket.ts with its own storage and
// is not affected by anything here.
//
// How a round moves:
//   open      people vote
//   counting  voting has closed, winners stay hidden from the public
//   done      Jackie tapped Reveal (or the backup time passed)
// The next round opens the moment the one before it is revealed.

import type { Bonus } from "@/lib/bracket-entries";

export const ROUND_NAMES = ["Round 1", "Round 2", "Final Four", "The Championship"];
export const MATCHES = [8, 4, 2, 1];

export type Contender = { name: string; by: string };

export type BracketSettings = {
  title: string;
  groups: string[];        // 4 names; contenders 1-4 are group 1, 5-8 group 2, and so on
  contenders: Contender[]; // 16, in matchup order: 1v2, 3v4, 5v6...
  opensAt: number;         // round 1 opens (ms)
  closes: number[];        // 4 voting close times (ms)
  backups: number[];       // 4 times a round reveals itself if nobody taps the button
  prize: string;
  drawText: string;
  sponsorName: string;
  sponsorAddress: string;
};

export type Winner = { emailKey: string; display: string; name: string; email: string; drawnAt: number };

// Kept apart from settings so saving a typo fix can't undo a reveal.
export type BracketState = {
  reveals: (number | null)[];          // when each round was revealed by hand
  tiebreaks: Record<string, number>;   // "round:match" -> contender Jackie picked
  winner: Winner | null;
};

const ET = (iso: string) => Date.parse(iso);

const LOVE_SONGS: BracketSettings = {
  title: "The Ultimate Love Song Bracket",
  groups: ["Soul", "80's", "90's", "Country"],
  contenders: [
    { name: "Let's Stay Together", by: "Al Green" },
    { name: "Let's Get It On", by: "Marvin Gaye" },
    { name: "At Last", by: "Etta James" },
    { name: "My Girl", by: "The Temptations" },
    { name: "Endless Love", by: "Diana Ross + Lionel Richie" },
    { name: "Time After Time", by: "Cyndi Lauper" },
    { name: "Open Arms", by: "Journey" },
    { name: "Faithfully", by: "Journey" },
    { name: "I Will Always Love You", by: "Whitney Houston" },
    { name: "My Heart Will Go On", by: "Celine Dion" },
    { name: "I Don't Want to Miss a Thing", by: "Aerosmith" },
    { name: "I'll Make Love to You", by: "Boyz II Men" },
    { name: "Forever and Ever, Amen", by: "Randy Travis" },
    { name: "Amazed", by: "Lonestar" },
    { name: "I Cross My Heart", by: "George Strait" },
    { name: "Always on My Mind", by: "Willie Nelson" },
  ],
  opensAt: ET("2027-01-16T15:00:00-05:00"),
  closes: [
    ET("2027-01-23T12:00:00-05:00"),
    ET("2027-01-30T12:00:00-05:00"),
    ET("2027-02-06T12:00:00-05:00"),
    ET("2027-02-13T12:00:00-05:00"),
  ],
  backups: [
    ET("2027-01-23T17:00:00-05:00"),
    ET("2027-01-30T17:00:00-05:00"),
    ET("2027-02-06T17:00:00-05:00"),
    ET("2027-02-13T17:00:00-05:00"),
  ],
  prize: "$25 digital gift card",
  drawText: "February 13, 2027, live on Hooks + Harmony",
  sponsorName: "Jovial Abundance Enterprise, LLC",
  sponsorAddress: "1240 Johnson Ferry Place, Suite A-50, Marietta, GA 30068",
};

// To start another bracket, add it here and copy app/bracket/love-songs.
const BRACKETS: Record<string, BracketSettings> = { "love-songs": LOVE_SONGS };

export function bracketExists(slug: string) {
  return Object.prototype.hasOwnProperty.call(BRACKETS, slug);
}

// ---------- the rounds ----------

export type Status = "upcoming" | "open" | "counting" | "done";
export type Matchup = {
  a: number | null; b: number | null; votesA: number; votesB: number;
  winner: number | null; tied: boolean;
};
export type RoundView = { name: string; status: Status; opensAt: number | null; closesAt: number; matchups: Matchup[] };
export type Tallies = Record<number, Record<number, Record<number, number>>>; // round > match > contender > votes

export function computeRounds(s: BracketSettings, st: BracketState, tallies: Tallies, now = Date.now()): RoundView[] {
  const rounds: RoundView[] = [];
  let pairs: [number | null, number | null][] = MATCHES.slice(0, 1).flatMap((n) =>
    Array.from({ length: n }, (_, i) => [i * 2, i * 2 + 1] as [number, number]));
  let opensAt: number | null = s.opensAt;

  for (let r = 0; r < 4; r++) {
    const revealedAt = st.reveals[r] ?? s.backups[r];
    const status: Status =
      opensAt == null || now < opensAt ? "upcoming"
      : now < s.closes[r] ? "open"
      : now < revealedAt ? "counting"
      : "done";

    const matchups: Matchup[] = pairs.map(([a, b], m) => {
      const t = tallies[r]?.[m] || {};
      const votesA = a == null ? 0 : t[a] || 0;
      const votesB = b == null ? 0 : t[b] || 0;
      const over = (status === "counting" || status === "done") && a != null && b != null;
      const tied = over && votesA === votesB;
      let winner: number | null = null;
      if (over) {
        if (!tied) winner = votesA > votesB ? a : b;
        else {
          const pick = st.tiebreaks[`${r}:${m}`];
          if (pick === a || pick === b) winner = pick;
          // Backup time passed with no tiebreaker picked: the first song listed moves on.
          else if (status === "done") winner = a;
        }
      }
      return { a, b, votesA, votesB, winner, tied };
    });
    rounds.push({ name: ROUND_NAMES[r], status, opensAt, closesAt: s.closes[r], matchups });

    const done: boolean = status === "done";
    const next: [number | null, number | null][] = [];
    for (let i = 0; i < matchups.length; i += 2) {
      next.push(done ? [matchups[i].winner, matchups[i + 1]?.winner ?? null] : [null, null]);
    }
    pairs = next;
    opensAt = done ? revealedAt : null;
  }
  return rounds;
}

export function settingsProblem(s: BracketSettings): string | null {
  if (s.contenders.length !== 16 || s.contenders.some((c) => !c.name)) return "The bracket needs exactly 16 songs.";
  if (s.groups.length !== 4 || s.groups.some((g) => !g)) return "The bracket needs 4 group names.";
  if (![s.opensAt, ...s.closes, ...s.backups].every(Number.isFinite)) return "One of the dates is missing.";
  let prev = s.opensAt;
  for (let r = 0; r < 4; r++) {
    if (!(s.closes[r] > prev)) return `${ROUND_NAMES[r]} has to close after it opens.`;
    if (!(s.backups[r] >= s.closes[r])) return `${ROUND_NAMES[r]} can't reveal itself before voting closes.`;
    prev = s.backups[r];
  }
  return null;
}

// ---------- storage ----------

// BRACKET_CONTEXT is set at build time in next.config.js. Anything that isn't
// the real live site gets its own drawer, so test votes never mix with real ones.
const DRAWER = process.env.BRACKET_CONTEXT === "production" ? "brackets" : "brackets-draft";
const key = (slug: string, rest: string) => `${DRAWER}:${slug}:${rest}`;
const mem = new Map<string, string>();

async function store() {
  try {
    const { getStore } = await import("@netlify/blobs");
    return getStore({ name: "show-state", consistency: "strong" });
  } catch {
    return null; // running on a laptop, not on Netlify
  }
}

async function getRaw(k: string): Promise<string | null> {
  const s = await store();
  return s ? (await s.get(k)) ?? null : mem.get(k) ?? null;
}

async function setRaw(k: string, v: string) {
  const s = await store();
  if (s) await s.set(k, v);
  else mem.set(k, v);
}

async function readAll(prefix: string): Promise<{ key: string; value: string }[]> {
  const s = await store();
  const keys = s
    ? (await s.list({ prefix })).blobs.map((b) => b.key)
    : Array.from(mem.keys()).filter((k) => k.startsWith(prefix));
  const out: { key: string; value: string }[] = [];
  for (let i = 0; i < keys.length; i += 20) {
    const batch = keys.slice(i, i + 20);
    const values = await Promise.all(batch.map(getRaw));
    values.forEach((value, j) => { if (value) out.push({ key: batch[j], value }); });
  }
  return out;
}

export async function getSettings(slug: string): Promise<BracketSettings> {
  const raw = await getRaw(key(slug, "settings"));
  return raw ? { ...BRACKETS[slug], ...JSON.parse(raw) } : BRACKETS[slug];
}

export async function saveSettings(slug: string, s: BracketSettings) {
  await setRaw(key(slug, "settings"), JSON.stringify(s));
}

export async function getState(slug: string): Promise<BracketState> {
  const raw = await getRaw(key(slug, "state"));
  return { reveals: [null, null, null, null], tiebreaks: {}, winner: null, ...(raw ? JSON.parse(raw) : {}) };
}

export async function saveState(slug: string, st: BracketState) {
  await setRaw(key(slug, "state"), JSON.stringify(st));
}

// One record per voter per round, so a burst of votes can't overwrite each other.
export async function getBallot(slug: string, round: number, voter: string): Promise<Record<number, number> | null> {
  const raw = await getRaw(key(slug, `v:${round}:${voter}`));
  return raw ? JSON.parse(raw).picks : null;
}

export async function saveBallot(slug: string, round: number, voter: string, picks: Record<number, number>) {
  await setRaw(key(slug, `v:${round}:${voter}`), JSON.stringify({ picks, at: Date.now() }));
  delete tallyCache[slug];
}

const tallyCache: Record<string, { at: number; t: Tallies; voters: number }> = {};

export async function getTallies(slug: string, force = false): Promise<{ t: Tallies; voters: number }> {
  const hit = tallyCache[slug];
  if (!force && hit && Math.abs(Date.now() - hit.at) < 15_000) return hit;
  const prefix = key(slug, "v:");
  const t: Tallies = {};
  const voters = new Set<string>();
  for (const { key: k, value } of await readAll(prefix)) {
    const [round, voter] = k.slice(prefix.length).split(":");
    const r = Number(round);
    voters.add(voter);
    for (const [m, pick] of Object.entries(JSON.parse(value).picks as Record<string, number>)) {
      const match = ((t[r] ??= {})[Number(m)] ??= {});
      match[pick] = (match[pick] || 0) + 1;
    }
  }
  tallyCache[slug] = { at: Date.now(), t, voters: voters.size };
  return tallyCache[slug];
}

// ---------- gift card giveaway ----------
//
// Every entry is free: one per person per round, whether they vote or just fill
// out the form, plus one-time bonuses for the free Substack and Telegram group.
// Instagram, TikTok and YouTube follows never earn entries. Meta bans chances at
// cash or gift cards in exchange for follows, and YouTube bans it for subscribers.
// Nothing here is tied to payments, tips, VIP or song requests.

export type Entrant = {
  emailKey: string;
  email: string;
  name: string;
  rounds: number[];       // rounds they entered; each one is one chance
  newsletter: boolean;    // only true if they checked the box themselves
  bonus?: Bonus[];        // on their honor, until Jackie checks
  denied?: Bonus[];       // bonuses Jackie took back; claiming again won't restore them
  words?: string[];       // ids of the secret words they redeemed
  telegramName?: string;  // so Jackie can find them in the group
  disqualified?: boolean;
  createdAt: number;
};

export async function emailKeyFor(email: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

export async function getEntrant(slug: string, emailKey: string): Promise<Entrant | null> {
  const raw = await getRaw(key(slug, `e:${emailKey}`));
  return raw ? JSON.parse(raw) : null;
}

export async function saveEntrant(slug: string, e: Entrant) {
  await setRaw(key(slug, `e:${e.emailKey}`), JSON.stringify(e));
}

export async function allEntrants(slug: string): Promise<Entrant[]> {
  return (await readAll(key(slug, "e:"))).map((x) => JSON.parse(x.value) as Entrant)
    .sort((a, b) => a.createdAt - b.createdAt);
}

// Secret words live under their own key and are never sent to the public page.
export type SecretWord = { id: string; word: string; label: string; active: boolean };

export async function getWords(slug: string): Promise<SecretWord[]> {
  const raw = await getRaw(key(slug, "words"));
  return raw ? JSON.parse(raw) : [];
}

export async function saveWords(slug: string, words: SecretWord[]) {
  await setRaw(key(slug, "words"), JSON.stringify(words));
}

// "Heart Break!" and "heartbreak" count as the same word.
export function plainWord(w: string) {
  return w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 60);
}

export function displayName(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest[rest.length - 1];
  return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first;
}

export type EntryForm = { name?: unknown; email?: unknown; agree?: unknown; newsletter?: unknown; substack?: unknown; telegram?: unknown; telegramName?: unknown };
export type Entry = { name: string; email: string; newsletter: boolean; bonus: Bonus[]; telegramName: string };

export function readEntryForm(f: EntryForm): { error: string } | Entry {
  const name = String(f.name ?? "").trim().slice(0, 60);
  const email = String(f.email ?? "").trim().toLowerCase().slice(0, 120);
  if (!name) return { error: "Add your name to enter the giveaway." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Add a valid email so I can reach you if you win." };
  if (f.agree !== true) return { error: "Check the box that says you're 18+, live in the US, and agree to the rules." };
  const telegramName = String(f.telegramName ?? "").trim().slice(0, 40);
  if (f.telegram === true && !telegramName) return { error: "Add your Telegram name so I can find you in the group." };
  const bonus: Bonus[] = [];
  if (f.substack === true) bonus.push("substack");
  if (f.telegram === true) bonus.push("telegram");
  return { name, email, newsletter: f.newsletter === true, bonus, telegramName };
}

export async function enterRound(
  slug: string, round: number, f: Entry,
): Promise<"added" | "bonus" | "already" | "ineligible"> {
  const emailKey = await emailKeyFor(f.email);
  const e: Entrant = (await getEntrant(slug, emailKey)) ??
    { emailKey, email: f.email, name: f.name, rounds: [], newsletter: false, createdAt: Date.now() };
  if (e.disqualified) return "ineligible";
  const already = e.rounds.includes(round);
  if (!already) e.rounds.push(round);
  // Leaving the box blank later never unsubscribes anyone, and never signs them up.
  if (f.newsletter) e.newsletter = true;
  const fresh = f.bonus.filter((b) => !e.bonus?.includes(b) && !e.denied?.includes(b));
  if (fresh.length) e.bonus = [...(e.bonus ?? []), ...fresh];
  if (f.telegramName) e.telegramName = f.telegramName;
  await saveEntrant(slug, e);
  return !already ? "added" : fresh.length ? "bonus" : "already";
}
