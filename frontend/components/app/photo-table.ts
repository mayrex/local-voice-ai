import { gsap } from 'gsap';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ALBUM_DIR, type AlbumItem } from '@/components/app/album-items';

/**
 * The album as a real wooden table: prints with paper that bends, one lamp-lit window as light,
 * true shadows. Each print is driven by three numbers from 0 to 1 (drop, lift, hold) and its place
 * is recomputed from them every frame, so any animation can be interrupted by another.
 */

const PHOTO_AREA = 0.62; // same area for every picture, whatever its shape
const BORDER = 0.045;
const STRIP = 0.2; // white strip under the picture, where the caption is written
const TABLE_PX = 440; // texture pixels per unit for a print lying on the table…
const HELD_PX = 1250; // …and for the one in her hands
const CELL = { x: 0.95, z: 1.1 }; // about a print: they overlap a little, as real ones do
const TITLE_SLOTS = 2; // the paper tape with the title takes the first two places
const ELEVATION = THREE.MathUtils.degToRad(63);
const INKS = ['#1b2a5c', '#1d1d22', '#1b2a5c', '#5c1a26'];

interface Print {
  item: AlbumItem;
  w: number;
  h: number;
  group: THREE.Group;
  paper: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  back: THREE.Mesh;
  /** Videos only: the moving picture, glued on the paper. */
  screen?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  still: HTMLImageElement;
  loop?: HTMLVideoElement;
  tableMap: THREE.Texture;
  x: number;
  z: number;
  y: number;
  spin: number;
  seed: number;
  side: number;
  /** 1 = still in the air, 0 = on the table. */
  drop: number;
  lift: number;
  hold: number;
  flex: number;
}

export interface PhotoTable {
  /** Brings a print in front of her; null puts the current one back. */
  show(index: number | null): void;
  /** Lifts a print, e.g. on keyboard focus. */
  point(index: number | null, ring?: boolean): void;
  dispose(): void;
}

export interface PhotoTableOptions {
  canvas: HTMLCanvasElement;
  items: AlbumItem[];
  title: string;
  /** CSS font-family of the handwriting, already loaded. */
  font: string;
  reduceMotion: boolean;
  onPick(index: number): void;
  /** The sounding video of the print being shown, or null for a photo. */
  onVideo(video: HTMLVideoElement | null): void;
}

const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Paper is never flat: raised corners at rest, plus a "flex" morph that bends the whole sheet. */
function sheet(pw: number, ph: number, seed: number, rect = { x: 0, y: 0, w: pw, h: ph }, out = 0) {
  const geo = new THREE.PlaneGeometry(rect.w, rect.h, 14, 18);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const angle = (hash(seed + 9) - 0.5) * 1.1;
  const rest = (x: number, y: number) => {
    const u = (2 * x) / pw;
    const v = (2 * y) / ph;
    const corner = 0.005 + 0.011 * hash(seed + (u > 0 ? 1 : 2) + (v > 0 ? 3 : 6));
    return u * u * v * v * corner + v * v * 0.003;
  };
  const bent = (x: number, y: number) => {
    const s = (y * Math.cos(angle) + x * Math.sin(angle)) / (ph / 2);
    return 0.16 * (s * s - 0.33);
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + rect.x;
    const y = pos.getY(i) + rect.y;
    pos.setXYZ(i, x, y, rest(x, y) + out);
  }
  geo.computeVertexNormals();
  const flexed = geo.clone();
  const fp = flexed.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) fp.setZ(i, fp.getZ(i) + bent(fp.getX(i), fp.getY(i)));
  flexed.computeVertexNormals();
  const delta = (name: 'position' | 'normal') => {
    const a = geo.attributes[name].array;
    const b = flexed.attributes[name].array;
    return new THREE.Float32BufferAttribute(
      Array.from(b, (v, i) => v - a[i]),
      3
    );
  };
  geo.morphAttributes = { position: [delta('position')], normal: [delta('normal')] };
  geo.morphTargetsRelative = true;
  flexed.dispose();
  return geo;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  return lines;
}

/** Draws a whole print, frame and handwriting included. */
function drawPrint(
  p: { item: AlbumItem; w: number; h: number; seed: number; still: HTMLImageElement },
  px: number,
  font: string
) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(p.w * px);
  canvas.height = Math.round(p.h * px);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f3efe5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const x = BORDER * px;
  const pw = canvas.width - 2 * x;
  const ph = (p.h - BORDER - STRIP) * px;
  // Cover: only a very tall screenshot loses something, at the bottom.
  const scale = Math.max(pw / p.still.naturalWidth, ph / p.still.naturalHeight);
  const sw = pw / scale;
  const sh = ph / scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(p.still, (p.still.naturalWidth - sw) / 2, 0, sw, sh, x, x, pw, ph);
  ctx.strokeStyle = 'rgba(40, 30, 20, 0.28)';
  ctx.lineWidth = Math.max(1, px * 0.002);
  ctx.strokeRect(x, x, pw, ph);

  // Handwriting: as large as the strip allows, never more than four lines.
  const maxW = canvas.width * 0.92;
  const maxH = STRIP * px * 0.8;
  let size = 0.125 * px;
  let lines: string[] = [];
  for (; size > 0.03 * px; size *= 0.95) {
    ctx.font = `${size}px ${font}`;
    lines = wrap(ctx, p.item.caption, maxW);
    const fits = lines.every((l) => ctx.measureText(l).width <= maxW);
    if (fits && lines.length <= 4 && lines.length * size * 0.82 <= maxH) break;
  }
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height - (STRIP * px) / 2);
  ctx.rotate((hash(p.seed + 5) - 0.5) * (lines.length > 2 ? 0.012 : 0.045));
  ctx.fillStyle = INKS[Math.floor(hash(p.seed + 8) * INKS.length)];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 0.82));
  ctx.restore();
  return canvas;
}

function drawTape(title: string, font: string, w: number, h: number) {
  const px = 520;
  const canvas = document.createElement('canvas');
  canvas.width = w * px;
  canvas.height = h * px;
  const ctx = canvas.getContext('2d')!;
  // Torn ends: the outline zigzags on the short sides.
  ctx.beginPath();
  const teeth = 9;
  for (let i = 0; i <= teeth; i++)
    ctx.lineTo((0.01 + 0.03 * hash(i)) * canvas.width, (i / teeth) * canvas.height);
  for (let i = teeth; i >= 0; i--)
    ctx.lineTo((0.99 - 0.03 * hash(i + 40)) * canvas.width, (i / teeth) * canvas.height);
  ctx.closePath();
  ctx.fillStyle = '#e6d6ae';
  ctx.fill();
  ctx.clip();
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(${hash(i) > 0.5 ? '255,250,230' : '120,90,40'}, 0.05)`;
    ctx.fillRect(hash(i + 7) * canvas.width, 0, 1 + hash(i + 3) * 7, canvas.height);
  }
  ctx.fillStyle = '#1d1d22';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${h * px * 0.86}px ${font}`;
  ctx.fillText(title, canvas.width / 2, canvas.height * 0.54, canvas.width * 0.88);
  return canvas;
}

/** What the lamp throws on the table: a window with its bars and a few leaves, out of focus. */
function drawWindowLight() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7d7468';
  ctx.fillRect(0, 0, 512, 512);
  ctx.filter = 'blur(9px)';
  ctx.fillStyle = '#ffffff';
  for (let c = 0; c < 3; c++)
    for (let r = 0; r < 3; r++) ctx.fillRect(40 + c * 150, 40 + r * 150, 132, 132);
  ctx.filter = 'blur(7px)';
  ctx.fillStyle = 'rgba(96, 88, 78, 0.75)';
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    const a = hash(i) * 0.9;
    ctx.ellipse(
      330 + a * 190 + hash(i + 50) * 40,
      20 + hash(i + 20) * 210 * (0.4 + a),
      26,
      9,
      hash(i + 80) * 3,
      0,
      7
    );
    ctx.fill();
  }
  return canvas;
}

const colorMap = (source: HTMLCanvasElement, anisotropy: number) => {
  const t = new THREE.CanvasTexture(source);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
};

const loadImage = async (src: string) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
};

export function createPhotoTable(opts: PhotoTableOptions): PhotoTable {
  const { canvas, items, font, reduceMotion } = opts;
  // Throws without WebGL: the caller shows the plain list instead.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0705');
  const camera = new THREE.PerspectiveCamera(32, 1, 0.3, 60);
  scene.add(camera);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.22;
  room.dispose();
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight('#d9ccff', '#6b4426', 0.75));
  const sun = new THREE.SpotLight('#ffe2b8', 520, 0, 0.5, 0.6, 2);
  sun.position.set(-5.2, 10.5, -4.6);
  sun.map = colorMap(drawWindowLight(), 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 22;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);

  // ── Table ──────────────────────────────────────────────────────────────────
  const loader = new THREE.TextureLoader();
  const wood = (file: string) => {
    const t = loader.load(`/experience/table/${file}`);
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(2, 2);
    t.offset.set(0.5, 0.5); // the seam between copies stays out of the middle
    t.anisotropy = anisotropy;
    return t;
  };
  const woodColor = wood('wood.jpg');
  woodColor.colorSpace = THREE.SRGBColorSpace;
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 13.75),
    new THREE.MeshStandardMaterial({
      map: woodColor,
      bumpMap: wood('wood-bump.jpg'),
      bumpScale: 2.4,
      roughness: 0.58,
    })
  );
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);

  const TAPE = { w: 1.62, h: 0.36 };
  const tape = new THREE.Mesh(
    new THREE.PlaneGeometry(TAPE.w, TAPE.h),
    new THREE.MeshStandardMaterial({
      map: colorMap(drawTape(opts.title, font, TAPE.w, TAPE.h), anisotropy),
      transparent: true,
      roughness: 0.85,
    })
  );
  tape.rotation.set(-Math.PI / 2, 0, 0.05);
  tape.receiveShadow = true;
  scene.add(tape);

  // Darkens the table behind the print in her hands.
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshBasicMaterial({ color: '#060308', transparent: true, opacity: 0 })
  );
  veil.visible = false;
  camera.add(veil);

  // Light frame around the print reached with the keyboard.
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
  );
  ring.visible = false;

  // ── Prints ─────────────────────────────────────────────────────────────────
  const prints: (Print | undefined)[] = [];
  const paperShade = new THREE.MeshStandardMaterial({
    color: '#e4dccb',
    roughness: 0.9,
    side: THREE.BackSide,
  });
  const sizeOf = (item: AlbumItem) => {
    const ratio = Math.max(item.w / item.h, 0.5625);
    const ph = Math.sqrt(PHOTO_AREA / ratio);
    return { w: ph * ratio + 2 * BORDER, h: ph + BORDER + STRIP, pw: ph * ratio, ph };
  };

  interface Place {
    x: number;
    z: number;
    y: number;
    spin: number;
  }
  let places: Place[] = [];
  let landing: number[] = [];
  let home = { distance: 10, z: 0 };

  function arrange(rows: number, spread = 1) {
    const slots = items.length + TITLE_SLOTS;
    const result: Place[] = [];
    const row: number[] = [];
    let slot = 0;
    let widest = 0;
    for (let r = 0; r < rows; r++) {
      const count = Math.floor(slots / rows) + (r < slots % rows ? 1 : 0);
      widest = Math.max(widest, count);
      for (let c = 0; c < count; c++, slot++) {
        const i = slot - TITLE_SLOTS;
        if (i < 0) continue;
        row[i] = r;
        result[i] = {
          x: (c - (count - 1) / 2) * CELL.x * spread + (hash(i + 11) - 0.5) * 0.12,
          z: (r - (rows - 1) / 2) * CELL.z + (hash(i + 23) - 0.5) * 0.1,
          y: 0,
          spin: (hash(i + 37) - 0.5) * 0.3,
        };
      }
      if (r === 0)
        tape.position.set(
          -((count - TITLE_SLOTS) / 2) * CELL.x * spread,
          0.004,
          -((rows - 1) / 2) * CELL.z
        );
    }
    // They land from the nearest row to the farthest, so no print covers the writing of the one
    // above it, and the very first photo is the last to arrive. Each rests on those under it.
    const landing = items
      .map((_, i) => i)
      .sort(
        (a, b) => row[b] - row[a] || (a === 0 ? 1 : b === 0 ? -1 : hash(a + 60) - hash(b + 60))
      );
    const level: number[] = [];
    landing.forEach((i, n) => {
      const a = sizeOf(items[i]);
      let top = 0;
      for (const j of landing.slice(0, n)) {
        const b = sizeOf(items[j]);
        const near =
          Math.abs(result[i].x - result[j].x) < (a.w + b.w) / 2 + 0.08 &&
          Math.abs(result[i].z - result[j].z) < (a.h + b.h) / 2 + 0.08;
        if (near) top = Math.max(top, level[j]);
      }
      level[i] = top + 1;
      result[i].y = level[i] * 0.021; // more than a corner curls, or it would poke through
    });
    return { result, landing, w: widest * CELL.x + 0.2, d: rows * CELL.z + 0.3 };
  }

  const aim = (distance: number, z: number) => {
    camera.position.set(0, Math.sin(ELEVATION) * distance, z + Math.cos(ELEVATION) * distance);
    camera.lookAt(0, 0, z);
    camera.updateMatrixWorld();
  };
  const probe = new THREE.Vector3();
  const ndc = (x: number, z: number) => probe.set(x, 0, z).project(camera);

  /** Nearest camera from which every print is on screen, clear of the buttons at the bottom. */
  function frame(w: number, d: number) {
    const bottom = -1 + 2 * (76 / Math.max(canvas.clientHeight, 1));
    let best = { distance: 60, z: 0 };
    let near = 3;
    let far = 60;
    for (let i = 0; i < 24; i++) {
      const distance = (near + far) / 2;
      let lo = -10;
      let hi = 10;
      for (let k = 0; k < 24; k++) {
        const z = (lo + hi) / 2;
        aim(distance, z);
        if (ndc(0, d / 2).y > bottom) hi = z;
        else lo = z;
      }
      aim(distance, lo);
      const ok = ndc(0, -d / 2).y <= 0.95 && ndc(w / 2, d / 2).x <= 0.97;
      if (ok) {
        best = { distance, z: lo };
        far = distance;
      } else near = distance;
    }
    return best;
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // As many rows as let her see the prints largest on this screen.
    let best = { rows: 4, distance: Infinity, z: 0 };
    for (let rows = 2; rows <= 9; rows++) {
      const a = arrange(rows);
      const view = frame(a.w, a.d);
      if (view.distance < best.distance) best = { rows, ...view };
    }
    // Room left at the sides: the columns spread out a little.
    aim(best.distance, best.z);
    const { w: used, d } = arrange(best.rows);
    const spread = Math.min(1.22, Math.max(1, 0.9 / ndc(used / 2, d / 2).x));
    ({ result: places, landing } = arrange(best.rows, spread));
    home = best;
    prints.forEach((p, i) => p && Object.assign(p, places[i]));
    renderer.shadowMap.needsUpdate = true;
  }

  function addPrint(i: number, still: HTMLImageElement) {
    const item = items[i];
    const { w, h, pw, ph } = sizeOf(item);
    const seed = i + 1;
    const tableMap = colorMap(drawPrint({ item, w, h, seed, still }, TABLE_PX, font), anisotropy);
    const material = new THREE.MeshStandardMaterial({
      map: tableMap,
      emissiveMap: tableMap,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: 0.7,
      shadowSide: THREE.DoubleSide,
    });
    const geo = sheet(w, h, seed);
    const paper = new THREE.Mesh(geo, material);
    paper.castShadow = paper.receiveShadow = true;
    const back = new THREE.Mesh(geo, paperShade);
    const group = new THREE.Group();
    group.add(paper, back);
    paper.userData.index = i;

    const p: Print = {
      item,
      w,
      h,
      group,
      paper,
      back,
      still,
      tableMap,
      ...places[i],
      seed,
      side: 1,
      drop: 1,
      lift: 0,
      hold: 0,
      flex: 0,
    };

    if (item.video) {
      const rect = { x: 0, y: h / 2 - BORDER - ph / 2, w: pw, h: ph };
      const screen = new THREE.Mesh(
        sheet(w, h, seed, rect, 0.0025),
        new THREE.MeshStandardMaterial({
          emissive: '#ffffff',
          emissiveIntensity: 0,
          roughness: 0.7,
        })
      );
      screen.receiveShadow = true;
      screen.visible = false; // until it has a frame to show: the still is printed underneath
      group.add(screen);
      p.screen = screen;
      if (!reduceMotion) {
        const loop = document.createElement('video');
        Object.assign(loop, { muted: true, loop: true, playsInline: true, preload: 'auto' });
        loop.src = `${ALBUM_DIR}/${item.id}-loop.mp4`;
        p.loop = loop;
        setScreen(p, loop);
      }
    }
    scene.add(group);
    prints[i] = p;
    return p;
  }

  /** Puts a video on the print; null goes back to the printed still. */
  function setScreen(p: Print, video: HTMLVideoElement | null) {
    const mat = p.screen!.material;
    mat.map?.dispose();
    mat.map = mat.emissiveMap = null;
    p.screen!.visible = false;
    if (!video) return;
    const t = new THREE.VideoTexture(video);
    t.colorSpace = THREE.SRGBColorSpace;
    mat.map = mat.emissiveMap = t;
    mat.needsUpdate = true;
    const start = () => {
      if (mat.map === t) p.screen!.visible = true;
    };
    if (video.readyState >= 2) start();
    else video.addEventListener('loadeddata', start, { once: true });
  }

  // ── Showing a print ────────────────────────────────────────────────────────
  let shown: number | null = null;
  let sounding: HTMLVideoElement | null = null;
  let disposed = false;

  function silence() {
    if (!sounding) return;
    sounding.pause();
    sounding.removeAttribute('src');
    sounding.load();
    sounding = null;
  }

  function show(index: number | null) {
    if (index === shown) return;
    const before = shown === null ? undefined : prints[shown];
    const next = index === null ? undefined : prints[index];
    if (index !== null && !next) return; // not on the table yet
    const forward = index !== null && shown !== null && index < shown ? -1 : 1;
    shown = index;
    hover(null);

    if (before) {
      silence();
      before.side = -forward;
      gsap.to(before, {
        hold: 0,
        duration: reduceMotion ? 0 : 0.75,
        ease: 'power2.inOut',
        overwrite: 'auto',
        onComplete: () => {
          if (before.paper.material.map !== before.tableMap) {
            before.paper.material.map!.dispose();
            before.paper.material.map = before.paper.material.emissiveMap = before.tableMap;
          }
          if (!reduceMotion)
            gsap.fromTo(before, { flex: 0.18 }, { flex: 0, duration: 0.7, ease: 'elastic.out' });
        },
      });
      if (before.screen) {
        setScreen(before, before.loop ?? null);
      }
    }
    if (next) {
      next.side = before ? forward : 0;
      const sharp = colorMap(drawPrint(next, HELD_PX, font), anisotropy);
      if (next.paper.material.map !== next.tableMap) next.paper.material.map!.dispose();
      next.paper.material.map = next.paper.material.emissiveMap = sharp;
      gsap.to(next, {
        hold: 1,
        drop: 0,
        duration: reduceMotion ? 0 : 0.95,
        ease: 'power3.inOut',
        overwrite: 'auto',
      });
      if (next.screen) {
        sounding = document.createElement('video');
        Object.assign(sounding, { loop: true, playsInline: true });
        sounding.src = `${ALBUM_DIR}/${next.item.id}.mp4`;
        setScreen(next, sounding);
        // Sound may be refused (no recent click): then it plays silent and the button says so.
        const v = sounding;
        v.play().catch(() => {
          if (sounding !== v) return;
          v.muted = true;
          v.play().catch(() => {});
        });
      }
    }
    // Only one video decodes at a time while she looks at a print.
    prints.forEach((p) => {
      if (!p?.loop) return;
      if (shown === null) p.loop.play().catch(() => {});
      else p.loop.pause();
    });
    opts.onVideo(sounding);
  }

  // ── Pointer ────────────────────────────────────────────────────────────────
  const mouse = new THREE.Vector2(0, 0);
  const lean = new THREE.Vector2(0, 0);
  const ray = new THREE.Raycaster();
  let hovered: number | null = null;

  function hover(index: number | null, showRing = false) {
    if (hovered !== index) {
      for (const [i, to] of [
        [hovered, 0],
        [index, 1],
      ] as const) {
        const p = i === null ? undefined : prints[i];
        if (p)
          gsap.to(p, {
            lift: to,
            duration: reduceMotion ? 0 : to ? 0.35 : 0.5,
            ease: to ? 'back.out(1.6)' : 'power2.out',
            overwrite: 'auto',
          });
      }
      hovered = index;
    }
    ring.removeFromParent();
    const p = index === null ? undefined : prints[index];
    ring.visible = showRing && !!p;
    if (p && showRing) {
      ring.scale.set(p.w + 0.05, p.h + 0.05, 1);
      ring.position.z = -0.012;
      p.group.add(ring);
    }
  }

  const under = (e: PointerEvent | MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    if (shown !== null) return null;
    ray.setFromCamera(mouse, camera);
    const papers = prints.flatMap((p) => (p && p.drop === 0 ? [p.paper] : []));
    return (ray.intersectObjects(papers, false)[0]?.object.userData.index as number) ?? null;
  };
  const onMove = (e: PointerEvent) => {
    const print = under(e);
    if (shown !== null) return;
    const i = e.target === canvas ? print : null; // not through the buttons on top
    canvas.style.cursor = i === null ? '' : 'pointer';
    if (i !== hovered) hover(i);
  };
  const onLeave = () => {
    if (shown === null) hover(null);
    canvas.style.cursor = '';
  };
  const onClick = (e: MouseEvent) => {
    const i = under(e);
    if (i !== null) opts.onPick(i);
  };
  // On the window: with a print open the dialog's controls sit above the canvas.
  window.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('click', onClick);

  // ── Every frame ────────────────────────────────────────────────────────────
  const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  const heldAt = new THREE.Vector3();
  const heldTurn = new THREE.Quaternion();

  /** How far from her eyes a print is held: as close as it can be and still fit. */
  const reach = (p: Print) => {
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return Math.max(p.h / (2 * half * 0.8), p.w / (2 * half * camera.aspect * 0.68));
  };

  function pose(p: Print) {
    const g = p.group;
    const fade = 1 - p.hold;
    g.position.set(p.x, p.y, p.z);
    g.quaternion.copy(FLAT).multiply(q.setFromAxisAngle(Z, p.spin));
    let flex = p.flex;

    if (p.drop > 0) {
      // Thrown from her side of the table: it falls, lands, and slides the last bit.
      const t = 1 - p.drop;
      const fall = Math.min(t / 0.66, 1);
      const slide = Math.pow(1 - t, 2.4);
      const r = hash(p.seed + 70) - 0.5;
      g.position.x += (r * 3 - p.x * 0.55) * slide;
      g.position.z += (6.2 - p.z) * slide;
      g.position.y += 3.4 * (1 - fall * fall);
      g.quaternion.premultiply(q.setFromAxisAngle(Y, slide * r * 5));
      g.quaternion.multiply(q.setFromAxisAngle(X, (1 - fall) * (1.6 + r)));
      g.quaternion.multiply(q.setFromAxisAngle(Y, (1 - fall) * r * 2.6));
      flex += Math.sin(t * 17 + p.seed) * 0.5 * (1 - fall);
    }
    if (p.lift) {
      const l = p.lift * fade;
      g.position.y += 0.2 * l;
      g.position.z += 0.05 * l;
      g.quaternion.premultiply(q.setFromAxisAngle(X, 0.2 * l));
      flex += 0.12 * l;
    }
    g.scale.setScalar(1 + 0.07 * p.lift * fade);
    if (p.hold) {
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const away = reach(p);
      heldAt.set(0, away * half * 0.05, -away).applyMatrix4(camera.matrixWorld);
      heldTurn.copy(camera.quaternion);
      heldTurn.multiply(q.setFromAxisAngle(Y, lean.x * 0.3));
      heldTurn.multiply(q.setFromAxisAngle(X, -lean.y * 0.22));
      const swing = Math.sin(Math.PI * p.hold);
      g.position.lerp(heldAt, p.hold);
      g.position.x += swing * p.side * 1.3;
      g.position.y += swing * 0.1;
      g.quaternion.slerp(heldTurn, p.hold);
      g.quaternion.multiply(q.setFromAxisAngle(Y, swing * (p.side || 0.6) * 0.7));
      flex += swing * 0.4 + p.hold * 0.05 * (1 + lean.x);
    }
    for (const m of [p.paper, p.back, p.screen]) if (m) m.morphTargetInfluences![0] = flex;
    // In her hands the print shows its own colours, whatever the lamp does.
    for (const m of [p.paper.material, p.screen?.material]) {
      if (!m) continue;
      m.emissiveIntensity = p.hold * 0.72;
      m.color.setScalar(1 - p.hold * 0.62);
    }
  }

  let last = 0;
  let slow = 0;
  let ratio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);

  function tick(now: number) {
    const dt = Math.min(now - last, 100);
    // A weak graphics card gets fewer pixels, not fewer frames.
    if (last && ratio > 1) {
      slow = dt > 28 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 45) {
        ratio = 1;
        renderer.setPixelRatio(1);
        resize();
      }
    }
    last = now;
    if (!reduceMotion) lean.lerp(mouse, 1 - Math.exp(-dt / 140));
    aim(home.distance, home.z);
    if (!reduceMotion) {
      // She leans over the table: the head moves, the eyes stay on the photos.
      camera.position.x += lean.x * 0.35;
      camera.position.y -= Math.abs(lean.x) * 0.08;
      camera.position.z -= lean.y * 0.3;
      camera.lookAt(lean.x * 0.12, 0, home.z - lean.y * 0.06);
      camera.updateMatrixWorld();
    }

    let moving = false;
    let held = 0;
    let far = 0;
    for (const p of prints) {
      if (!p) continue;
      if (p.drop || p.lift || p.hold || p.flex) moving = true;
      held = Math.max(held, p.hold);
      if (p.hold) far = Math.max(far, reach(p));
      pose(p);
    }
    veil.visible = held > 0;
    veil.material.opacity = held * 0.66;
    // Always behind the print, also in a narrow window where it is held farther away.
    veil.position.z = -Math.max(Math.min(home.distance * 0.62, 5), far + 0.8);
    if (moving || settling) renderer.shadowMap.needsUpdate = true;
    settling = moving; // one more pass after the last movement
    renderer.render(scene, camera);
  }
  let settling = true;

  resize();
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  renderer.setAnimationLoop(tick);

  // ── Prints arrive ──────────────────────────────────────────────────────────
  const stills = items.map((it) => loadImage(`${ALBUM_DIR}/${it.id}.jpg`).catch(() => null));
  (async () => {
    let at = performance.now() + 450;
    for (const i of [...landing]) {
      const still = await stills[i];
      if (disposed) return;
      if (!still) continue; // a missing file must not stop the others
      const p = addPrint(i, still);
      const start = () => p.loop && shown === null && p.loop.play().catch(() => {});
      if (reduceMotion) {
        p.drop = 0;
        start();
        continue;
      }
      at = Math.max(at + 75, performance.now());
      gsap.to(p, {
        drop: 0,
        delay: (at - performance.now()) / 1000,
        duration: 1.15,
        ease: 'none',
        onComplete: () => {
          start();
        },
      });
      // One upload per frame keeps the throw smooth.
      renderer.initTexture(p.tableMap);
      await new Promise((r) => setTimeout(r, 16));
    }
  })();

  return {
    show,
    point: hover,
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      watcher.disconnect();
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('click', onClick);
      silence();
      for (const p of prints) {
        if (!p) continue;
        gsap.killTweensOf(p);
        if (p.loop) {
          p.loop.pause();
          p.loop.removeAttribute('src');
          p.loop.load();
        }
      }
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        const m = o.material as THREE.MeshStandardMaterial;
        m.map?.dispose();
        m.bumpMap?.dispose();
        m.dispose();
      });
      sun.map?.dispose();
      sun.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}
