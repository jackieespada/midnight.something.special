import { NextResponse } from "next/server";
import { entriesFor, type Bonus } from "@/lib/bracket-entries";
import {
  allEntrants, BracketSettings, bracketExists, computeRounds, displayName, getEntrant, getSettings, getState,
  getTallies, getWords, plainWord, saveEntrant, saveSettings, saveState, saveWords, settingsProblem,
} from "@/lib/brackets";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

// Admin-only (protected by middleware). Shows every count before the reveal.
async function snapshot(slug: string) {
  const [settings, state, { t, voters }, entrants, words] = await Promise.all([
    getSettings(slug), getState(slug), getTallies(slug, true), allEntrants(slug), getWords(slug),
  ]);
  return { settings, state, voters, entrants, words, rounds: computeRounds(settings, state, t) };
}

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") || "";
  if (!bracketExists(slug)) return fail("No such bracket.", 404);
  return NextResponse.json(await snapshot(slug));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const slug = String(body.slug || "");
  if (!bracketExists(slug)) return fail("No such bracket.", 404);
  const now = await snapshot(slug);
  const { state, rounds } = now;

  if (body.action === "reveal") {
    const r = Number(body.round);
    const round = rounds[r];
    if (!round) return fail("No such round.");
    if (round.status === "upcoming" || round.status === "open") return fail("Voting is still open for that round.");
    if (round.status === "counting") {
      if (round.matchups.some((m) => m.winner == null)) return fail("Break the ties first, then reveal.");
      state.reveals[r] = Date.now();
      await saveState(slug, state);
    }
  } else if (body.action === "tiebreak") {
    const r = Number(body.round), m = Number(body.match);
    const mu = rounds[r]?.matchups[m];
    if (rounds[r]?.status !== "counting" || !mu?.tied) return fail("That matchup isn't waiting on a tiebreaker.");
    if (body.pick !== mu.a && body.pick !== mu.b) return fail("Pick one of the two songs.");
    state.tiebreaks[`${r}:${m}`] = body.pick;
    await saveState(slug, state);
  } else if (body.action === "draw") {
    if (Date.now() < now.settings.closes[3]) return fail("Wait until the championship closes, so everybody gets their shot.");
    if (state.winner && !body.redraw) return fail("You already drew a winner.");
    const pool = now.entrants.filter((e) => !e.disqualified && e.emailKey !== state.winner?.emailKey);
    const tickets = pool.flatMap((e) => Array.from({ length: entriesFor(e) }, () => e));
    if (!tickets.length) return fail("Nobody left to draw from.");
    const roll = crypto.getRandomValues(new Uint32Array(1))[0];
    const e = tickets[Math.floor((roll / 2 ** 32) * tickets.length)];
    if (state.winner) {
      // The person who didn't claim it can't come up again on a later redraw.
      const out = await getEntrant(slug, state.winner.emailKey);
      if (out) await saveEntrant(slug, { ...out, disqualified: true });
    }
    state.winner = { emailKey: e.emailKey, display: displayName(e.name), name: e.name, email: e.email, drawnAt: Date.now() };
    await saveState(slug, state);
  } else if (body.action === "eligible") {
    const e = await getEntrant(slug, String(body.emailKey || ""));
    if (!e) return fail("Couldn't find that person.", 404);
    await saveEntrant(slug, { ...e, disqualified: body.eligible !== true });
  } else if (body.action === "addWord") {
    const word = String(body.word ?? "").trim().slice(0, 40);
    if (!plainWord(word)) return fail("Type a word first.");
    if (now.words.some((w) => plainWord(w.word) === plainWord(word))) return fail("You already used that word. Pick a new one.");
    const label = String(body.label ?? "").trim().slice(0, 60);
    await saveWords(slug, [...now.words, { id: crypto.randomUUID(), word, label, active: true }]);
  } else if (body.action === "toggleWord") {
    await saveWords(slug, now.words.map((w) => (w.id === body.id ? { ...w, active: !w.active } : w)));
  } else if (body.action === "bonus") {
    const e = await getEntrant(slug, String(body.emailKey || ""));
    if (!e) return fail("Couldn't find that person.", 404);
    if (body.bonus !== "substack" && body.bonus !== "telegram") return fail("Unknown bonus.");
    const b: Bonus = body.bonus;
    const without = (list?: Bonus[]) => (list ?? []).filter((x) => x !== b);
    await saveEntrant(slug, body.on === true
      ? { ...e, bonus: [...without(e.bonus), b], denied: without(e.denied) }
      : { ...e, bonus: without(e.bonus), denied: [...without(e.denied), b] });
  } else if (body.action === "save") {
    const cur = now.settings;
    const s = (body.settings || {}) as Partial<BracketSettings>;
    const text = (v: unknown, old: string, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || old : old);
    const next: BracketSettings = {
      title: text(s.title, cur.title, 80),
      groups: Array.isArray(s.groups) ? s.groups.map((g) => String(g).trim().slice(0, 24)) : cur.groups,
      contenders: Array.isArray(s.contenders)
        ? s.contenders.map((c) => ({ name: String(c?.name ?? "").trim().slice(0, 80), by: String(c?.by ?? "").trim().slice(0, 80) }))
        : cur.contenders,
      opensAt: Number(s.opensAt ?? cur.opensAt),
      closes: Array.isArray(s.closes) && s.closes.length === 4 ? s.closes.map(Number) : cur.closes,
      backups: Array.isArray(s.backups) && s.backups.length === 4 ? s.backups.map(Number) : cur.backups,
      prize: text(s.prize, cur.prize, 120),
      drawText: text(s.drawText, cur.drawText, 160),
      sponsorName: cur.sponsorName,
      sponsorAddress: cur.sponsorAddress,
    };
    const problem = settingsProblem(next);
    if (problem) return fail(problem);
    await saveSettings(slug, next);
  } else {
    return fail("Unknown action.");
  }
  return NextResponse.json({ ok: true, ...(await snapshot(slug)) });
}
