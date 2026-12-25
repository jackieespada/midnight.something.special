"use client";

import { useEffect, useRef } from "react";

// Hearts that drift down like the Christmas snow (see Snow in Festive.tsx).
// Drawn as shapes, not the heart character, because iPhones turn that
// character into a red emoji no matter what color it's given.

export function heartPath() {
  // One unit wide, centered on 0,0.
  return new Path2D("M0 .45 C-.35 .18 -.5 0 -.5 -.18 C-.5 -.36 -.37 -.45 -.24 -.45 C-.13 -.45 -.04 -.38 0 -.28 C.04 -.38 .13 -.45 .24 -.45 C.37 -.45 .5 -.36 .5 -.18 C.5 0 .35 .18 0 .45 Z");
}

// Light colors only, so words stay easy to read when a heart passes behind them.
const COLORS = ["#ff6f91", "#ffffff", "#ff8fab", "#ffe98a", "#ff9db4", "#ffffff"];

export default function FallingHearts() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const heart = heartPath();
    let w = 0, h = 0, raf = 0, last = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    const count = Math.max(34, Math.min(90, Math.round((w * h) / 11000)));
    const hearts = Array.from({ length: count }, (_, i) => {
      const size = 9 + Math.random() * 17;
      return {
        x: Math.random() * w, y: Math.random() * h, size,
        speed: 26 + size * 1.6 + Math.random() * 18, // bigger hearts fall a little faster
        phase: Math.random() * Math.PI * 2, sway: 12 + Math.random() * 16,
        color: COLORS[i % COLORS.length],
      };
    });
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000);
      last = t;
      ctx.clearRect(0, 0, w, h);
      for (const f of hearts) {
        f.phase += dt * 1.1;
        f.y += f.speed * dt;
        if (f.y > h + 30) { f.y = -30; f.x = Math.random() * w; }
        ctx.save();
        ctx.translate(f.x + Math.sin(f.phase) * f.sway, f.y);
        ctx.rotate(Math.sin(f.phase) * 0.45);
        ctx.scale(f.size, f.size);
        ctx.fillStyle = f.color;
        ctx.fill(heart);
        ctx.restore();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} aria-hidden style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 0 }} />;
}
