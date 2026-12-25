"use client";

import { useEffect, useState } from "react";
import { MAX_WORDS } from "@/lib/bracket-entries";

type Info = { title: string; opensAt: number; closesAt: number; prize: string; drawText: string; sponsorName: string; sponsorAddress: string };

const et = (ms: number) => new Date(ms).toLocaleString("en-US", {
  timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
}) + " ET";

export default function BracketRules({ slug }: { slug: string }) {
  const [i, setI] = useState<Info | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch(`/api/brackets/${slug}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setI)
      .catch(() => setFailed(true));
  }, [slug]);

  const h2: React.CSSProperties = { fontSize: 18, color: "#8e1030", margin: "26px 0 6px" };
  return (
    <div style={{ minHeight: "100vh", background: "#fff4dc", color: "#4d0a1d", fontFamily: "Poppins, sans-serif", fontSize: 16, lineHeight: 1.6 }}>
      <div style={{ maxWidth: 680, margin: "0 auto", padding: "18px 18px 60px" }}>
        <a href={`/bracket/${slug}`} style={{ color: "#8e1030" }}>‹ Back to the bracket</a>
        {!i ? <p>{failed ? "The rules didn't load. Refresh the page to try again." : "Loading..."}</p> : (
          <>
            <h1 style={{ fontSize: 28, lineHeight: 1.2, color: "#8e1030", margin: "18px 0" }}>Official Rules: {i.title} Giveaway</h1>
            <p><b>NO PURCHASE OR PAYMENT OF ANY KIND IS NECESSARY TO ENTER OR WIN. A PURCHASE OR PAYMENT WILL NOT INCREASE YOUR CHANCES OF WINNING.</b> Void where prohibited.</p>

            <h2 style={h2}>1. Sponsor</h2>
            <p>This giveaway is sponsored by {i.sponsorName}, {i.sponsorAddress} ("Sponsor"). The company that issues the gift card is not a sponsor of this giveaway and is not responsible for it.</p>

            <h2 style={h2}>2. Who can enter</h2>
            <p>Open to legal residents of the 50 United States and D.C. who are 18 or older at the time of entry. Sponsor, its owner, and their immediate family and household members are not eligible.</p>

            <h2 style={h2}>3. Entry period</h2>
            <p>The giveaway begins {et(i.opensAt)} and ends {et(i.closesAt)}. Round entries are accepted while a voting round is open. There are four rounds, and round entries pause briefly between them. Secret words are accepted for the whole entry period, including between rounds.</p>

            <h2 style={h2}>4. How to enter</h2>
            <p>There are two free ways to enter at jackieespada.com/bracket/{slug}. Both are worth exactly the same.</p>
            <ul>
              <li><b>With your vote:</b> check the giveaway box, fill in your name and email, and submit your votes.</li>
              <li><b>Without voting:</b> check the giveaway box, fill in your name and email, and choose "Enter without voting."</li>
            </ul>
            <p>Limit one (1) entry per person per round, no matter which way you enter, for up to four (4) round entries.</p>
            <p><b>Optional free bonus entries:</b> one (1) for being subscribed to Jackie's Substack, where a free subscription counts, one (1) for being in Jackie's Telegram group, and one (1) for each secret word announced free on one of Jackie's live shows during the entry period and typed in on the bracket page, up to {MAX_WORDS} words. The Substack and Telegram bonuses and each secret word can be used once per person during the whole giveaway, for an overall maximum of {6 + MAX_WORDS} entries per person. Everyone who has entered at least one round can claim bonus entries, whether they voted or not. Substack and Telegram bonus entries are based on your honest confirmation and may be checked and removed.</p>
            <p>Following, liking, or sharing on Instagram, TikTok, YouTube, or any other social media does not earn entries. Which songs you vote for does not affect your chances. Joining the email list does not affect your chances. Using multiple emails, fake identities, or automated tools will disqualify you. No entries are given for purchases, tips, song requests, paid subscriptions, memberships, or any other payment.</p>

            <h2 style={h2}>5. Prize</h2>
            <p>One (1) winner will receive one (1) {i.prize}, sent by email. The gift card is subject to its issuer's terms. The prize can't be exchanged for cash or transferred. If it becomes unavailable, Sponsor may substitute a prize of equal or greater value. The winner is responsible for any taxes.</p>

            <h2 style={h2}>6. Winner selection</h2>
            <p>The winner will be chosen at random from all eligible entries, {i.drawText}. Each entry is one chance to win. Odds depend on the number of eligible entries received.</p>

            <h2 style={h2}>7. Notification and claiming</h2>
            <p>The winner will be announced by first name and last initial on the show and on the bracket page, and contacted at the email they entered with. The winner must reply within 72 hours, or the prize may be forfeited and another winner drawn.</p>

            <h2 style={h2}>8. Privacy</h2>
            <p>Your name and email are used to run this giveaway and contact the winner. You are only added to Jackie's email list if you check that box yourself, and you can unsubscribe any time. Your email is never shown publicly or sold.</p>

            <h2 style={h2}>9. General</h2>
            <p>Sponsor may disqualify anyone who tampers with the giveaway or breaks these rules, and may cancel or change the giveaway if it can't run as planned. By entering, you agree to these rules and Sponsor's decisions, which are final. This giveaway is not sponsored, endorsed, or administered by, or associated with, Rumble, Badlands Media, Substack, Telegram, Instagram, TikTok, YouTube, or any social media platform, and by entering you release them from any responsibility for it.</p>

            <h2 style={h2}>10. Winner's name</h2>
            <p>To ask for the winner's name, contact Sponsor through jackieespada.com within 30 days after the drawing.</p>
          </>
        )}
      </div>
    </div>
  );
}
