import { gsap } from 'gsap';
import * as THREE from 'three';
import type { LETTER } from '@/components/app/letter-text';
import { colorMap, createTableRoom, hash, wrap } from '@/components/app/table-room';

/**
 * The letter on the album's table. A handful of numbers from 0 to 1 (flip, flap, slide, hold,
 * top, bottom, fan) describe it completely and one timeline moves them: closing the letter is
 * the same timeline played backwards.
 */

const ENV = { w: 1.9, h: 1.3, flap: 0.8 };
const PAPER_W = 1.7;
const PAGE_PX = 1000; // texture pixels per unit of paper
const ELEVATION = THREE.MathUtils.degToRad(63);
const INK = '#1b2a5c';
const IVORY = '#efe6d3';
const SHEET = '#f6f2e8';

export interface LetterTable {
  /** What is written on each sheet, for screen readers. */
  pages: string[];
  open(): Promise<void>;
  close(): Promise<void>;
  page(index: number): void;
  /** Turns the lamp down over the closed letter. */
  dim(to: number, seconds: number): void;
  dispose(): void;
}

function paint(w: number, h: number, px: number, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * px);
  canvas.height = Math.round(h * px);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Fibres in the paper
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = hash(i) > 0.5 ? 'rgba(255, 255, 255, 0.09)' : 'rgba(96, 72, 40, 0.05)';
    const s = px * 0.004;
    ctx.fillRect(hash(i + 0.3) * canvas.width, hash(i + 0.7) * canvas.height, s * 3 * hash(i), s);
  }
  return { canvas, ctx };
}

/** Writes the letter as large as `sheets` pages allow, each starting with a new sentence. */
function drawPages(
  text: typeof LETTER,
  w: number,
  h: number,
  font: string,
  sheets: number,
  size = 150
): { canvas: HTMLCanvasElement; text: string }[] {
  const px = PAGE_PX;
  const margin = 0.1 * w * px;
  const width = w * px - 2 * margin;
  const lead = size * 0.9;
  const room = Math.floor((h * px - 1.8 * margin) / lead);
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = `${size}px ${font}`;

  const sentences = text.body.split(/(?<=[.?!)])\s+(?=[A-ZÈ])/);
  const fill = (limit: number) => {
    const pages: string[][] = [];
    let words = '';
    let used = 1.6; // the greeting
    for (const sentence of sentences) {
      const next = words ? `${words} ${sentence}` : sentence;
      if (words && wrap(probe, next, width).length + used > limit) {
        pages.push(wrap(probe, words, width));
        words = sentence;
        used = 0;
      } else words = next;
    }
    const last = wrap(probe, words, width);
    if (last.length + used + 3.4 > room) pages.push(last, []);
    else pages.push(last);
    return pages;
  };
  // The same number of sheets, but evenly written instead of a nearly empty last one.
  const count = fill(room).length;
  if (count > sheets && size > 60) return drawPages(text, w, h, font, sheets, size - 2);
  let limit = room;
  while (limit > 6 && fill(limit - 1).length === count) limit--;
  const pages = fill(limit);

  return pages.map((lines, n) => {
    const { canvas, ctx } = paint(w, h, px, SHEET);
    // The two folds, pressed into the paper
    for (const y of [canvas.height / 3, (canvas.height * 2) / 3]) {
      const g = ctx.createLinearGradient(0, y - 26, 0, y + 26);
      g.addColorStop(0, 'rgba(90, 70, 45, 0)');
      g.addColorStop(0.48, 'rgba(90, 70, 45, 0.12)');
      g.addColorStop(0.52, 'rgba(255, 255, 255, 0.4)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y - 26, canvas.width, 52);
    }
    ctx.fillStyle = INK;
    ctx.textBaseline = 'alphabetic';
    let y = margin + size * 0.55;
    const write = (line: string, x: number, scale = 1) => {
      const k = hash(n * 50 + y);
      ctx.save();
      ctx.translate(x + (k - 0.5) * size * 0.12, y + (hash(k * 99) - 0.5) * size * 0.05);
      ctx.rotate((k - 0.5) * 0.006);
      ctx.font = `${size * scale}px ${font}`;
      ctx.fillText(line, 0, 0);
      ctx.restore();
    };
    if (n === 0) {
      write(text.greeting, margin, 1.25);
      y += lead * 1.6;
    }
    for (const line of lines) {
      write(line, margin);
      y += lead;
    }
    const said = [lines.join(' ')];
    if (n === 0) said.unshift(text.greeting);
    if (n === pages.length - 1) {
      y += lead * 0.7;
      ctx.textAlign = 'right';
      write(text.closing[0], canvas.width - margin * 1.2);
      y += lead * 1.3;
      write(text.closing[1], canvas.width - margin * 1.6, 1.6);
      said.push(...text.closing);
    }
    return { canvas, text: said.join(' ') };
  });
}

function drawAddress(font: string) {
  const px = 760;
  const { canvas, ctx } = paint(ENV.w, ENV.h, px, IVORY);
  const { width: w, height: h } = canvas;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = `${0.36 * px}px ${font}`;
  ctx.save();
  ctx.translate(w * 0.46, h * 0.66);
  ctx.rotate(-0.035);
  ctx.fillText('Per Annalisa', 0, 0);
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, h * 0.075);
  ctx.bezierCurveTo(-w * 0.1, h * 0.04, w * 0.12, h * 0.1, w * 0.31, h * 0.05);
  ctx.strokeStyle = INK;
  ctx.lineWidth = px * 0.007;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // The stamp: the black hole of the story, with its perforated edge
  const sw = 0.29 * px;
  const sh = 0.35 * px;
  ctx.save();
  ctx.translate(w - sw - 0.1 * px, 0.1 * px);
  ctx.rotate(0.03);
  ctx.fillStyle = '#fffdf7';
  ctx.shadowColor = 'rgba(60, 40, 20, 0.35)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;
  ctx.fillRect(0, 0, sw, sh);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = IVORY;
  const hole = sw / 22;
  for (let i = 0; i <= 10; i++)
    for (const [x, y] of [
      [(i / 10) * sw, 0],
      [(i / 10) * sw, sh],
      [0, (i / 10) * sh],
      [sw, (i / 10) * sh],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, hole * 0.62, 0, 7);
      ctx.fill();
    }
  const m = sw * 0.11;
  ctx.fillStyle = '#0a0512';
  ctx.fillRect(m, m, sw - 2 * m, sh - 2 * m);
  const cy = sh * 0.46;
  const r = sw * 0.17;
  const glow = ctx.createRadialGradient(sw / 2, cy, r, sw / 2, cy, r * 2.1);
  glow.addColorStop(0, 'rgba(217, 70, 239, 0.8)');
  glow.addColorStop(1, 'rgba(91, 33, 182, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(m, m, sw - 2 * m, sh - 2 * m);
  ctx.fillStyle = '#0a0512';
  ctx.strokeStyle = '#f5e1ff';
  ctx.lineWidth = px * 0.006;
  ctx.beginPath();
  ctx.arc(sw / 2, cy, r, 0, 7);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(sw / 2, cy, r * 1.75, r * 0.42, 0, -0.15, Math.PI + 0.15);
  ctx.stroke();
  ctx.fillStyle = '#ede9fe';
  ctx.font = `600 ${sw * 0.13}px sans-serif`;
  ctx.fillText('JARVIS', sw / 2, sh - m * 1.7);
  ctx.restore();

  // Postmark, half on the stamp
  ctx.save();
  ctx.translate(w - sw - 0.17 * px, 0.36 * px);
  ctx.rotate(-0.22);
  ctx.strokeStyle = ctx.fillStyle = 'rgba(40, 30, 40, 0.62)';
  ctx.lineWidth = px * 0.006;
  for (const radius of [0.135, 0.09]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * px, 0, 7);
    ctx.stroke();
  }
  ctx.font = `600 ${0.042 * px}px sans-serif`;
  ctx.fillText('22 DIC', 0, 0);
  ctx.fillText('2026', 0, 0.044 * px);
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(-0.15 * px, i * 0.042 * px);
    for (let x = 0; x < 6; x++)
      ctx.quadraticCurveTo(
        (-0.18 - x * 0.06) * px,
        (i * 0.042 + (x % 2 ? 0.014 : -0.014)) * px,
        (-0.21 - x * 0.06) * px,
        i * 0.042 * px
      );
    ctx.stroke();
  }
  ctx.restore();
  return canvas;
}

function drawLiner() {
  const px = 420;
  const { canvas, ctx } = paint(ENV.w, ENV.h, px, '#2a1052');
  for (let i = 0; i < 260; i++) {
    ctx.globalAlpha = 0.25 + 0.6 * hash(i + 4);
    ctx.fillStyle = hash(i + 9) > 0.8 ? '#f0abfc' : '#ddd6fe';
    ctx.beginPath();
    ctx.arc(hash(i) * canvas.width, hash(i + 2) * canvas.height, 0.8 + 2 * hash(i + 6), 0, 7);
    ctx.fill();
  }
  return canvas;
}

/** The three folded sides of the pocket: only their edges are drawn, the light does the rest. */
function drawPocket() {
  const px = 560;
  const { canvas, ctx } = paint(ENV.w, ENV.h, px, IVORY);
  const { width: w, height: h } = canvas;
  const edge = (points: [number, number][], blur: number, alpha: number) => {
    ctx.strokeStyle = `rgba(92, 66, 36, ${alpha})`;
    ctx.lineWidth = blur;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x * w, y * h));
    ctx.stroke();
  };
  const bottom: [number, number][] = [
    [0, 1],
    [0.45, 0.5],
    [0.55, 0.5],
    [1, 1],
  ];
  for (let i = 5; i > 0; i--) edge(bottom, i * 4, 0.045);
  edge(bottom, 2, 0.5);
  // The cut the letter comes out of
  const cut: [number, number][] = [
    [0, 0],
    [0.5, 0.62 / ENV.h],
    [1, 0],
  ];
  for (let i = 6; i > 0; i--) edge(cut, i * 5, 0.05);
  return canvas;
}

function drawSealRelief() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#555';
  ctx.fillRect(0, 0, 512, 512);
  ctx.filter = 'blur(3px)';
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(256, 256, 214, 0, 7);
  ctx.stroke();
  ctx.font = '700 300px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A', 256, 268);
  return canvas;
}

export function createLetterTable(opts: {
  canvas: HTMLCanvasElement;
  letter: typeof LETTER;
  /** CSS font-family of the handwriting, already loaded. */
  font: string;
  reduceMotion: boolean;
  /** She touched the closed envelope. */
  onPick(): void;
}): LetterTable {
  const { canvas, font, reduceMotion } = opts;
  const stage = createTableRoom(canvas);
  const { renderer, scene, camera, sun, table, veil, anisotropy } = stage;
  // Closer to the wood than the album: the same picture on a smaller table stays sharp.
  table.scale.setScalar(0.62);
  const lamp = sun.intensity;

  // ── Envelope ───────────────────────────────────────────────────────────────
  const envelope = new THREE.Group();
  scene.add(envelope);
  const paperMat = (map: HTMLCanvasElement, side: THREE.Side = THREE.FrontSide) =>
    new THREE.MeshStandardMaterial({
      map: colorMap(map, anisotropy),
      roughness: 0.82,
      side,
      shadowSide: THREE.DoubleSide,
    });
  const part = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    casts = true
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = casts;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const front = part(envelope, new THREE.PlaneGeometry(ENV.w, ENV.h), paperMat(drawAddress(font)));
  front.rotation.x = Math.PI;
  const linerCanvas = drawLiner();
  part(envelope, new THREE.PlaneGeometry(ENV.w, ENV.h), paperMat(linerCanvas), false).position.z =
    0.002;

  // The pocket: a sheet cut in a wide V at the top and slightly swollen by the letter inside.
  const pocketGeo = new THREE.PlaneGeometry(ENV.w, ENV.h, 40, 24);
  {
    const pos = pocketGeo.attributes.position as THREE.BufferAttribute;
    const uv = pocketGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.abs(pos.getX(i)) / (ENV.w / 2);
      const v = pos.getY(i) / ENV.h + 0.5;
      const top = ENV.h - (1 - u) * 0.62;
      const y = v * top;
      pos.setY(i, y - ENV.h / 2);
      pos.setZ(i, 0.014 + 0.02 * (1 - u ** 6) * Math.min(1, (y / ENV.h) * 5));
      uv.setY(i, y / ENV.h);
    }
    pocketGeo.computeVertexNormals();
  }
  const pocketMat = paperMat(drawPocket());
  part(envelope, pocketGeo, pocketMat);
  part(
    envelope,
    pocketGeo,
    new THREE.MeshStandardMaterial({ color: '#d9ceb8', roughness: 0.9, side: THREE.BackSide }),
    false
  );

  const flap = new THREE.Group();
  flap.position.set(0, ENV.h / 2, 0.006);
  envelope.add(flap);
  {
    const s = new THREE.Shape();
    s.moveTo(-ENV.w / 2, 0);
    s.lineTo(-0.16, -ENV.flap + 0.1);
    s.quadraticCurveTo(0, -ENV.flap - 0.03, 0.16, -ENV.flap + 0.1);
    s.lineTo(ENV.w / 2, 0);
    const geo = new THREE.ShapeGeometry(s, 16);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++)
      uv.setXY(i, pos.getX(i) / ENV.w + 0.5, 1 + pos.getY(i) / ENV.h);
    part(flap, geo, paperMat(paint(ENV.w, ENV.h, 420, '#ebe1cc').canvas));
    part(flap, geo, paperMat(linerCanvas, THREE.BackSide), false).position.z = -0.001;
  }
  // Wax seal, stuck to the tip of the flap: it comes away with it.
  const seal = new THREE.Group();
  seal.position.set(0, -ENV.flap + 0.13, 0.016);
  flap.add(seal);
  {
    const s = new THREE.Shape();
    const drops = 72;
    for (let i = 0; i < drops; i++) {
      const a = (i / drops) * Math.PI * 2;
      const r =
        0.172 + 0.011 * Math.sin(a * 5 + 1) + 0.008 * Math.sin(a * 9) + 0.007 * Math.sin(a * 3);
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const wax = new THREE.MeshStandardMaterial({ color: '#4c1690', roughness: 0.34 });
    part(
      seal,
      new THREE.ExtrudeGeometry(s, {
        depth: 0.008,
        bevelThickness: 0.014,
        bevelSize: 0.014,
        bevelSegments: 5,
      }),
      wax
    );
    const relief = new THREE.CanvasTexture(drawSealRelief());
    relief.anisotropy = anisotropy;
    part(
      seal,
      new THREE.CircleGeometry(0.142, 48),
      new THREE.MeshStandardMaterial({
        color: '#5b21b6',
        roughness: 0.36,
        bumpMap: relief,
        bumpScale: 5,
      }),
      false
    ).position.z = 0.0225;
  }

  // ── Letter ─────────────────────────────────────────────────────────────────
  // On a phone held upright the sheet is taller and written larger, on one page more.
  const upright = canvas.clientWidth < canvas.clientHeight * 0.8;
  const PAPER_H = upright ? 2.95 : 2.2;
  const drawn = drawPages(opts.letter, PAPER_W, PAPER_H, font, upright ? 5 : 4);
  const total = drawn.length;
  const ROWS = 30;
  const COLS = 10;
  const sheet = new THREE.PlaneGeometry(PAPER_W, PAPER_H, COLS, ROWS); // one shape for every page
  const flat = Float32Array.from(sheet.attributes.position.array);
  const blank = new THREE.MeshStandardMaterial({
    color: '#f7f4ec',
    roughness: 0.9,
    side: THREE.BackSide,
    transparent: true,
    emissive: '#f7f4ec',
    emissiveIntensity: 0,
  });
  const pages = drawn.map(({ canvas: c }, i) => {
    const map = colorMap(c, anisotropy);
    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: 0.85,
      transparent: true, // drawn after the veil, which would darken it on its way up
      shadowSide: THREE.DoubleSide,
    });
    const group = new THREE.Group();
    scene.add(group);
    part(group, sheet, mat).renderOrder = 2;
    part(group, sheet, blank, false).renderOrder = 2;
    group.visible = false;
    return { group, mat, behind: 0, tilt: (hash(i + 31) - 0.5) * 0.05 };
  });
  veil.renderOrder = 1;
  veil.material.depthTest = false;

  /** Folds the sheet in three; 1 = open, 0 = folded towards her. */
  let folded = '';
  function fold(top: number, bottom: number) {
    const key = `${top}|${bottom}`;
    if (key === folded) return;
    folded = key;
    const pos = sheet.attributes.position as THREE.BufferAttribute;
    const third = PAPER_H / 6;
    // Even open, the paper remembers its folds.
    const up = Math.PI * (1 - top) + 0.07 * top;
    const down = Math.PI * (1 - bottom) + 0.07 * bottom;
    for (let i = 0; i < pos.count; i++) {
      const x = flat[i * 3];
      let y = flat[i * 3 + 1];
      let z = 0;
      if (y > third) {
        const d = y - third;
        y = third + d * Math.cos(up);
        z = d * Math.sin(up) + 0.003 * (1 - top);
      } else if (y < -third) {
        const d = -third - y;
        y = -third - d * Math.cos(down);
        z = d * Math.sin(down) + 0.006 * (1 - bottom);
      }
      pos.setXYZ(i, x, y, z + 0.035 * (x / PAPER_W) ** 2 * Math.min(top, bottom));
    }
    pos.needsUpdate = true;
    sheet.computeVertexNormals();
    sheet.computeBoundingSphere();
  }

  // ── Movement ───────────────────────────────────────────────────────────────
  const at = { drop: 1, lift: 0, flip: 1, flap: 0, slide: 0, hold: 0, top: 0, bottom: 0, fan: 0 };
  let current = 0;
  const story = gsap
    .timeline({ paused: true, defaults: { ease: 'power2.inOut' } })
    .to(at, { flip: 0, duration: 1.15 }, 0)
    .to(at, { flap: 1, duration: 1 }, 1.3)
    .to(at, { slide: 1, duration: 1.1 }, 2.05)
    .to(at, { hold: 1, duration: 1.35, ease: 'power3.inOut' }, 3.12)
    .to(at, { top: 1, duration: 0.85 }, 3.6)
    .to(at, { bottom: 1, duration: 0.85 }, 4)
    .to(at, { fan: 1, duration: 0.45, ease: 'power2.out' }, 4.85);
  const play = (forward: boolean) => {
    hover(false);
    gsap.to(at, { lift: 0, duration: 0.3 });
    if (reduceMotion) {
      story.progress(forward ? 1 : 0);
      return Promise.resolve();
    }
    return new Promise<void>((done) => {
      story.eventCallback(forward ? 'onComplete' : 'onReverseComplete', () => done());
      if (forward) story.timeScale(1).play();
      else story.timeScale(1.2).reverse();
    });
  };

  const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  const from = new THREE.Vector3();
  const held = new THREE.Vector3();
  const heldTurn = new THREE.Quaternion();
  const mouse = new THREE.Vector2();
  const lean = new THREE.Vector2();
  const HALF = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

  function pose() {
    const { drop, flip, hold, slide } = at;
    // Slides in from her side of the table, like the photos.
    const t = 1 - drop;
    const fall = Math.min(t / 0.62, 1);
    const run = Math.pow(1 - t, 2.4);
    envelope.position.set(
      0.7 * run,
      0.012 +
        0.075 * flip +
        0.72 * Math.sin(Math.PI * flip) +
        2.4 * (1 - fall * fall) +
        0.13 * at.lift,
      4.6 * run + 0.35 * hold
    );
    envelope.quaternion.copy(FLAT);
    envelope.quaternion.multiply(q.setFromAxisAngle(Z, 0.045 + run * 1.1));
    envelope.quaternion.multiply(
      q.setFromAxisAngle(X, (1 - fall) * 0.9 + 0.07 * at.lift + Math.PI * flip)
    );
    envelope.updateMatrixWorld();
    flap.rotation.x = -0.045 - (Math.PI - 0.045 - 0.06) * at.flap;

    fold(at.top, at.bottom);
    const open = at.top === 1 && at.bottom === 1;
    const away = Math.max(PAPER_H / (2 * HALF * 0.86), PAPER_W / (2 * HALF * camera.aspect * 0.93));
    // It comes out climbing a little, over the open flap.
    const climb = 0.11 * slide;
    pages.forEach((p, i) => {
      const { behind } = p;
      const first = i === current;
      p.group.visible = at.flap > 0.35 && (first || open);
      if (!p.group.visible) return;
      const depth = behind < 0.5 ? Math.max(0, i - current) : total - current + i;
      from.set(
        0,
        -ENV.h / 2 + 0.06 + PAPER_H / 6 + slide * 1.32,
        0.005 + (PAPER_H / 6) * Math.sin(climb)
      );
      from.applyMatrix4(envelope.matrixWorld);
      const swing = Math.sin(Math.PI * behind);
      held.set(
        swing * PAPER_W * 1.12 + p.tilt * 0.5 * at.fan,
        away * HALF * 0.035,
        -away - depth * 0.02 + swing * 0.12 * (behind < 0.5 ? 1 : -1)
      );
      held.applyMatrix4(camera.matrixWorld);
      heldTurn.copy(camera.quaternion);
      heldTurn.multiply(q.setFromAxisAngle(Y, lean.x * 0.12 - swing * 0.45));
      heldTurn.multiply(q.setFromAxisAngle(X, -lean.y * 0.09));
      heldTurn.multiply(
        q.setFromAxisAngle(Z, (depth ? p.tilt : p.tilt * 0.15) * at.fan - swing * 0.12)
      );
      p.group.position.copy(from).lerp(held, hold);
      p.group.quaternion.copy(envelope.quaternion).multiply(q.setFromAxisAngle(X, climb));
      p.group.quaternion.slerp(heldTurn, hold);
      // In her hands the sheet shows its own colours, whatever the lamp does.
      p.mat.emissiveIntensity = hold * (depth && !swing ? 0.5 : 0.7);
      p.mat.color.setScalar(1 - hold * 0.62);
    });
    blank.emissiveIntensity = hold * 0.55;
    blank.color.set('#f7f4ec').multiplyScalar(1 - hold * 0.6);
    veil.visible = hold > 0;
    veil.material.opacity = hold * 0.7;
    veil.position.z = -2;
  }

  let distance = 6;
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    distance = Math.max(5.4, ENV.w / (0.74 * 2 * HALF * camera.aspect));
  }

  // ── Pointer ────────────────────────────────────────────────────────────────
  const ray = new THREE.Raycaster();
  let over = false;
  const touches = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    if (at.drop || story.progress() > 0 || e.target !== canvas) return false;
    ray.setFromCamera(mouse, camera);
    return ray.intersectObject(envelope, true).length > 0;
  };
  function hover(on: boolean) {
    canvas.style.cursor = on ? 'pointer' : '';
    if (on === over) return;
    over = on;
    if (!reduceMotion)
      gsap.to(at, { lift: on ? 1 : 0, duration: 0.4, ease: 'power2.out', overwrite: 'auto' });
  }
  const onMove = (e: PointerEvent) => hover(touches(e));
  const onClick = (e: MouseEvent) => touches(e) && opts.onPick();
  window.addEventListener('pointermove', onMove);
  canvas.addEventListener('click', onClick);

  let last = 0;
  function tick(now: number) {
    const dt = Math.min(now - last, 100);
    last = now;
    if (!reduceMotion) lean.lerp(mouse, 1 - Math.exp(-dt / 160));
    // Out of the way of the open flap while the letter comes out.
    const z = 0.12 - 0.3 * at.flap * (1 - at.hold);
    camera.position.set(
      lean.x * 0.25,
      Math.sin(ELEVATION) * distance,
      z + Math.cos(ELEVATION) * distance - lean.y * 0.2
    );
    camera.lookAt(lean.x * 0.06, 0, z);
    camera.updateMatrixWorld();
    pose();
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  resize();
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  pages.forEach((p) => renderer.initTexture(p.mat.map!));
  renderer.setAnimationLoop(tick);
  const landing = gsap.to(at, { drop: 0, delay: 0.5, duration: 1.3, ease: 'none' });
  if (reduceMotion) landing.progress(1);

  return {
    pages: drawn.map((p) => p.text),
    async open() {
      await landing; // it opens on the table, not in the air
      await play(true);
    },
    close: () => play(false),
    page(index) {
      current = index;
      pages.forEach((p, i) =>
        gsap.to(p, {
          behind: i < index ? 1 : 0,
          // Put back in order out of sight, when the letter is closed.
          duration: reduceMotion || story.progress() === 0 ? 0 : 0.85,
          ease: 'power2.inOut',
          overwrite: 'auto',
        })
      );
    },
    dim(to, seconds) {
      gsap.to(sun, { intensity: lamp * to, duration: seconds, overwrite: 'auto' });
    },
    dispose() {
      renderer.setAnimationLoop(null);
      watcher.disconnect();
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('click', onClick);
      story.kill();
      gsap.killTweensOf([at, sun, ...pages]);
      stage.dispose();
    },
  };
}
