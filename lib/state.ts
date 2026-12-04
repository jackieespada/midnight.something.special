export type ShowId = "midnight-something-special" | "hooks-harmony";

export type Song = { title: string; artist: string };
export type NowPlaying = Song & { name?: string; message?: string; videoUrl?: string; vip?: boolean; founding?: boolean; tipCents?: number };
export type Request = Song & { id: string; name?: string; message?: string; videoUrl?: string; ts: number; tipped?: boolean; tipCents?: number; round?: number; vip?: boolean; founding?: boolean };
export type PlayedSong = Song & { name?: string; message?: string; videoUrl?: string; ts: number };
export type Episode = { date: string; songs: PlayedSong[]; published?: boolean; theme?: string; episodeUrl?: string };

export type Poll = {
  question: string;
  options: string[];
  votes: Record<string, string>; // visitorId -> chosen option
};

export type PollResult = {
  question: string;
  options: string[];
  counts: Record<string, number>; // option -> vote count
  date: string;
};

export type ShowState = {
  nowPlaying: NowPlaying;
  lastPlayed: Song | null;
  queue: Request[];
  history: PlayedSong[];
  episodes: Episode[];
  submitterCounts: Record<string, number>;
  theme?: string;
  poll?: Poll;
  pollHistory?: PollResult[];
  requestsOpen?: boolean;
  freeLimit?: number; // free requests allowed per person per night (1 or 2)
  firstPicksFirst?: boolean; // when true, "Pull next" plays first picks before second picks
  announcement?: string;
};

export const MAX_QUEUE = 20;
export const MAX_PER_PERSON = 2;

// Each show gets its own storage key so their queues/history never mix.
// The Midnight Something Special key is unchanged from before this file
// supported multiple shows, so its existing live data is preserved.
const STATE_KEYS: Record<ShowId, string> = {
  "midnight-something-special": "midnight-something-special:state",
  "hooks-harmony": "hooks-harmony:state",
};

function defaultStateFor(showId: ShowId): ShowState {
  if (showId === "hooks-harmony") {
    return {
      nowPlaying: { title: "Waiting on the first request...", artist: "" },
      lastPlayed: null,
      queue: [],
      history: [],
      episodes: [],
      submitterCounts: {},
    };
  }
  return {
    nowPlaying: { title: "Le Freak", artist: "Chic" },
    lastPlayed: { title: "September", artist: "Earth, Wind & Fire" },
    queue: [],
    history: [],
    episodes: [],
    submitterCounts: {},
  };
}

// Inserts a tipped request ahead of all non-tipped requests, but behind any
// requests that were tipped earlier (first tipped, first served). Tipped
// requests are always allowed in, even if the queue is otherwise "full."
export function insertTippedRequest(queue: Request[], req: Request): Request[] {
  const firstNonTippedIndex = queue.findIndex((r) => !r.tipped || ((r.tipCents || 0) < (req.tipCents || 0) && ((r.tipCents || 0) > 0 || (req.tipCents || 0) >= 2000)));
  if (firstNonTippedIndex === -1) {
    return [...queue, req];
  }
  return [...queue.slice(0, firstNonTippedIndex), req, ...queue.slice(firstNonTippedIndex)];
}

// Inserts a VIP priority request after all paid boosts and earlier VIP
// requests, but ahead of every free request.
export function insertVipRequest(queue: Request[], req: Request): Request[] {
  const idx = queue.findIndex((r) => !r.tipped && !r.vip);
  if (idx === -1) {
    return [...queue, req];
  }
  return [...queue.slice(0, idx), req, ...queue.slice(idx)];
}
// Uses Netlify Blobs (Netlify's built-in key/value store — no separate
// service to set up, it just works once this is deployed on Netlify).
// Falls back to an in-memory object for local development, which resets
// on every reload — that's expected locally.
const memoryStates: Partial<Record<ShowId, ShowState>> = {};

async function getStoreSafe() {
  try {
    const { getStore } = await import("@netlify/blobs");
    return getStore("show-state");
  } catch {
    return null;
  }
}

export async function getState(showId: ShowId): Promise<ShowState> {
  const store = await getStoreSafe();
  const key = STATE_KEYS[showId];
  if (store) {
    try {
      const raw = await store.get(key);
      if (raw) {
        const parsed = JSON.parse(raw) as ShowState;
        if (!parsed.history) parsed.history = [];
        if (!parsed.episodes) parsed.episodes = [];
        if (!parsed.submitterCounts) parsed.submitterCounts = {};
        if (parsed.theme === undefined) parsed.theme = "";
        if (!parsed.pollHistory) parsed.pollHistory = [];
        if (parsed.requestsOpen === undefined) parsed.requestsOpen = true;
        if (parsed.freeLimit === undefined) parsed.freeLimit = MAX_PER_PERSON;
        if (parsed.firstPicksFirst === undefined) parsed.firstPicksFirst = false;
        return parsed;
      }
    } catch {
      // fall through to default below
    }
    return defaultStateFor(showId);
  }
  return memoryStates[showId] ?? defaultStateFor(showId);
}

export async function setState(showId: ShowId, state: ShowState): Promise<void> {
  const store = await getStoreSafe();
  const key = STATE_KEYS[showId];
  if (store) {
    await store.set(key, JSON.stringify(state));
    return;
  }
  memoryStates[showId] = state;
}
