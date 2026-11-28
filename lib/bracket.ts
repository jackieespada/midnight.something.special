// Ultimate Christmas Movie Bracket: 16 movies, 4 rounds, fans vote each
// round, and the champion is revealed on Christmas Day.
//
// Winners are worked out from the votes every time someone loads the page,
// so nothing has to run on a schedule. Ties go to the better seed.

export type BracketSettings = {
  title: string;
  movies: string[];      // 16 movies in seed order (index 0 = #1 seed)
  opensAt: number;       // Round 1 opens (ms)
  roundEnds: number[];   // 4 close times (ms); each round opens when the one before closes
  revealAt: number;      // champion revealed (ms)
};

export const ROUND_NAMES = ["Round 1", "Elite 8", "Final Four", "The Championship"];

// Classic bracket seeding (0-based seeds): 1v16, 8v9, 5v12, 4v13, 6v11, 3v14, 7v10, 2v15
const FIRST_ROUND: [number, number][] = [
  [0, 15], [7, 8], [4, 11], [3, 12], [5, 10], [2, 13], [6, 9], [1, 14],
];

const ET = (iso: string) => Date.parse(iso);

export function defaultBracket(): BracketSettings {
  return {
    title: "The Ultimate Christmas Movie Bracket",
    movies: [
      "Home Alone",
      "Elf",
      "It's a Wonderful Life",
      "The Polar Express",
      "How the Grinch Stole Christmas (2000)",
      "A Christmas Story",
      "The Santa Clause",
      "National Lampoon's Christmas Vacation",
      "Rudolph the Red-Nosed Reindeer (1964)",
      "Miracle on 34th Street",
      "The Nightmare Before Christmas",
      "Die Hard",
      "The Muppet Christmas Carol",
      "White Christmas",
      "This Christmas",
      "Jingle All the Way",
    ],
    opensAt: ET("2026-12-01T05:00:00Z"),       // Dec 1, 12:00 AM ET
    roundEnds: [
      ET("2026-12-08T04:59:00Z"),              // Dec 7, 11:59 PM ET
      ET("2026-12-15T04:59:00Z"),              // Dec 14, 11:59 PM ET
      ET("2026-12-20T04:59:00Z"),              // Dec 19, 11:59 PM ET
      ET("2026-12-25T04:59:00Z"),              // Dec 24, 11:59 PM ET
    ],
    revealAt: ET("2026-12-25T05:00:00Z"),      // Christmas Day, 12:00 AM ET
  };
}

export type Matchup = { a: number | null; b: number | null; votesA: number; votesB: number; winner: number | null };
export type RoundView = { name: string; status: "upcoming" | "open" | "closed"; opensAt: number; endsAt: number; matchups: Matchup[] };

// tallies[round][match] = { [movieIndex]: votes }
export type Tallies = Record<number, Record<number, Record<number, number>>>;

export function roundWindow(s: BracketSettings, r: number) {
  return { opensAt: r === 0 ? s.opensAt : s.roundEnds[r - 1], endsAt: s.roundEnds[r] };
}

export function computeBracket(s: BracketSettings, tallies: Tallies, now = Date.now()): RoundView[] {
  const rounds: RoundView[] = [];
  let pairs: [number | null, number | null][] = FIRST_ROUND.map(([a, b]) => [a, b]);
  for (let r = 0; r < 4; r++) {
    const { opensAt, endsAt } = roundWindow(s, r);
    const status = now < opensAt ? "upcoming" : now < endsAt ? "open" : "closed";
    const matchups: Matchup[] = pairs.map(([a, b], m) => {
      const t = tallies[r]?.[m] || {};
      const votesA = a == null ? 0 : t[a] || 0;
      const votesB = b == null ? 0 : t[b] || 0;
      let winner: number | null = null;
      if (status === "closed" && a != null && b != null) {
        winner = votesA > votesB ? a : votesB > votesA ? b : Math.min(a, b); // tie goes to the better seed
      }
      return { a, b, votesA, votesB, winner };
    });
    rounds.push({ name: ROUND_NAMES[r], status, opensAt, endsAt, matchups });
    const next: [number | null, number | null][] = [];
    for (let i = 0; i < matchups.length; i += 2) next.push([matchups[i].winner, matchups[i + 1]?.winner ?? null]);
    pairs = next;
  }
  return rounds;
}

// ---------- storage ----------

const SETTINGS_KEY = "bracket:settings";
const VOTE_PREFIX = "bracket:v:";
const mem = new Map<string, string>();

async function store() {
  try {
    const { getStore } = await import("@netlify/blobs");
    return getStore({ name: "show-state", consistency: "strong" });
  } catch {
    return null;
  }
}

async function getRaw(key: string) {
  const s = await store();
  if (s) {
    try { return (await s.get(key)) ?? null; } catch { return null; }
  }
  return mem.get(key) ?? null;
}

async function setRaw(key: string, v: string) {
  const s = await store();
  if (s) return void (await s.set(key, v));
  mem.set(key, v);
}

export async function getBracketSettings(): Promise<BracketSettings> {
  const raw = await getRaw(SETTINGS_KEY);
  if (raw) {
    try { return { ...defaultBracket(), ...JSON.parse(raw) }; } catch {}
  }
  return defaultBracket();
}

export async function saveBracketSettings(s: BracketSettings) {
  await setRaw(SETTINGS_KEY, JSON.stringify(s));
}

// One record per voter per round, so a burst of votes can't overwrite each other.
export async function saveBallot(round: number, voterId: string, picks: Record<number, number>) {
  await setRaw(`${VOTE_PREFIX}${round}:${voterId}`, JSON.stringify({ picks, at: Date.now() }));
}

export async function getBallot(round: number, voterId: string): Promise<Record<number, number> | null> {
  const raw = await getRaw(`${VOTE_PREFIX}${round}:${voterId}`);
  if (!raw) return null;
  try { return JSON.parse(raw).picks; } catch { return null; }
}

let tallyCache: { at: number; t: Tallies; voters: number } | null = null;

export async function getTallies(force = false): Promise<{ t: Tallies; voters: number }> {
  if (!force && tallyCache && Date.now() - tallyCache.at < 15_000) return tallyCache;
  const s = await store();
  const keys = s
    ? (await s.list({ prefix: VOTE_PREFIX })).blobs.map((b) => b.key)
    : Array.from(mem.keys()).filter((k) => k.startsWith(VOTE_PREFIX));
  const t: Tallies = {};
  const voters = new Set<string>();
  for (const k of keys) {
    const [, , roundStr, voterId] = k.split(":");
    const r = Number(roundStr);
    const raw = await getRaw(k);
    if (!raw) continue;
    try {
      const picks = JSON.parse(raw).picks as Record<string, number>;
      voters.add(voterId);
      for (const [m, movie] of Object.entries(picks)) {
        const mi = Number(m);
        t[r] ??= {};
        t[r][mi] ??= {};
        t[r][mi][movie] = (t[r][mi][movie] || 0) + 1;
      }
    } catch {}
  }
  tallyCache = { at: Date.now(), t, voters: voters.size };
  return tallyCache;
}

export function clearTallyCache() {
  tallyCache = null;
}
