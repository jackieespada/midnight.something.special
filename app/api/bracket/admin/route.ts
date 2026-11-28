import { NextResponse } from "next/server";
import { getBracketSettings, saveBracketSettings, getTallies, computeBracket, BracketSettings } from "@/lib/bracket";

export const dynamic = "force-dynamic";

// Admin-only (protected by middleware). Jackie sees every count, including
// the championship, before the reveal.
export async function GET() {
  const s = await getBracketSettings();
  const { t, voters } = await getTallies(true);
  return NextResponse.json({ settings: s, rounds: computeBracket(s, t), voters });
}

export async function POST(req: Request) {
  const body = await req.json();
  const cur = await getBracketSettings();
  const s = body.settings as Partial<BracketSettings>;
  const movies = Array.isArray(s.movies) ? s.movies.map((m) => m.toString().trim().slice(0, 80)) : cur.movies;
  if (movies.length !== 16 || movies.some((m) => !m)) {
    return NextResponse.json({ error: "The bracket needs exactly 16 movies." }, { status: 400 });
  }
  const roundEnds = Array.isArray(s.roundEnds) && s.roundEnds.length === 4 ? s.roundEnds.map(Number) : cur.roundEnds;
  const next: BracketSettings = {
    title: (s.title ?? cur.title).toString().slice(0, 80),
    movies,
    opensAt: Number(s.opensAt) || cur.opensAt,
    roundEnds,
    revealAt: Number(s.revealAt) || cur.revealAt,
  };
  await saveBracketSettings(next);
  return NextResponse.json({ ok: true, settings: next });
}
