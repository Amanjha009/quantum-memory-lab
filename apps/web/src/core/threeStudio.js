import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutQuint(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

/**
 * Interpolates a multi-shot video-editing camera sequence ({ t, pos: [x,y,z], target: [x,y,z], fov }).
 */
export function sampleCameraSequence(keyframes, progress01) {
  if (!keyframes || keyframes.length === 0) {
    return { pos: new THREE.Vector3(6, 3.8, 6.8), target: new THREE.Vector3(0, 0.5, 0), fov: 36 };
  }
  const p = Math.max(0, Math.min(1, progress01));
  if (keyframes.length === 1 || p <= keyframes[0].t) {
    const k = keyframes[0];
    return { pos: new THREE.Vector3(...k.pos), target: new THREE.Vector3(...k.target), fov: k.fov ?? 36 };
  }
  const last = keyframes[keyframes.length - 1];
  if (p >= last.t) {
    return { pos: new THREE.Vector3(...last.pos), target: new THREE.Vector3(...last.target), fov: last.fov ?? 36 };
  }
  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (p >= a.t && p <= b.t) {
      const span = Math.max(1e-5, b.t - a.t);
      const local = easeInOutCubic((p - a.t) / span);
      const pos = new THREE.Vector3(...a.pos).lerp(new THREE.Vector3(...b.pos), local);
      const target = new THREE.Vector3(...a.target).lerp(new THREE.Vector3(...b.target), local);
      const fov = (a.fov ?? 36) + ((b.fov ?? 36) - (a.fov ?? 36)) * local;
      return { pos, target, fov };
    }
  }
  return { pos: new THREE.Vector3(...last.pos), target: new THREE.Vector3(...last.target), fov: last.fov ?? 36 };
}

export function createRoundedBoxGeometry(w, h, d, radius = 0.04, segments = 4) {
  const maxR = Math.min(w, h, d) * 0.45;
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, maxR));
}

export function createStudioOrbitControls(camera, domElement, target = [0, 0.4, 0]) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = true;
  controls.panSpeed = 0.7;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.85;
  controls.minDistance = 2.4;
  controls.maxDistance = 24;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.target.set(target[0], target[1], target[2]);
  controls.update();
  return controls;
}

/**
 * Generates a realistic helical tubular coil geometry (for Dickson charge pump inductors & tungsten probe springs).
 */
export function createHelixCoilGeometry({
  radius = 0.22,
  height = 0.85,
  turns = 6.5,
  tubeRadius = 0.032,
  tubularSegments = 160,
  radialSegments = 12,
} = {}) {
  const points = [];
  const totalPts = 96;
  for (let i = 0; i <= totalPts; i++) {
    const u = i / totalPts;
    const angle = u * turns * Math.PI * 2;
    const y = (u - 0.5) * height;
    points.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, tubularSegments, tubeRadius, radialSegments, false);
}

/**
 * Generates lithographic PCB / BEOL metal interconnect texture for silicon die surroundings.
 */
export function createCopperTraceTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = 1.5;
  for (let i = 16; i < size; i += 24) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size * 0.35, i);
    ctx.lineTo(size * 0.5, i + 12);
    ctx.lineTo(size, i + 12);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(245, 158, 11, 0.5)';
  for (let x = 24; x < size; x += 48) {
    for (let y = 24; y < size; y += 48) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Builds a cleanroom metrology wafer chuck pedestal underneath semiconductor devices
 * so models sit on physical laboratory hardware with alignment pins & vernier ring.
 */
export function createWaferChuckPedestal({ radiusX = 4.6, radiusZ = 3.2, yTop = -1.62 } = {}) {
  const chuckGroup = new THREE.Group();
  chuckGroup.name = 'wafer_chuck_pedestal';

  const basePlinthMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.26,
    metalness: 0.82,
  });
  const slateInsertMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.65,
  });
  const goldPinMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.18,
    metalness: 0.94,
  });

  // Lower brushed aluminum flange
  const plinth = new THREE.Mesh(
    createRoundedBoxGeometry(radiusX * 2.08, 0.24, radiusZ * 2.1, 0.08, 4),
    basePlinthMat
  );
  plinth.position.y = yTop - 0.16;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  chuckGroup.add(plinth);

  // Upper dark anodized thermal chuck tray
  const tray = new THREE.Mesh(
    createRoundedBoxGeometry(radiusX * 1.94, 0.12, radiusZ * 1.94, 0.05, 3),
    slateInsertMat
  );
  tray.position.y = yTop - 0.04;
  tray.receiveShadow = true;
  chuckGroup.add(tray);

  // 4 Gold vacuum-seal corner datum pins
  const corners = [
    [-radiusX * 0.88, -radiusZ * 0.84],
    [radiusX * 0.88, -radiusZ * 0.84],
    [-radiusX * 0.88, radiusZ * 0.84],
    [radiusX * 0.88, radiusZ * 0.84],
  ];
  corners.forEach(([px, pz]) => {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 20), basePlinthMat);
    collar.position.set(px, yTop + 0.02, pz);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 16), goldPinMat);
    pin.position.set(px, yTop + 0.06, pz);
    chuckGroup.add(collar, pin);
  });

  return chuckGroup;
}

/**
 * Sets up a clean, Blender-quality studio IBL environment using Three.js RoomEnvironment.
 * Provides crisp realistic reflections on silicon, polysilicon, tungsten, titanium, and glass.
 */
export function setupStudioEnvironment(scene, renderer, intensity = 0.85) {
  try {
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = intensity;
    return () => {
      envTexture.dispose();
      pmremGenerator.dispose();
    };
  } catch {
    return () => {};
  }
}

/**
 * Creates a soft Gaussian radial glow sprite texture for electron wavepackets & trapped charge clouds.
 */
export function createGlowSpriteTexture(innerColor = '#ffffff', midColor = '#38bdf8', outerColor = 'rgba(56, 189, 248, 0)') {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, innerColor);
  grad.addColorStop(0.28, midColor);
  grad.addColorStop(1.0, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates procedural polycrystalline silicon grain bump & roughness textures (Poly-1 Floating Gate).
 */
export function createPolysiliconTextures() {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle crystalline Voronoi-like micro-grains
  for (let i = 0; i < 650; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * size;
    const y = (Math.sin(i * 78.233) * 19341.231 % 1 + 1) % 1 * size;
    const r = 3 + (i % 7);
    const lum = 100 + (i % 65);
    bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  return { bumpMap };
}

/**
 * Generates procedural monocrystalline silicon wafer lattice micro-texture.
 */
export function createSiliconWaferTextures() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let p = 0; p < size; p += 16) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  const bumpMap = new THREE.CanvasTexture(canvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 3);
  return { bumpMap };
}

/**
 * Generates anisotropic brushed metal texture for Titanium, Tungsten, and Silicide Wordlines.
 */
export function createBrushedMetalTextures() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = 115 + Math.floor(Math.sin(y * 1.7) * 18 + ((y * 37) % 15));
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 1);
  }
  const bumpMap = new THREE.CanvasTexture(canvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  return { bumpMap };
}

/**
 * Generates 3-layer ONO (Oxide - Nitride - Oxide) dielectric striation texture.
 */
export function createOnoStrataTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Bottom SiO2 (~5 nm)
  ctx.fillStyle = '#bae6fd';
  ctx.fillRect(0, 88, 128, 40);
  // Middle Si3N4 (~7 nm)
  ctx.fillStyle = '#8b5cf6';
  ctx.fillRect(0, 38, 128, 50);
  // Top SiO2 (~5 nm)
  ctx.fillStyle = '#ddd6fe';
  ctx.fillRect(0, 0, 128, 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a precision beveled rounded 3D geometry so edges catch realistic studio specular highlights.
 */
export function createBeveledBoxGeometry(w, h, d, r = 0.035, segments = 3) {
  const shape = new THREE.Shape();
  const hw = Math.max(0.01, w / 2 - r);
  const hh = Math.max(0.01, h / 2 - r);

  shape.moveTo(-hw, -hh - r);
  shape.lineTo(hw, -hh - r);
  shape.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  shape.lineTo(hw + r, hh);
  shape.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  shape.lineTo(-hw, hh + r);
  shape.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  shape.lineTo(-hw - r, -hh);
  shape.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);

  const depth = Math.max(0.015, d - 2 * r);
  const extrudeSettings = {
    depth,
    bevelEnabled: true,
    bevelSegments: segments,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
  };
  const geom = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geom.center();
  return geom;
}
