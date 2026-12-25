import { NextResponse } from "next/server";
import { MAX_WORDS } from "@/lib/bracket-entries";
import { bracketExists, emailKeyFor, getEntrant, getSettings, getWords, plainWord, saveEntrant } from "@/lib/brackets";

export const dynamic = "force-dynamic";

// Redeem a secret word heard on a show. Works from the day voting opens until
// the championship closes, including the hours between rounds, because Hooks +
// Harmony airs while a round is closed and waiting on its reveal.
export async function POST(req: Request, { params }: { params: { slug: string } }) {
  const { slug } = params;
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (!bracketExists(slug)) return fail("No such bracket.", 404);
  const body = await req.json().catch(() => ({}));
  const s = await getSettings(slug);
  if (Date.now() < s.opensAt || Date.now() >= s.closes[3]) return fail("Secret words aren't being accepted right now.");

  const email = String(body.email ?? "").trim().toLowerCase();
  const typed = plainWord(String(body.word ?? ""));
  if (!email) return fail("Add the email you entered with.");
  if (!typed) return fail("Type the secret word.");
  const e = await getEntrant(slug, await emailKeyFor(email));
  if (!e) return fail("That email isn't in the drawing yet. Enter when a round is open, then come back with your word.");
  if (e.disqualified) return fail("That email isn't eligible for the gift card. Reach out to Jackie if that's a mistake.");

  const hit = (await getWords(slug)).find((w) => w.active && plainWord(w.word) === typed);
  if (!hit) return fail("That's not it, or that word has expired. Check your spelling and try again.");
  const used = e.words ?? [];
  if (used.includes(hit.id)) return fail("You already used that word. Come find the next one!");
  if (used.length >= MAX_WORDS) return fail(`You've already used all ${MAX_WORDS} secret words. Look at you!`);
  e.words = [...used, hit.id];
  await saveEntrant(slug, e);
  return NextResponse.json({ ok: true, wordsUsed: e.words.length });
}
