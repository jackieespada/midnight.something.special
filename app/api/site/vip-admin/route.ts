import { NextResponse } from "next/server";
import { getVipStatus, getUsage, setUsage, readVipLog, monthKey, VIP_MONTHLY_LIMIT } from "@/lib/vip";

export const dynamic = "force-dynamic";

// Admin-only (protected by middleware). Shows this month's priority requests
// and lets Jackie look up a member by email and fix how many picks they've used.

export async function GET(req: Request) {
  const url = new URL(req.url);
  const email = (url.searchParams.get("email") || "").trim().toLowerCase();
  if (email) {
    const status = await getVipStatus(email);
    const used = await getUsage(email);
    return NextResponse.json({
      email,
      used,
      left: Math.max(0, VIP_MONTHLY_LIMIT - used),
      limit: VIP_MONTHLY_LIMIT,
      member: status.ok ? status.tier : null,
      memberError: status.ok ? undefined : status.error,
    });
  }
  const log = await readVipLog();
  return NextResponse.json({ month: monthKey(), limit: VIP_MONTHLY_LIMIT, log: [...log].sort((a, b) => b.ts - a.ts) });
}

export async function POST(req: Request) {
  const body = await req.json();
  const email = (body.email || "").toString().trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Enter the member's email." }, { status: 400 });
  }
  const used = await setUsage(email, Number(body.used));
  return NextResponse.json({ ok: true, email, used, left: Math.max(0, VIP_MONTHLY_LIMIT - used), limit: VIP_MONTHLY_LIMIT });
}
