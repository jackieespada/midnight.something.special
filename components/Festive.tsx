"use client";

import { useEffect, useRef } from "react";

// Shared Christmas decorations for the giveaway and the movie bracket.

export function FestiveFonts() {
  return (
    <style>{`@import url('https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&family=Poppins:wght@400;600;700;800&display=swap');`}</style>
  );
}

export function Snow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let w = 0, h = 0, raf = 0;
    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    const count = Math.min(140, Math.round((w * h) / 9000));
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 2.6 + 0.8,
      s: Math.random() * 0.8 + 0.35,
      drift: Math.random() * 0.6 - 0.3,
      phase: Math.random() * Math.PI * 2,
    }));
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,.85)";
      for (const f of flakes) {
        f.phase += 0.01;
        f.y += f.s;
        f.x += f.drift + Math.sin(f.phase) * 0.3;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        if (f.x > w + 5) f.x = -5;
        if (f.x < -5) f.x = w + 5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} aria-hidden style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0 }} />;
}

const BULB_COLORS = ["#e63946", "#f4c430", "#2ecc71", "#4dd9e8", "#ff7eb6"];
export function Lights() {
  return (
    <div aria-hidden style={{ position: "relative", height: 34, overflow: "hidden" }}>
      <style>{`@keyframes twinkle { 0%,100% { opacity: 1; filter: brightness(1.2); } 50% { opacity: .45; filter: brightness(.8); } }`}</style>
      <svg width="100%" height="34" preserveAspectRatio="none" viewBox="0 0 100 10" style={{ position: "absolute", top: 0 }}>
        <path d="M0,2 Q5,7 10,2 T20,2 T30,2 T40,2 T50,2 T60,2 T70,2 T80,2 T90,2 T100,2" stroke="#3a5a40" strokeWidth=".5" fill="none" />
      </svg>
      <div style={{ display: "flex", justifyContent: "space-around", position: "absolute", inset: 0, top: 9 }}>
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            style={{
              width: 10, height: 15, borderRadius: "50% 50% 50% 50% / 60% 60% 40% 40%",
              background: BULB_COLORS[i % BULB_COLORS.length],
              boxShadow: `0 0 12px ${BULB_COLORS[i % BULB_COLORS.length]}`,
              marginTop: i % 2 ? 4 : 0,
              animation: `twinkle ${1.4 + (i % 4) * 0.35}s ease-in-out infinite ${(i % 5) * 0.2}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

