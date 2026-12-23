import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** The dark room with the wooden table and its window light, shared by the album and the letter. */

export const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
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

export const colorMap = (source: HTMLCanvasElement, anisotropy: number) => {
  const t = new THREE.CanvasTexture(source);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
};

export function createTableRoom(canvas: HTMLCanvasElement) {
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

  // Darkens the table behind the print in her hands.
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshBasicMaterial({ color: '#060308', transparent: true, opacity: 0 })
  );
  veil.visible = false;
  camera.add(veil);

  return {
    renderer,
    scene,
    camera,
    sun,
    table,
    veil,
    anisotropy,
    dispose() {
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
