import { NextResponse } from "next/server";
import Stripe from "stripe";
import { ShowId, getState, setState, MAX_QUEUE, MAX_PER_PERSON, PollResult, insertTippedRequest } from "./state";

export function makeId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function stateHandler(showId: ShowId) {
  return async function GET() {
    const state = await getState(showId);
    return NextResponse.json(state);
  };
}

export function requestHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const title = (body.title || "").toString().trim();
    const artist = (body.artist || "").toString().trim();
    const name = (body.name || "").toString().trim();
    const message = (body.message || "").toString().trim().slice(0, 200);
    const videoUrl = (body.videoUrl || "").toString().trim().slice(0, 500);
    const visitorId = (body.visitorId || "").toString().trim();

    if (!title || !artist) {
      return NextResponse.json({ error: "title and artist are required" }, { status: 400 });
    }

    const state = await getState(showId);

    if (state.requestsOpen === false) {
      return NextResponse.json(
        { error: "Requests are closed for tonight — but you can still tip to add your song!" },
        { status: 400 }
      );
    }

    if (state.queue.length >= MAX_QUEUE) {
      return NextResponse.json(
        { error: "Requests are full for tonight — but you can still tip to jump the line!" },
        { status: 400 }
      );
    }

    const freeLimit = state.freeLimit === 1 ? 1 : MAX_PER_PERSON;
    let round: number | undefined = undefined;

    if (visitorId) {
      const count = state.submitterCounts[visitorId] || 0;
      if (count >= freeLimit) {
        return NextResponse.json(
          {
            error: `You've already submitted ${freeLimit} free request${freeLimit === 1 ? "" : "s"} tonight — tip to add more!`,
          },
          { status: 400 }
        );
      }
      state.submitterCounts[visitorId] = count + 1;
      round = count + 1; // 1 = their first pick, 2 = their second pick
    }

    state.queue.push({
      id: makeId(),
      title,
      artist,
      name: name || undefined,
      message: message || undefined,
      videoUrl: videoUrl || undefined,
      ts: Date.now(),
      round,
    });
    await setState(showId, state);

    return NextResponse.json({ ok: true });
  };
}

export function manualAddHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const title = (body.title || "").toString().trim();
    const artist = (body.artist || "").toString().trim();
    const name = (body.name || "").toString().trim();
    const message = (body.message || "").toString().trim().slice(0, 200);
    const videoUrl = (body.videoUrl || "").toString().trim().slice(0, 500);
    // Optional: an amount they paid somewhere else (Rumble tip, Venmo, Cash App...).
    // It is shown on screen and sorts the request like a paid boost.
    const amount = Number(body.amount);
    const tipCents = Number.isFinite(amount) && amount > 0 ? Math.min(Math.round(amount * 100), 100000) : 0;

    if (!title || !artist) {
      return NextResponse.json({ error: "title and artist are required" }, { status: 400 });
    }

    const state = await getState(showId);

    if (!tipCents && state.queue.length >= MAX_QUEUE) {
      return NextResponse.json({ error: "Queue is at the cap already." }, { status: 400 });
    }

    const item = {
      id: makeId(),
      title,
      artist,
      name: name || undefined,
      message: message || undefined,
      videoUrl: videoUrl || undefined,
      ts: Date.now(),
      ...(tipCents ? { tipped: true, tipCents } : {}),
    };
    if (tipCents) state.queue = insertTippedRequest(state.queue, item);
    else state.queue.push(item);
    await setState(showId, state);

    return NextResponse.json({ ok: true });
  };
}

export function advanceHandler(showId: ShowId) {
  return async function POST() {
    const state = await getState(showId);

    // Normally we take whoever is at the top of the queue. When "first picks
    // first" is on, we take the first request that is NOT a second pick (tipped
    // requests and older untagged requests count as fine), and only fall back
    // to a second pick once there are no first picks left. The queue itself is
    // never reordered, so drag-and-drop order is untouched.
    let pullIndex = 0;
    if (state.firstPicksFirst) {
      const firstPickIndex = state.queue.findIndex((r) => r.tipped || !r.round || r.round < 2);
      if (firstPickIndex !== -1) pullIndex = firstPickIndex;
    }
    const next = state.queue.splice(pullIndex, 1)[0];

    if (!next) {
      return NextResponse.json({ error: "queue is empty" }, { status: 400 });
    }

    if (state.nowPlaying?.title) {
      state.history.push({
        title: state.nowPlaying.title,
        artist: state.nowPlaying.artist,
        name: state.nowPlaying.name,
        message: state.nowPlaying.message,
        videoUrl: state.nowPlaying.videoUrl,
        ts: Date.now(),
      });
    }

    state.lastPlayed = state.nowPlaying;
    state.nowPlaying = {
      title: next.title,
      artist: next.artist,
      name: next.name,
      message: next.message,
      videoUrl: next.videoUrl,
          vip: next.vip,
      founding: next.founding,
      tipCents: next.tipCents,
    };
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function nowPlayingHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const title = (body.title || "").toString().trim();
    const artist = (body.artist || "").toString().trim();

    const state = await getState(showId);
    state.nowPlaying = {
      title: title || state.nowPlaying.title,
      artist: artist || state.nowPlaying.artist,
    };
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function queueBoostHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const id = (body.id || "").toString();

    const state = await getState(showId);
    const index = state.queue.findIndex((r) => r.id === id);

    if (index === -1) {
      return NextResponse.json({ error: "That request isn't in the queue anymore." }, { status: 400 });
    }

    const [item] = state.queue.splice(index, 1);
    item.tipped = true;
    if (!item.tipCents) item.tipCents = 0;
    state.queue.unshift(item);

    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function queueDeleteHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const id = (body.id || "").toString();

    const state = await getState(showId);
    const index = state.queue.findIndex((r) => r.id === id);

    if (index === -1) {
      return NextResponse.json({ error: "That request isn't in the queue anymore." }, { status: 400 });
    }

    state.queue.splice(index, 1);
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function queueEditHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const id = (body.id || "").toString();
    const title = (body.title || "").toString().trim();
    const artist = (body.artist || "").toString().trim();
    const name = (body.name || "").toString().trim();
    const message = (body.message || "").toString().trim().slice(0, 200);
    const videoUrl = (body.videoUrl || "").toString().trim().slice(0, 500);

    const state = await getState(showId);
    const index = state.queue.findIndex((r) => r.id === id);

    if (index === -1) {
      return NextResponse.json({ error: "That request isn't in the queue anymore." }, { status: 400 });
    }
    if (!title || !artist) {
      return NextResponse.json({ error: "title and artist are required" }, { status: 400 });
    }

    const existing = state.queue[index];
    state.queue[index] = {
      ...existing,
      title,
      artist,
      name: name || undefined,
      message: message || undefined,
      videoUrl: videoUrl || undefined,
    };

    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function queueReorderHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const order = body.order;

    if (!Array.isArray(order)) {
      return NextResponse.json({ error: "order must be an array of ids" }, { status: 400 });
    }

    const state = await getState(showId);
    const byId = new Map(state.queue.map((r) => [r.id, r]));
    const reordered: typeof state.queue = [];

    for (const id of order) {
      const item = byId.get(id);
      if (item) {
        reordered.push(item);
        byId.delete(id);
      }
    }
    for (const item of byId.values()) {
      reordered.push(item);
    }

    state.queue = reordered;
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function newEpisodeHandler(showId: ShowId) {
  return async function POST() {
    const state = await getState(showId);

    if (state.history.length > 0) {
      const date = new Date().toISOString().slice(0, 10);
      state.episodes.unshift({ date, songs: state.history, theme: state.theme || undefined });
    }

    state.history = [];
    state.submitterCounts = {};
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function themeHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const theme = (body.theme || "").toString().trim().slice(0, 120);

    const state = await getState(showId);
    state.theme = theme;
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

// DJ toggles requests open/closed for the night. Manual override — separate
// from the automatic 20-song cap, since the pending queue count naturally
// shrinks as songs play even after the DJ has already decided the lineup
// for the night is set.
export function requestsOpenHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const open = Boolean(body.open);

    const state = await getState(showId);
    state.requestsOpen = open;
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

// DJ settings for how free requests work tonight: how many free requests each
// person gets (1 or 2), and whether "Pull next" plays first picks before
// second picks. Both are per show and survive "Start new episode".
export function requestSettingsHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const state = await getState(showId);

    if (body.freeLimit !== undefined) {
      state.freeLimit = Number(body.freeLimit) >= 2 ? 2 : 1;
    }
    if (body.firstPicksFirst !== undefined) {
      state.firstPicksFirst = Boolean(body.firstPicksFirst);
    }

    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

// Jackie's message to visitors, shown at the top of the request page.
export function announcementHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const state = await getState(showId);
    const text = String(body.text || "").trim().slice(0, 500);
    state.announcement = text || undefined;
    await setState(showId, state);
    return NextResponse.json({ ok: true, state });
  };
}

function tallyPoll(poll: { question: string; options: string[]; votes: Record<string, string> }): PollResult {
  const counts: Record<string, number> = {};
  for (const opt of poll.options) counts[opt] = 0;
  Object.values(poll.votes).forEach((opt) => {
    if (counts[opt] !== undefined) counts[opt] += 1;
  });
  return {
    question: poll.question,
    options: poll.options,
    counts,
    date: new Date().toISOString().slice(0, 10),
  };
}

export function pollSetHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const question = (body.question || "").toString().trim().slice(0, 200);
    const options = Array.isArray(body.options)
      ? body.options
          .map((o: unknown) => (o || "").toString().trim().slice(0, 80))
          .filter((o: string) => o.length > 0)
      : [];

    if (!question || options.length < 2) {
      return NextResponse.json({ error: "Add a question and at least 2 options." }, { status: 400 });
    }

    const state = await getState(showId);
    if (!state.pollHistory) state.pollHistory = [];
    if (state.poll) {
      state.pollHistory.unshift(tallyPoll(state.poll));
    }
    state.poll = { question, options, votes: {} };
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function pollVoteHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const option = (body.option || "").toString().trim();
    const visitorId = (body.visitorId || "").toString().trim();

    if (!option || !visitorId) {
      return NextResponse.json({ error: "Missing option or visitor id." }, { status: 400 });
    }

    const state = await getState(showId);
    if (!state.poll || !state.poll.options.includes(option)) {
      return NextResponse.json({ error: "That poll or option no longer exists." }, { status: 400 });
    }

    state.poll.votes[visitorId] = option;
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function pollClearHandler(showId: ShowId) {
  return async function POST() {
    const state = await getState(showId);
    if (!state.pollHistory) state.pollHistory = [];
    if (state.poll) {
      state.pollHistory.unshift(tallyPoll(state.poll));
    }
    state.poll = undefined;
    await setState(showId, state);

    return NextResponse.json({ ok: true, state });
  };
}

export function tipCheckoutHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      return NextResponse.json({ error: "Stripe is not configured yet." }, { status: 500 });
    }
    const stripe = new Stripe(secretKey);

    const body = await req.json();
    const title = (body.title || "").toString().trim();
    const artist = (body.artist || "").toString().trim();
    const name = (body.name || "").toString().trim();
    const message = (body.message || "").toString().trim().slice(0, 200);
    const videoUrl = (body.videoUrl || "").toString().trim().slice(0, 500);
    const amount = Number(body.amount);
    const topUpId = (body.topUpId || "").toString().trim();

    if (!title || !artist) {
      return NextResponse.json({ error: "title and artist are required" }, { status: 400 });
    }
    if (!amount || amount < 1) {
      return NextResponse.json({ error: "Enter a tip amount of at least $1." }, { status: 400 });
    }

    const origin = req.headers.get("origin") || `https://${req.headers.get("host")}`;
    const amountCents = Math.round(amount * 100);
    const requestPath = showId === "hooks-harmony" ? "/hooks-harmony/request" : "/request";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: { name: `Bump: ${title} — ${artist}` },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      metadata: { show: showId, title, artist, name, message, videoUrl, tipCents: String(amountCents), topUpId },
      success_url: `${origin}${requestPath}?tipped=1`,
      cancel_url: `${origin}${requestPath}?cancelled=1`,
    });

    return NextResponse.json({ url: session.url });
  };
}

// DJ-only: fix an archived setlist (titles, requesters, video links, remove
// songs) and choose whether it shows on the public setlist page.
export function episodeEditHandler(showId: ShowId) {
  return async function POST(req: Request) {
    const body = await req.json();
    const state = await getState(showId);
    // One-time bulk import of past setlists (e.g. from YouTube playlists).
    if (Array.isArray(body.importEpisodes)) {
      const clip = (x: unknown, n: number) => String(x || "").trim().slice(0, n) || undefined;
      let added = 0;
      for (const e of body.importEpisodes.slice(0, 200)) {
        if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.date)) || !Array.isArray(e.songs)) continue;
        state.episodes.push({
          date: String(e.date),
          theme: clip(e.theme, 120),
          episodeUrl: clip(e.episodeUrl, 500),
          songs: e.songs.slice(0, 200).map((x: any, i: number) => ({
            title: clip(x.title, 200) || "",
            artist: clip(x.artist, 200) || "",
            name: clip(x.name, 60),
            videoUrl: clip(x.videoUrl, 500),
            ts: i,
          })),
        });
        added++;
      }
      state.episodes.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      await setState(showId, state);
      return NextResponse.json({ ok: true, added });
    }
    const index = Number(body.index);
    const ep = state.episodes[index];
    if (!ep || ep.date !== body.date) {
      return NextResponse.json({ error: "That setlist changed. Refresh and try again." }, { status: 409 });
    }
    if (body.delete === true) {
      state.episodes.splice(index, 1);
      await setState(showId, state);
      return NextResponse.json({ ok: true, state });
    }
    if (Array.isArray(body.songs)) {
      ep.songs = body.songs
        .map((x: any) => ({
          title: String(x.title || "").trim().slice(0, 200),
          artist: String(x.artist || "").trim().slice(0, 200),
          name: String(x.name || "").trim().slice(0, 60) || undefined,
          videoUrl: String(x.videoUrl || "").trim().slice(0, 500) || undefined,
          message: x.message ? String(x.message).slice(0, 200) : undefined,
          ts: Number(x.ts) || Date.now(),
        }))
        .filter((x: any) => x.title || x.artist);
    }
    if (typeof body.published === "boolean") ep.published = body.published;
    if (typeof body.theme === "string") ep.theme = body.theme.trim().slice(0, 120) || undefined;
    if (typeof body.episodeUrl === "string") ep.episodeUrl = body.episodeUrl.trim().slice(0, 500) || undefined;
    if (typeof body.newDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.newDate)) {
      ep.date = body.newDate;
      state.episodes.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    }
    await setState(showId, state);
    return NextResponse.json({ ok: true, state });
  };
}
