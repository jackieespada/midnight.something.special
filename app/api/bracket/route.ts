import { NextResponse } from "next/server";
import {
  getBracketSettings, getTallies, computeBracket, saveBallot, getBallot, clearTallyCache,
} from "@/lib/bracket";
import { getSettings as getGiveawaySettings, getEntrant, saveEntrant, emailKeyFor, isOpen as giveawayIsOpen } from "@/lib/giveaway";

export const dynamic = "force-dynamic";

function validVoter(id: unknown): id is string {
  return typeof id === "string" && /^[a-z0-9]{12,40}$/.test(id);
}

// Public bracket. The championship vote counts and the champion stay hidden
// until the Christmas reveal.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const voterId = url.searchParams.get("voter");
  const s = await getBracketSettings();
  const { t, voters } = await getTallies();
  const now = Date.now();
  const rounds = computeBracket(s, t, now);
  const revealed = now >= s.revealAt;

  const final = rounds[3];
  if (!revealed) {
    final.matchups = final.matchups.map((m) => ({ ...m, votesA: 0, votesB: 0, winner: null }));
  }

  const current = rounds.findIndex((r) => r.status === "open");
  let myPicks: Record<number, number> | null = null;
  if (current >= 0 && validVoter(voterId)) myPicks = await getBallot(current, voterId);

  return NextResponse.json({
    title: s.title,
    movies: s.movies,
    rounds,
    current,
    revealAt: s.revealAt,
    revealed,
    champion: revealed ? rounds[3].matchups[0].winner : null,
    voters,
    myPicks,
  });
}

// Cast or change your votes for the round that's open right now.
export async function POST(req: Request) {
  const body = await req.json();
  if (!validVoter(body.voterId)) return NextResponse.json({ error: "Refresh the page and try again." }, { status: 400 });

  const s = await getBracketSettings();
  const { t } = await getTallies();
  const rounds = computeBracket(s, t);
  const r = Number(body.round);
  const round = rounds[r];
  if (!round || round.status !== "open") {
    return NextResponse.json({ error: "Voting for this round is closed." }, { status: 400 });
  }

  const picks: Record<number, number> = {};
  for (const [m, movie] of Object.entries(body.picks || {})) {
    const mu = round.matchups[Number(m)];
    const mv = Number(movie);
    if (mu && (mv === mu.a || mv === mu.b)) picks[Number(m)] = mv;
  }
  if (Object.keys(picks).length === 0) return NextResponse.json({ error: "Pick at least one movie." }, { status: 400 });

  const existing = (await getBallot(r, body.voterId)) || {};
  await saveBallot(r, body.voterId, { ...existing, ...picks });
  clearTallyCache();

  // Optional: link the vote to a giveaway entry for +1 entry per round.
  let giveaway: string | null = null;
  const email = (body.email || "").toString().trim();
  if (email.includes("@")) {
    const gs = await getGiveawaySettings();
    if (!giveawayIsOpen(gs)) {
      giveaway = "closed";
    } else {
      const e = await getEntrant(await emailKeyFor(email));
      if (!e) {
        giveaway = "not-entered";
      } else if (e.disqualified) {
        giveaway = "ineligible";
      } else if ((e.bracketRounds || []).includes(r)) {
        giveaway = "already";
      } else {
        e.bracketRounds = [...(e.bracketRounds || []), r];
        await saveEntrant(e);
        giveaway = "added";
      }
    }
  }
  return NextResponse.json({ ok: true, giveaway });
}
