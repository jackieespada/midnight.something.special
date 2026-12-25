import { NextResponse } from "next/server";
import { bracketExists, computeRounds, enterRound, getSettings, getState, readEntryForm } from "@/lib/brackets";

export const dynamic = "force-dynamic";

// The no-vote way in. Worth exactly the same as voting: one entry per round.
export async function POST(req: Request, { params }: { params: { slug: string } }) {
  const { slug } = params;
  if (!bracketExists(slug)) return NextResponse.json({ error: "No such bracket." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  if (body.website) return NextResponse.json({ ok: true, giveaway: "added" }); // hidden field only bots fill in

  const round = computeRounds(await getSettings(slug), await getState(slug), {}).findIndex((r) => r.status === "open");
  if (round < 0) return NextResponse.json({ error: "Entries open again when the next round does." }, { status: 400 });
  const form = readEntryForm(body);
  if ("error" in form) return NextResponse.json({ error: form.error }, { status: 400 });
  return NextResponse.json({ ok: true, giveaway: await enterRound(slug, round, form) });
}
