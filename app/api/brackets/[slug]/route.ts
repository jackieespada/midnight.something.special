import { NextResponse } from "next/server";
import {
  bracketExists, computeRounds, enterRound, getBallot, getSettings, getState, getTallies, readEntryForm, saveBallot,
} from "@/lib/brackets";

export const dynamic = "force-dynamic";

const validVoter = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9]{12,40}$/.test(id);

// Public view. Results of a closed round stay hidden until the reveal, and
// championship votes stay hidden the whole time it's open.
export async function GET(req: Request, { params }: { params: { slug: string } }) {
  const { slug } = params;
  if (!bracketExists(slug)) return NextResponse.json({ error: "No such bracket." }, { status: 404 });
  const voter = new URL(req.url).searchParams.get("voter");
  const [s, st, { t, voters }] = await Promise.all([getSettings(slug), getState(slug), getTallies(slug)]);
  const rounds = computeRounds(s, st, t);
  const current = rounds.findIndex((r) => r.status === "open");
  const myPicks = current >= 0 && validVoter(voter) ? await getBallot(slug, current, voter) : null;

  const shown = rounds.map((r, i) => {
    const showVotes = r.status === "done" || (r.status === "open" && i < 3 && !!myPicks);
    return {
      ...r,
      matchups: r.matchups.map((m) => ({
        a: m.a, b: m.b,
        votesA: showVotes ? m.votesA : null,
        votesB: showVotes ? m.votesB : null,
        winner: r.status === "done" ? m.winner : null,
      })),
    };
  });

  return NextResponse.json({
    title: s.title, groups: s.groups, contenders: s.contenders,
    opensAt: s.opensAt, prize: s.prize, drawText: s.drawText,
    closesAt: s.closes[3], sponsorName: s.sponsorName, sponsorAddress: s.sponsorAddress,
    rounds: shown, current,
    counting: rounds.findIndex((r) => r.status === "counting"),
    champion: rounds[3].status === "done" ? rounds[3].matchups[0].winner : null,
    // Hold the name back until the wheel on stream has had time to land.
    giftCardWinner: st.winner && Date.now() > st.winner.drawnAt + 20_000 ? st.winner.display : null,
    voters, myPicks,
  });
}

// Cast or change votes for the open round, with an optional giveaway entry.
export async function POST(req: Request, { params }: { params: { slug: string } }) {
  const { slug } = params;
  if (!bracketExists(slug)) return NextResponse.json({ error: "No such bracket." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  if (!validVoter(body.voterId)) return NextResponse.json({ error: "Refresh the page and try again." }, { status: 400 });

  const [s, st, { t }] = await Promise.all([getSettings(slug), getState(slug), getTallies(slug)]);
  const r = Number(body.round);
  const round = computeRounds(s, st, t)[r];
  if (!round || round.status !== "open") {
    return NextResponse.json({ error: "Voting for this round is closed." }, { status: 400 });
  }

  const picks: Record<number, number> = {};
  for (const [m, pick] of Object.entries(body.picks || {})) {
    const mu = round.matchups[Number(m)];
    if (mu && (pick === mu.a || pick === mu.b)) picks[Number(m)] = pick as number;
  }
  if (!Object.keys(picks).length) return NextResponse.json({ error: "Pick at least one song." }, { status: 400 });

  // Check the form before saving anything, so an error means nothing went through.
  const form = body.entry ? readEntryForm(body.entry) : null;
  if (form && "error" in form) return NextResponse.json({ error: form.error }, { status: 400 });

  await saveBallot(slug, r, body.voterId, { ...(await getBallot(slug, r, body.voterId)), ...picks });
  return NextResponse.json({ ok: true, giveaway: form ? await enterRound(slug, r, form) : null });
}
