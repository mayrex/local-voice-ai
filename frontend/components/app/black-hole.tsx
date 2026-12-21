'use client';

import { useEffect, useRef } from 'react';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The story's black hole (2D canvas), shared by the home and the Universo dei Ricordi.
 * Fills its positioned parent. `running=false` stops the loop and leaves the last frame painted.
 */
export function BlackHole({ running = true }: { running?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current as HTMLCanvasElement;
    if (!ref.current || !running) return;
    const reduceMotion = prefersReducedMotion();

    const TAU = Math.PI * 2;
    const TILT = 0.36; // vertical compression simulates perspective

    function mkRng(seed: number) {
      let s = seed;
      return () => {
        s ^= s << 13;
        s ^= s >> 17;
        s ^= s << 5;
        return (s >>> 0) / 0x100000000;
      };
    }

    const R0 = mkRng(42);
    const SS = Array.from({ length: 70 }, () => ({
      x: R0(),
      y: R0(),
      r: 0.8 + R0() * 1.4,
      op: 0.2 + R0() * 0.5,
    }));
    const ST = Array.from({ length: 15 }, () => ({
      x: R0(),
      y: R0(),
      r: 1.5 + R0() * 1.5,
      op: 0.35 + R0() * 0.4,
      freq: (1 + Math.round(R0() * 3)) / 10,
      ph: R0() * TAU,
    }));

    function mkBoil(sv: number, R: number, n = 80): [number, number][] {
      const rr = mkRng(sv);
      return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * TAU;
        const d = (rr() - 0.5) * 2.5;
        return [Math.cos(a) * (R + d), Math.sin(a) * (R + d)] as [number, number];
      });
    }

    let boilPts: [number, number][][] = [];
    let boilR = 0;
    let dpr = 1;
    let rafId = 0;

    function resize() {
      // Backing store at device resolution (capped at 2x for fill-rate); drawing stays in CSS px.
      // Sized to the canvas box, not the window: /memories shows it beside the sidebar.
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      boilR = 0;
      // Resizing clears the canvas: a static (reduced-motion) frame must be repainted.
      if (reduceMotion) rafId = requestAnimationFrame(frame);
    }

    const ctx = canvas.getContext('2d')!;
    let t0 = 0;

    // The accretion disk: one tilted annulus, brightest at its inner edge, fading outwards.
    // Drawn in a vertically squashed space so circles become the disk's ellipses.
    // `half`: -1 = far half (above the centre line), 1 = near half (below it).
    const disk = (
      cx: number,
      cy: number,
      rIn: number,
      rOut: number,
      alpha: number,
      half: -1 | 1
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - rOut, half < 0 ? cy - rOut : cy, rOut * 2, rOut);
      ctx.clip();
      ctx.translate(cx, cy);
      ctx.scale(1, TILT);
      const g = ctx.createRadialGradient(0, 0, rIn, 0, 0, rOut);
      g.addColorStop(0, '#fdf4ff');
      g.addColorStop(0.12, '#f0abfc');
      g.addColorStop(0.38, '#c084fc');
      g.addColorStop(0.7, 'rgba(124, 58, 237, 0.75)');
      g.addColorStop(1, 'rgba(76, 29, 149, 0)');
      ctx.beginPath();
      ctx.arc(0, 0, rOut, 0, TAU);
      ctx.arc(0, 0, rIn, 0, TAU, true);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.fill();
      // Doppler beaming: the approaching (left) side is brighter.
      const d = ctx.createLinearGradient(-rOut, 0, rOut, 0);
      d.addColorStop(0.15, 'rgba(232, 121, 249, 0.3)');
      d.addColorStop(0.5, 'rgba(232, 121, 249, 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = d;
      ctx.fill();
      ctx.restore();
    };

    function frame(ts: number) {
      if (!t0) t0 = ts;
      const t = (ts - t0) / 1000;
      const W = canvas.width / dpr;
      const H = canvas.height / dpr;
      const sc = Math.min(W / 1920, H / 1080);
      const BHR = 150 * sc;
      const cx = Math.round(W / 2);
      const cy = Math.round(H / 2);
      const puls = 0.88 + 0.12 * Math.sin((TAU * t) / 8);
      const dOuter = BHR * 2.5;

      if (Math.abs(BHR - boilR) > 1) {
        boilR = BHR;
        boilPts = [mkBoil(11, BHR), mkBoil(37, BHR), mkBoil(73, BHR)];
      }
      const bp = boilPts[Math.floor(t * 12) % 3] ?? boilPts[0];

      // 1. Background
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);

      // 2. Stars
      for (const s of SS) {
        const sx = s.x * W;
        const sy = s.y * H;
        if (Math.hypot(sx - cx, sy - cy) < BHR + 15) continue;
        ctx.globalAlpha = s.op;
        ctx.fillStyle = '#e0d7ff';
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, TAU);
        ctx.fill();
      }
      for (const s of ST) {
        const sx = s.x * W;
        const sy = s.y * H;
        if (Math.hypot(sx - cx, sy - cy) < BHR + 20) continue;
        ctx.globalAlpha = s.op * (0.5 + 0.5 * Math.sin(TAU * s.freq * t + s.ph));
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 3. Outer glow: one soft radial haze (stacked flat circles read as hard rings)
      const glow = ctx.createRadialGradient(cx, cy, BHR, cx, cy, BHR + 260 * sc);
      glow.addColorStop(0, 'rgba(76, 29, 149, 0.45)');
      glow.addColorStop(0.4, 'rgba(46, 16, 101, 0.2)');
      glow.addColorStop(1, 'rgba(30, 10, 74, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, BHR + 260 * sc, 0, TAU);
      ctx.fill();

      // 4. Far half of the disk (the two halves share one gradient and alpha, and meet on a
      // whole-pixel line, so there is no seam where they join).
      const rIn = BHR * 1.15;
      disk(cx, cy, rIn, dOuter, 0.95 * puls, -1);

      // 5. Shadow: hides the far side of the disk behind it
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(cx, cy, BHR, 0, TAU);
      ctx.fill();
      if (bp) {
        ctx.strokeStyle = '#1a0030';
        ctx.lineWidth = 6 * sc;
        ctx.beginPath();
        ctx.moveTo(cx + bp[0][0], cy + bp[0][1]);
        for (let i = 1; i < bp.length; i++) ctx.lineTo(cx + bp[i][0], cy + bp[i][1]);
        ctx.closePath();
        ctx.stroke();
      }

      // 6. Lensed light: the far disk bent over the top of the shadow (and faintly under it),
      // plus a thin photon ring that circles the shadow.
      const lens = (a0: number, a1: number, alpha: number) => {
        const g = ctx.createRadialGradient(cx, cy, BHR, cx, cy, BHR * 1.3);
        g.addColorStop(0, `rgba(245, 225, 255, ${alpha})`);
        g.addColorStop(0.25, `rgba(217, 70, 239, ${alpha * 0.6})`);
        g.addColorStop(1, 'rgba(91, 33, 182, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, BHR * 1.3, a0, a1);
        ctx.arc(cx, cy, BHR, a1, a0, true);
        ctx.closePath();
        ctx.fill();
      };
      lens(Math.PI, TAU, 0.85 * puls);
      lens(0, Math.PI, 0.35 * puls);
      ctx.globalAlpha = 0.8 * puls;
      ctx.strokeStyle = '#f0d0ff';
      ctx.lineWidth = Math.max(1, 2 * sc);
      ctx.beginPath();
      ctx.arc(cx, cy, BHR * 1.02, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // 7. Near half of the disk passes in front of the shadow, the lensed band and the ring.
      disk(cx, cy, rIn, dOuter, 0.95 * puls, 1);

      // Reduced motion: one static frame, no pulsing/boiling loop.
      if (!reduceMotion) rafId = requestAnimationFrame(frame);
    }

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    if (!reduceMotion) rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [running]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
}
