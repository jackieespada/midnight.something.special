"use client";

import { useEffect, useState } from "react";

// Homepage banner. The words change by themselves as the bracket moves along.
type Info = {
  title: string; opensAt: number; prize: string; current: number; counting: number; champion: number | null;
  rounds: { name: string; closesAt: number }[]; contenders: { name: string }[];
};

const day = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric" });

export default function BracketBanner({ slug }: { slug: string }) {
  const [i, setI] = useState<Info | null>(null);
  useEffect(() => {
    fetch(`/api/brackets/${slug}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setI).catch(() => {});
  }, [slug]);
  if (!i) return null;

  const line =
    i.champion != null ? `Your champion: ${i.contenders[i.champion].name}. See how it all went down →`
    : i.current >= 0 ? `${i.rounds[i.current].name} is open until ${day(i.rounds[i.current].closesAt)}. Go save your song →`
    : i.counting >= 0 ? "Votes are in! Winners announced live on Hooks + Harmony →"
    : `Voting opens ${day(i.opensAt)}. Free to vote, and one person wins a ${i.prize} →`;

  return (
    <a href={`/bracket/${slug}`} style={{
      display: "block", marginTop: 30, padding: "18px", borderRadius: 18, textDecoration: "none", textAlign: "center",
      background: "#ffc9d6", color: "#4d0a1d", border: "3px solid #d7193f",
    }}>
      <div style={{ fontSize: 20, fontWeight: 800, color: "#8e1030" }}>{"\u2665\uFE0E"} {i.title}</div>
      <div style={{ fontSize: 14, marginTop: 4 }}>{line}</div>
    </a>
  );
}
