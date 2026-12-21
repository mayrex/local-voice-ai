'use client';

import { useEffect, useRef } from 'react';

interface Memory {
  id: string;
  title: string;
  weight: number;
}

interface Props {
  entries: Memory[];
  onSelect: (id: string) => void;
}

export default function BlackHoleCanvas({ entries, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelect);
  const entriesRef = useRef(entries);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let app: import('pixi.js').Application | null = null;
    let destroyed = false;
    let onWheel: ((e: WheelEvent) => void) | null = null;
    let onPointerDown: ((e: MouseEvent) => void) | null = null;
    let onPointerMove: ((e: MouseEvent) => void) | null = null;
    let onPointerUp: (() => void) | null = null;
    let onResize: (() => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const run = async () => {
      const PIXI = await import('pixi.js');

      if (destroyed) return;

      app = new PIXI.Application();
      await app.init({
        width: container.clientWidth || window.innerWidth,
        height: container.clientHeight || window.innerHeight,
        background: 0x0a0a0f,
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      });

      if (destroyed) {
        app.destroy(true);
        return;
      }

      app.canvas.style.display = 'block'; // inline canvas left a baseline gap under it
      container.appendChild(app.canvas);
      // High-refresh monitors ran this at 120+ fps for a slow ambient scene.
      app.ticker.maxFPS = 60;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const stage = app.stage;
      const renderer = app.renderer;

      // --- Stage container for pan/zoom ---
      const world = new PIXI.Container();
      stage.addChild(world);

      const cx = () => renderer.width / 2;
      const cy = () => renderer.height / 2;

      // Camera state
      let scale = 1;
      let targetScale = 1;
      let panX = 0;
      let panY = 0;

      const updateWorldTransform = () => {
        world.scale.set(scale);
        world.x = cx() + panX;
        world.y = cy() + panY;
      };
      updateWorldTransform();

      // --- Particles ---
      const PARTICLE_COUNT = 150;
      interface Particle {
        g: import('pixi.js').Graphics;
        dx: number;
        dy: number;
      }
      const particles: Particle[] = [];

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const g = new PIXI.Graphics();
        const r = 1 + Math.random();
        const color = Math.random() > 0.5 ? 0xffffff : 0x8b5cf6;
        g.circle(0, 0, r);
        g.fill({ color, alpha: 0.6 + Math.random() * 0.4 });
        g.x = (Math.random() - 0.5) * renderer.width * 3;
        g.y = (Math.random() - 0.5) * renderer.height * 3;
        const speed = 0.1 + Math.random() * 0.3;
        const angle = Math.random() * Math.PI * 2;
        const dx = Math.cos(angle) * speed;
        const dy = Math.sin(angle) * speed;
        world.addChild(g);
        particles.push({ g, dx, dy });
      }

      // --- Center disk (black hole) ---
      const disk = new PIXI.Graphics();
      disk.circle(0, 0, 60);
      disk.fill({ color: 0x4c1d95 });
      disk.filters = [new PIXI.BlurFilter({ strength: 18 })];
      world.addChild(disk);

      // Inner core
      const core = new PIXI.Graphics();
      core.circle(0, 0, 25);
      core.fill({ color: 0x000000 });
      world.addChild(core);

      // --- Memory spheres ---
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));

      interface SphereEntry {
        id: string;
        title: string;
        weight: number;
        angle: number;
        baseR: number;
        angularSpeed: number;
        orbitRadius: number;
        g: import('pixi.js').Graphics;
        label: import('pixi.js').Text | null;
      }

      const spheres: SphereEntry[] = entriesRef.current.map((entry, i) => {
        const radius = 20 + (entry.weight - 1) * 10;
        const orbitRadius = 150 + i * 30;
        const angle = i * goldenAngle;
        const angularSpeed = 0.0003 + Math.random() * 0.0007;

        const g = new PIXI.Graphics();
        g.circle(0, 0, radius);
        g.fill({ color: 0xf97316 });
        g.eventMode = 'static';
        g.cursor = 'pointer';

        g.on('pointerover', () => {
          g.scale.set(1.2);
          if (!g.label) {
            const txt = new PIXI.Text({
              text: entry.title,
              style: {
                fontSize: 11,
                fill: 0xffffff,
                fontFamily: 'sans-serif',
              },
            });
            txt.x = radius + 5;
            txt.y = -8;
            g.addChild(txt);
            (se as SphereEntry).label = txt;
          }
        });

        g.on('pointerout', () => {
          g.scale.set(1.0);
          if ((se as SphereEntry).label) {
            g.removeChild((se as SphereEntry).label!);
            (se as SphereEntry).label = null;
          }
        });

        g.on('click', () => {
          onSelectRef.current(entry.id);
        });

        // Place on the orbit now: under reduced motion the ticker never moves it.
        g.x = orbitRadius * Math.cos(angle);
        g.y = orbitRadius * Math.sin(angle);
        world.addChild(g);

        const se: SphereEntry = {
          id: entry.id,
          title: entry.title,
          weight: entry.weight,
          angle,
          baseR: orbitRadius,
          angularSpeed,
          orbitRadius,
          g,
          label: null,
        };
        return se;
      });

      // --- Pan support ---
      let isPanning = false;
      let panStartX = 0;
      let panStartY = 0;
      let panStartWorldX = 0;
      let panStartWorldY = 0;

      onPointerDown = (e: MouseEvent) => {
        isPanning = true;
        panStartX = e.clientX;
        panStartY = e.clientY;
        panStartWorldX = panX;
        panStartWorldY = panY;
      };

      onPointerMove = (e: MouseEvent) => {
        if (!isPanning) return;
        panX = panStartWorldX + (e.clientX - panStartX);
        panY = panStartWorldY + (e.clientY - panStartY);
        updateWorldTransform();
      };

      onPointerUp = () => {
        isPanning = false;
      };

      onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        targetScale = Math.min(3, Math.max(0.3, targetScale * delta));
      };

      app.canvas.addEventListener('mousedown', onPointerDown);
      window.addEventListener('mousemove', onPointerMove);
      window.addEventListener('mouseup', onPointerUp);
      app.canvas.addEventListener('wheel', onWheel, { passive: false });

      // --- Resize ---
      // The canvas follows its box (sidebar width changes at lg), not just the window.
      onResize = () => {
        if (!app) return;
        app.renderer.resize(container.clientWidth, container.clientHeight);
        updateWorldTransform();
      };
      resizeObserver = new ResizeObserver(() => onResize?.());
      resizeObserver.observe(container);

      // --- Ticker ---
      let t = 0;
      app.ticker.add(() => {
        t++;

        // Lerp scale
        scale += (targetScale - scale) * 0.08;
        updateWorldTransform();

        // Reduced motion: still scene — zoom and hover keep working, nothing drifts or pulses.
        if (reduceMotion) return;

        // Animate particles
        const hw = renderer.width * 1.5;
        const hh = renderer.height * 1.5;
        for (const p of particles) {
          p.g.x += p.dx;
          p.g.y += p.dy;
          if (p.g.x > hw) p.g.x = -hw;
          if (p.g.x < -hw) p.g.x = hw;
          if (p.g.y > hh) p.g.y = -hh;
          if (p.g.y < -hh) p.g.y = hh;
        }

        // Pulse center disk
        const pulse = 1 + 0.05 * Math.sin(t * 0.03);
        disk.scale.set(pulse);

        // Orbit spheres
        for (const se of spheres) {
          se.angle += se.angularSpeed;
          se.g.x = se.orbitRadius * Math.cos(se.angle);
          se.g.y = se.orbitRadius * Math.sin(se.angle);
        }
      });
    };

    run();

    return () => {
      destroyed = true;
      if (app) {
        if (onWheel) app.canvas.removeEventListener('wheel', onWheel);
        if (onPointerDown) app.canvas.removeEventListener('mousedown', onPointerDown);
        if (onPointerMove) window.removeEventListener('mousemove', onPointerMove);
        if (onPointerUp) window.removeEventListener('mouseup', onPointerUp);
        resizeObserver?.disconnect();
        app.destroy(true);
        app = null;
      }
    };
    // We intentionally only run this once on mount (entries passed via ref)
  }, []);

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
}
