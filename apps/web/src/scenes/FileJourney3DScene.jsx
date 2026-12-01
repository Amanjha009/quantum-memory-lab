import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  setupStudioEnvironment,
  createGlowSpriteTexture,
  createSiliconWaferTextures,
  createPolysiliconTextures,
  createBrushedMetalTextures,
  createCopperTraceTexture,
  createRoundedBoxGeometry,
  createStudioOrbitControls,
} from '../core/threeStudio.js';

// 12 Cinematic Video-Editing Camera Shots tracing File -> Bit -> Charge Pump -> Quantum Electron
const STAGE_CAMERAS = [
  // Stage 1: Smartphone Screen Photo Capture
  { pos: [-11.5, 4.4, 5.2], target: [-11.2, 0.85, 0.0], fov: 34, label: '1/12 · CMOS Photo Capture' },
  // Stage 2: RGB Sensor Quantization & Byte Extraction
  { pos: [-9.2, 3.6, 4.6], target: [-9.4, 0.55, 0.0], fov: 32, label: '2/12 · Byte Stream Serialization' },
  // Stage 3: VFS / Page Allocation Along PCB Bus
  { pos: [-7.2, 3.8, 5.2], target: [-7.5, 0.45, 0.0], fov: 35, label: '3/12 · OS VFS Bus Transfer' },
  // Stage 4: UFS 4.0 ASIC Controller & FTL Translation
  { pos: [-4.0, 3.9, 4.7], target: [-4.2, 0.55, 0.0], fov: 33, label: '4/12 · UFS 4.0 Controller ASIC' },
  // Stage 5: SECDED ECC Parity Encoding
  { pos: [-2.4, 3.1, 4.3], target: [-3.1, 0.55, 0.0], fov: 31, label: '5/12 · SECDED (8,4) ECC Encoder' },
  // Stage 6: Monolithic NAND Flash Die Macro Inspection
  { pos: [1.8, 4.5, 5.8], target: [2.4, 0.75, 0.0], fov: 34, label: '6/12 · NAND Flash Silicon Die' },
  // Stage 7: Dickson Helical Copper Charge Pump Step-Up
  { pos: [0.8, 3.1, 4.1], target: [0.7, 0.85, -0.55], fov: 30, label: '7/12 · Helical Charge Pump (18V)' },
  // Stage 8: 8-Cell Wordline Array & Bit Selection
  { pos: [3.8, 3.4, 4.8], target: [3.8, 0.75, 0.1], fov: 32, label: '8/12 · Wordline 8-Cell Array' },
  // Stage 9: Plunge Inside Cell Cutaway -> Fowler–Nordheim Tunneling
  { pos: [10.8, 2.25, 3.6], target: [10.4, 1.02, 0.0], fov: 28, label: '9/12 · Fowler–Nordheim Tunneling' },
  // Stage 10: Floating-Gate Trapped Charge Saturation & Vt Shift
  { pos: [12.3, 2.35, 3.8], target: [10.4, 1.15, 0.0], fov: 29, label: '10/12 · Poly-1 Charge Storage' },
  // Stage 11: Read Sense Comparator & Pinch-Off Verification
  { pos: [10.2, 1.95, 4.2], target: [10.4, 0.88, 0.2], fov: 30, label: '11/12 · Channel Pinch-Off Verify' },
  // Stage 12: Cleanroom Hero Establishing Pullback
  { pos: [0.2, 7.6, 17.8], target: [-0.2, 0.65, 0.0], fov: 38, label: '12/12 · End-to-End File Retention' },
];

export default function FileJourney3DScene({
  stage = 1,
  activeCell = 0,
  targetBits = '01000001',
  pulseIndex = 3,
  isTunnelling = false,
  isVerified = false,
  storedChargeFc = 0.6,
  photo = null,
}) {
  const wrapperRef = useRef(null);
  const containerRef = useRef(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const [autoFollowCam, setAutoFollowCam] = useState(true);
  const [stationPins, setStationPins] = useState([]);
  const [showLabels, setShowLabels] = useState(true);

  const nativeFsRef = useRef(false);

  const toggleMaximize = async () => {
    const el = wrapperRef.current;
    if (!isMaximized) {
      setIsMaximized(true);
      if (el?.requestFullscreen) {
        try {
          await el.requestFullscreen();
          nativeFsRef.current = document.fullscreenElement === el;
        } catch {
          nativeFsRef.current = false;
        }
      }
    } else {
      setIsMaximized(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Fixed CSS fallback exits cleanly
        }
      }
      nativeFsRef.current = false;
    }
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    if (isMaximized) {
      document.body.style.overflow = 'hidden';
    }
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    const onFsChange = () => {
      if (!document.fullscreenElement && nativeFsRef.current) {
        nativeFsRef.current = false;
        setIsMaximized(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isMaximized) setIsMaximized(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMaximized]);

  const stateRef = useRef({
    stage,
    activeCell,
    targetBits,
    pulseIndex,
    isTunnelling,
    isVerified,
    storedChargeFc,
    autoFollowCam,
  });

  useEffect(() => {
    stateRef.current = {
      stage,
      activeCell,
      targetBits,
      pulseIndex,
      isTunnelling,
      isVerified,
      storedChargeFc,
      autoFollowCam,
    };
  }, [stage, activeCell, targetBits, pulseIndex, isTunnelling, isVerified, storedChargeFc, autoFollowCam]);

  useEffect(() => {
    setAutoFollowCam(true);
    stateRef.current.autoFollowCam = true;
  }, [stage]);

  // Dynamic High-DPI Flagship OLED Screen Texture showing actual photograph & native UI
  const screenCanvasTexRef = useRef(null);
  const photoRef = useRef(photo);
  photoRef.current = photo;

  const paintPhoneScreen = (activePhoto) => {
    if (!screenCanvasTexRef.current) return;
    const { canvas, ctx, tex } = screenCanvasTexRef.current;
    const W = canvas.width;
    const H = canvas.height;

    // Deep OLED black-navy background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#050811');
    bgGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Realistic Top Status Bar (time on left, cellular bars + battery on right)
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Inter, system-ui, sans-serif';
    ctx.fillText('9:41', 40, 56);

    // Signal bars
    for (let b = 0; b < 4; b++) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(374 + b * 9, 52 - b * 4, 6, 8 + b * 4);
    }
    // Battery body & green fill
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(420, 36, 48, 22, 5);
    ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.roundRect(424, 40, 36, 14, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(470, 43, 4, 8);

    // Top Camera App Header below Dynamic Island
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '600 20px Inter, system-ui, sans-serif';
    ctx.fillText('PHOTOS  ·  NAND STORAGE', 40, 128);

    const drawPhotoCardOverlay = () => {
      // Bottom High-Contrast Glass Save Pill
      ctx.fillStyle = 'rgba(2, 6, 23, 0.94)';
      ctx.beginPath();
      ctx.roundRect(32, 740, W - 64, 150, 26);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 20px JetBrains Mono, monospace';
      ctx.fillText('● WRITING TO UFS 4.0 FLASH', 56, 788);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px JetBrains Mono, monospace';
      ctx.fillText(activePhoto?.name || 'observatory_nebula.jpg', 56, 828);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '18px JetBrains Mono, monospace';
      ctx.fillText(`${activePhoto?.dimensions || '3840 × 2160'}  ·  ${activePhoto?.sizeBytes || 256} B`, 56, 864);

      // Home swipe bar at very bottom
      ctx.fillStyle = 'rgba(255,255,255,0.90)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 86, H - 36, 172, 9, 5);
      ctx.fill();
      tex.needsUpdate = true;
    };

    // Full-bleed rounded photo viewport
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(28, 154, W - 56, 556, 28);
    ctx.clip();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(28, 154, W - 56, 556);

    if (activePhoto && activePhoto.preview) {
      const img = new Image();
      img.onload = () => {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(28, 154, W - 56, 556, 28);
        ctx.clip();
        ctx.drawImage(img, 28, 154, W - 56, 556);
        ctx.restore();
        drawPhotoCardOverlay();
      };
      img.src = activePhoto.preview;
    } else {
      const phGrad = ctx.createLinearGradient(28, 154, W - 28, 710);
      phGrad.addColorStop(0, '#0284c7');
      phGrad.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = phGrad;
      ctx.fillRect(28, 154, W - 56, 556);
    }
    ctx.restore();
    drawPhotoCardOverlay();
  };

  useEffect(() => {
    paintPhoneScreen(photo);
  }, [photo]);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || 900;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 120);
    const initShot = STAGE_CAMERAS[Math.max(0, Math.min(11, stage - 1))];
    camera.position.set(...initShot.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const cleanupEnv = setupStudioEnvironment(scene, renderer, 0.85);
    const orbit = createStudioOrbitControls(camera, renderer.domElement, initShot.target);
    orbit.maxDistance = 36;
    const onOrbitStart = () => {
      stateRef.current.autoFollowCam = false;
      setAutoFollowCam(false);
    };
    orbit.addEventListener('start', onOrbitStart);

    // Studio cleanroom lights
    scene.add(new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 0.78));
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.8);
    keyLight.position.set(10, 18, 12);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -18;
    keyLight.shadow.camera.right = 18;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.72);
    fillLight.position.set(-14, 8, 6);
    scene.add(fillLight);

    // Textures
    const siliconTex = createSiliconWaferTextures();
    const polyTex = createPolysiliconTextures();
    const metalTex = createBrushedMetalTextures();
    const pcbTex = createCopperTraceTexture();
    const glowCyan = createGlowSpriteTexture('#ffffff', '#0284c7', 'rgba(2, 132, 199, 0)');
    const glowAmber = createGlowSpriteTexture('#fffbeb', '#f59e0b', 'rgba(245, 158, 11, 0)');
    const glowGreen = createGlowSpriteTexture('#ecfdf5', '#10b981', 'rgba(16, 185, 129, 0)');

    // Unified Optical Metrology Cleanroom Bench & Master PCB Carrier (x = -14 to +13)
    const benchMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.35 });
    const pcbMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      map: pcbTex,
      roughness: 0.42,
      metalness: 0.38,
    });
    const benchPlinth = new THREE.Mesh(createRoundedBoxGeometry(28.5, 0.35, 7.6, 0.12, 4), benchMat);
    benchPlinth.position.set(-0.4, -0.22, 0);
    benchPlinth.receiveShadow = true;
    scene.add(benchPlinth);

    const masterPcb = new THREE.Mesh(createRoundedBoxGeometry(27.0, 0.14, 6.4, 0.08, 3), pcbMat);
    masterPcb.position.set(-0.4, 0.02, 0);
    masterPcb.receiveShadow = true;
    scene.add(masterPcb);

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.16, metalness: 0.95 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.22, metalness: 0.92, bumpMap: metalTex.bumpMap, bumpScale: 0.008 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.28, metalness: 0.85, bumpMap: metalTex.bumpMap, bumpScale: 0.008 });
    const siliconMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.55, bumpMap: siliconTex.bumpMap, bumpScale: 0.008 });

    // Inter-Station Copper Differential Data Bus Rails connecting all 4 hardware stations!
    [-0.28, -0.09, 0.09, 0.28].forEach((zLane) => {
      const bus = new THREE.Mesh(createRoundedBoxGeometry(22.2, 0.04, 0.06, 0.015, 2), copperMat);
      bus.position.set(-0.4, 0.11, zLane);
      scene.add(bus);
    });

    // =========================================================================
    // STATION 1 (x = -11.4): FLAGSHIP TITANIUM SMARTPHONE + OPTICAL CAMERA ARRAY
    // =========================================================================
    const phoneStation = new THREE.Group();
    phoneStation.position.set(-11.4, 0.1, 0);

    // Anodized dark cradle dock
    const dockCradle = new THREE.Mesh(createRoundedBoxGeometry(3.2, 0.20, 4.4, 0.08, 3), darkMetalMat);
    dockCradle.position.y = 0.10;
    dockCradle.castShadow = true;
    phoneStation.add(dockCradle);

    const phoneBodyGroup = new THREE.Group();
    phoneBodyGroup.position.set(0, 0.72, 0);
    phoneBodyGroup.rotation.x = 0.38;
    phoneBodyGroup.rotation.y = 0.22;

    const pW = 2.08;
    const pD = 4.24;
    const pH = 0.21;
    const pCorner = 0.30;

    // Brushed Titanium Chassis Unibody (rounded extruded outline)
    const pShape = new THREE.Shape();
    const px0 = -pW / 2, pz0 = -pD / 2;
    pShape.moveTo(px0 + pCorner, pz0);
    pShape.lineTo(px0 + pW - pCorner, pz0);
    pShape.quadraticCurveTo(px0 + pW, pz0, px0 + pW, pz0 + pCorner);
    pShape.lineTo(px0 + pW, pz0 + pD - pCorner);
    pShape.quadraticCurveTo(px0 + pW, pz0 + pD, px0 + pW - pCorner, pz0 + pD);
    pShape.lineTo(px0 + pCorner, pz0 + pD);
    pShape.quadraticCurveTo(px0, pz0 + pD, px0, pz0 + pD - pCorner);
    pShape.lineTo(px0, pz0 + pCorner);
    pShape.quadraticCurveTo(px0, pz0, px0 + pCorner, pz0);

    const phoneChassisGeo = new THREE.ExtrudeGeometry(pShape, {
      depth: pH,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.025,
      bevelThickness: 0.025,
    });
    phoneChassisGeo.rotateX(Math.PI / 2);
    phoneChassisGeo.center();

    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.24,
      metalness: 0.90,
      bumpMap: metalTex.bumpMap,
      bumpScale: 0.005,
    });
    const chassis = new THREE.Mesh(phoneChassisGeo, titaniumMat);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    phoneBodyGroup.add(chassis);

    // Side Hardware Buttons (Power + Volume Rocker)
    [
      [pW / 2 + 0.032, 0, -0.45, 0.42],
      [-pW / 2 - 0.032, 0, -0.78, 0.28],
      [-pW / 2 - 0.032, 0, -0.35, 0.28],
    ].forEach(([bx, by, bz, len]) => {
      const btn = new THREE.Mesh(createRoundedBoxGeometry(0.03, 0.06, len, 0.01, 2), titaniumMat);
      btn.position.set(bx, by, bz);
      phoneBodyGroup.add(btn);
    });

    // Slim Gloss Black Display Glass Frame (flush on top face)
    const bezelShape = new THREE.Shape();
    const bw = pW - 0.09, bd = pD - 0.09, br = 0.25;
    bezelShape.moveTo(-bw / 2 + br, -bd / 2);
    bezelShape.lineTo(bw / 2 - br, -bd / 2);
    bezelShape.quadraticCurveTo(bw / 2, -bd / 2, bw / 2, -bd / 2 + br);
    bezelShape.lineTo(bw / 2, bd / 2 - br);
    bezelShape.quadraticCurveTo(bw / 2, bd / 2, bw / 2 - br, bd / 2);
    bezelShape.lineTo(-bw / 2 + br, bd / 2);
    bezelShape.quadraticCurveTo(-bw / 2, bd / 2, -bw / 2, bd / 2 - br);
    bezelShape.lineTo(-bw / 2, -bd / 2 + br);
    bezelShape.quadraticCurveTo(-bw / 2, -bd / 2, -bw / 2 + br, -bd / 2);

    const blackGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x05070a,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const bezelPlate = new THREE.Mesh(new THREE.ShapeGeometry(bezelShape), blackGlassMat);
    bezelPlate.rotation.x = -Math.PI / 2;
    bezelPlate.position.y = pH / 2 + 0.026;
    phoneBodyGroup.add(bezelPlate);

    // High-DPI Rounded OLED Screen Canvas (512 x 1024)
    const scrCanvas = document.createElement('canvas');
    scrCanvas.width = 512;
    scrCanvas.height = 1024;
    const scrCtx = scrCanvas.getContext('2d');
    const scrTex = new THREE.CanvasTexture(scrCanvas);
    scrTex.colorSpace = THREE.SRGBColorSpace;
    scrTex.anisotropy = 8;
    screenCanvasTexRef.current = { canvas: scrCanvas, ctx: scrCtx, tex: scrTex };
    paintPhoneScreen(photoRef.current);

    const scrW = pW - 0.16, scrD = pD - 0.16, scrR = 0.22;
    const scrShape = new THREE.Shape();
    scrShape.moveTo(-scrW / 2 + scrR, -scrD / 2);
    scrShape.lineTo(scrW / 2 - scrR, -scrD / 2);
    scrShape.quadraticCurveTo(scrW / 2, -scrD / 2, scrW / 2, -scrD / 2 + scrR);
    scrShape.lineTo(scrW / 2, scrD / 2 - scrR);
    scrShape.quadraticCurveTo(scrW / 2, scrD / 2, scrW / 2 - scrR, scrD / 2);
    scrShape.lineTo(-scrW / 2 + scrR, scrD / 2);
    scrShape.quadraticCurveTo(-scrW / 2, scrD / 2, -scrW / 2, scrD / 2 - scrR);
    scrShape.lineTo(-scrW / 2, -scrD / 2 + scrR);
    scrShape.quadraticCurveTo(-scrW / 2, -scrD / 2, -scrW / 2 + scrR, -scrD / 2);

    const screenGeo = new THREE.ShapeGeometry(scrShape);
    const uvAttr = screenGeo.attributes.position;
    const uvArr = [];
    for (let i = 0; i < uvAttr.count; i++) {
      const ux = uvAttr.getX(i);
      const uy = uvAttr.getY(i);
      uvArr.push((ux + scrW / 2) / scrW, (uy + scrD / 2) / scrD);
    }
    screenGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));

    const screenMesh = new THREE.Mesh(
      screenGeo,
      new THREE.MeshStandardMaterial({
        map: scrTex,
        roughness: 0.24,
        metalness: 0.04,
      })
    );
    screenMesh.rotation.x = -Math.PI / 2;
    screenMesh.position.y = pH / 2 + 0.028;
    phoneBodyGroup.add(screenMesh);

    // Authentic Dynamic Island Pill + Dark Sapphire Selfie Camera Lens
    const islandMesh = new THREE.Mesh(createRoundedBoxGeometry(0.52, 0.016, 0.14, 0.06, 3), blackGlassMat);
    islandMesh.position.set(0, pH / 2 + 0.032, -pD / 2 + 0.24);
    phoneBodyGroup.add(islandMesh);

    const selfieLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.012, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        metalness: 0.85,
        roughness: 0.05,
        clearcoat: 1.0,
        emissive: new THREE.Color(0x0369a1),
        emissiveIntensity: 0.45,
      })
    );
    selfieLens.position.set(0.14, pH / 2 + 0.036, -pD / 2 + 0.24);
    phoneBodyGroup.add(selfieLens);

    // Rear Pro Triple-Lens Camera Plateau on Back of Chassis (visible on orbit)
    const camBump = new THREE.Mesh(
      createRoundedBoxGeometry(0.84, 0.05, 0.86, 0.14, 4),
      new THREE.MeshPhysicalMaterial({ color: 0x1e293b, roughness: 0.22, metalness: 0.55, clearcoat: 1.0 })
    );
    camBump.position.set(-pW / 2 + 0.56, -pH / 2 - 0.035, -pD / 2 + 0.58);
    phoneBodyGroup.add(camBump);

    const rearLensRings = [
      [-pW / 2 + 0.38, -pD / 2 + 0.39],
      [-pW / 2 + 0.38, -pD / 2 + 0.74],
      [-pW / 2 + 0.72, -pD / 2 + 0.56],
    ];
    rearLensRings.forEach(([lx, lz]) => {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.145, 0.045, 28), titaniumMat);
      bezel.position.set(lx, -pH / 2 - 0.068, lz);
      const lensCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.05, 28),
        new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.04, metalness: 0.2, clearcoat: 1.0, emissive: 0x0c4a6e, emissiveIntensity: 0.4 })
      );
      lensCore.position.set(lx, -pH / 2 - 0.072, lz);
      phoneBodyGroup.add(bezel, lensCore);
    });

    phoneStation.add(phoneBodyGroup);
    scene.add(phoneStation);

    // =========================================================================
    // STATION 2 (x = -4.2): UFS 4.0 CONTROLLER ASIC + DRAM + SECDED ENGINE
    // =========================================================================
    const ctrlStation = new THREE.Group();
    ctrlStation.position.set(-4.2, 0.1, 0);

    const ctrlCarrier = new THREE.Mesh(createRoundedBoxGeometry(4.4, 0.2, 4.2, 0.06, 3), siliconMat);
    ctrlCarrier.position.y = 0.10;
    ctrlCarrier.castShadow = true;
    ctrlStation.add(ctrlCarrier);

    // Dual LPDDR5X DRAM Buffer Chips
    [-1.25, 1.25].forEach((zp) => {
      const dram = new THREE.Mesh(createRoundedBoxGeometry(1.0, 0.24, 1.35, 0.04, 3), darkMetalMat);
      dram.position.set(-1.35, 0.30, zp);
      dram.castShadow = true;
      ctrlStation.add(dram);
    });

    // Main UFS 4.0 SoC / Controller Package with glowing FTL + ECC Silicon Core
    const asicDieMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.22,
      roughness: 0.18,
      metalness: 0.72,
    });
    const asicDie = new THREE.Mesh(createRoundedBoxGeometry(1.85, 0.28, 2.3, 0.04, 3), asicDieMat);
    asicDie.position.set(0.45, 0.32, 0);
    asicDie.castShadow = true;
    ctrlStation.add(asicDie);

    // SECDED ECC Parity Block atop Controller
    const eccBlockMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: new THREE.Color(0x7c3aed),
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.55,
    });
    const eccCore = new THREE.Mesh(createRoundedBoxGeometry(0.85, 0.16, 0.85, 0.03, 3), eccBlockMat);
    eccCore.position.set(0.45, 0.52, 0.65);
    ctrlStation.add(eccCore);

    // 24 Real Catenary Gold Wire Bonds radiating from Controller Die to Lead Frame
    for (let i = 0; i < 12; i++) {
      const zWire = -1.0 + (i / 11) * 2.0;
      [-1, 1].forEach((side) => {
        const pts = [
          new THREE.Vector3(0.45 + side * 0.82, 0.44, zWire),
          new THREE.Vector3(0.45 + side * 1.15, 0.72, zWire),
          new THREE.Vector3(0.45 + side * 1.48, 0.21, zWire),
        ];
        const curve = new THREE.CatmullRomCurve3(pts);
        const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.012, 8, false), goldMat);
        ctrlStation.add(wire);
      });
    }
    scene.add(ctrlStation);

    // =========================================================================
    // STATION 3 (x = +3.2): MONOLITHIC NAND DIE + HELICAL CHARGE PUMPS + 8 CELLS
    // =========================================================================
    const arrayStation = new THREE.Group();
    arrayStation.position.set(3.2, 0.1, 0);

    const nandDieSub = new THREE.Mesh(createRoundedBoxGeometry(5.8, 0.24, 4.8, 0.07, 4), siliconMat);
    nandDieSub.position.y = 0.12;
    nandDieSub.castShadow = true;
    nandDieSub.receiveShadow = true;
    arrayStation.add(nandDieSub);

    // 3 On-Die CMOS MIM Charge-Pump Capacitor Stages stepping 3.3V -> 18.0V (solid planar architecture)
    const pumpStages = [];
    const pumpMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.15,
      roughness: 0.2,
      metalness: 0.92,
    });
    for (let k = 0; k < 3; k++) {
      const capHeight = 0.24 + k * 0.12;
      const base = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.08, 0.72, 0.02, 2), darkMetalMat);
      base.position.set(-2.05, 0.28, -1.25 + k * 0.92);
      const capBlock = new THREE.Mesh(createRoundedBoxGeometry(0.54, capHeight, 0.56, 0.03, 3), pumpMat);
      capBlock.position.set(-2.05, 0.32 + capHeight / 2, -1.25 + k * 0.92);
      capBlock.castShadow = true;
      arrayStation.add(base, capBlock);
      pumpStages.push(capBlock);
    }

    // 8 Multi-Layer 3D NAND Cell Towers Sharing Continuous Copper Word Line
    const wordLineBus = new THREE.Mesh(createRoundedBoxGeometry(4.15, 0.11, 0.55, 0.03, 3), copperMat);
    wordLineBus.position.set(0.65, 1.04, 0.2);
    wordLineBus.castShadow = true;
    arrayStation.add(wordLineBus);

    const cellHighlightRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.30, 0.025, 14, 32),
      new THREE.MeshBasicMaterial({ color: 0x0284c7 })
    );
    cellHighlightRing.rotation.x = Math.PI / 2;
    arrayStation.add(cellHighlightRing);

    const cellFgMeshes = [];
    for (let c = 0; c < 8; c++) {
      const cx = -1.1 + c * 0.50;
      const cz = 0.2;
      const oxide = new THREE.Mesh(
        createRoundedBoxGeometry(0.34, 0.09, 0.44, 0.015, 2),
        new THREE.MeshPhysicalMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72, roughness: 0.1 })
      );
      oxide.position.set(cx, 0.30, cz);

      const fg = new THREE.Mesh(
        createRoundedBoxGeometry(0.34, 0.24, 0.44, 0.025, 3),
        new THREE.MeshStandardMaterial({
          color: 0xd97706,
          emissive: new THREE.Color(0xb45309),
          emissiveIntensity: 0.15,
          roughness: 0.28,
          metalness: 0.86,
        })
      );
      fg.position.set(cx, 0.49, cz);
      fg.castShadow = true;

      const ono = new THREE.Mesh(
        createRoundedBoxGeometry(0.36, 0.09, 0.46, 0.015, 2),
        new THREE.MeshPhysicalMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.72 })
      );
      ono.position.set(cx, 0.68, cz);

      const via = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.25, 16), darkMetalMat);
      via.position.set(cx, 0.86, cz);

      arrayStation.add(oxide, fg, ono, via);
      cellFgMeshes.push(fg);
    }
    scene.add(arrayStation);

    // =========================================================================
    // STATION 4 (x = +10.4): NANOSCALE CUTAWAY MOSFET & QUANTUM TUNNELING CHAMBER
    // =========================================================================
    const nanoStation = new THREE.Group();
    nanoStation.position.set(10.4, 0.1, 0);

    const nanoSub = new THREE.Mesh(createRoundedBoxGeometry(3.6, 0.48, 3.0, 0.06, 4), siliconMat);
    nanoSub.position.y = 0.24;
    nanoSub.castShadow = true;
    nanoStation.add(nanoSub);

    const nanoChan = new THREE.Mesh(
      createRoundedBoxGeometry(2.1, 0.08, 1.0, 0.02, 2),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, emissive: 0x0d9488, emissiveIntensity: 0.25, transparent: true, opacity: 0.88 })
    );
    nanoChan.position.y = 0.52;
    nanoStation.add(nanoChan);

    const nanoOxide = new THREE.Mesh(
      createRoundedBoxGeometry(2.15, 0.15, 1.0, 0.02, 2),
      new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transmission: 0.65, transparent: true, opacity: 0.72, roughness: 0.08 })
    );
    nanoOxide.position.y = 0.65;
    nanoStation.add(nanoOxide);

    const nanoFgMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.12,
      roughness: 0.26,
      metalness: 0.86,
      bumpMap: polyTex.bumpMap,
      bumpScale: 0.014,
      transparent: true,
      opacity: 0.44, // Optical Cutaway so tunneling & trapped electrons shine clearly!
    });
    const nanoFg = new THREE.Mesh(createRoundedBoxGeometry(2.1, 0.36, 1.0, 0.04, 3), nanoFgMat);
    nanoFg.position.y = 0.94;
    nanoStation.add(nanoFg);

    const nanoOno = new THREE.Mesh(
      createRoundedBoxGeometry(2.18, 0.11, 1.06, 0.02, 2),
      new THREE.MeshPhysicalMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.42 })
    );
    nanoOno.position.y = 1.20;
    nanoStation.add(nanoOno);

    const nanoCg = new THREE.Mesh(
      createRoundedBoxGeometry(3.2, 0.24, 1.15, 0.04, 3),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.25, metalness: 0.88, transparent: true, opacity: 0.38 })
    );
    nanoCg.position.y = 1.40;
    nanoStation.add(nanoCg);

    // Flush Copper Control Gate Pad on Word Line
    const nanoCgPad = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.04, 0.42, 0.012, 2), copperMat);
    nanoCgPad.position.set(1.25, 1.54, 0);
    nanoStation.add(nanoCgPad);

    // Bit Data Stream Packets flowing across Stations 1 -> 2 -> 3
    const busPackets = [];
    for (let p = 0; p < 28; p++) {
      const pkt = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: p % 3 === 0 ? glowAmber : glowCyan, transparent: true, opacity: 0.95 })
      );
      pkt.scale.set(0.24, 0.24, 1);
      pkt.userData = {
        u: p / 28,
        speed: 0.14 + (p % 4) * 0.02,
        zLane: [-0.28, -0.09, 0.09, 0.28][p % 4],
      };
      scene.add(pkt);
      busPackets.push(pkt);
    }

    // Tunneling Electron Flux inside NanoStation
    const tunnelPackets = [];
    for (let t = 0; t < 20; t++) {
      const sp = new THREE.Group();
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowCyan, transparent: true, opacity: 0.95 }));
      halo.scale.set(0.20, 0.20, 1);
      sp.add(sphere, halo);
      sp.userData = {
        progress: t / 20,
        speed: 0.45 + (t % 4) * 0.12,
        bx: ((t % 5) - 2) * 0.35,
        bz: (Math.floor(t / 5) - 1.5) * 0.20,
      };
      nanoStation.add(sp);
      tunnelPackets.push(sp);
    }

    // Trapped Floating Gate Electrons inside NanoStation
    const trappedSprites = [];
    for (let e = 0; e < 24; e++) {
      const tr = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowAmber, transparent: true, opacity: 0.95 }));
      halo.scale.set(0.19, 0.19, 1);
      tr.add(core, halo);
      tr.userData = {
        bx: ((e % 6) - 2.5) * 0.28,
        by: ((Math.floor(e / 6) % 2) - 0.5) * 0.14,
        bz: (Math.floor(e / 12) - 0.5) * 0.36,
        phase: e * 0.85,
      };
      nanoStation.add(tr);
      trappedSprites.push(tr);
    }

    // Channel Carriers inside NanoStation (showing active conduction vs Pinch-off repulsion in Stage 11)
    const chanCarriers = [];
    for (let c = 0; c < 18; c++) {
      const ch = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowGreen, transparent: true, opacity: 0.92 }));
      ch.scale.set(0.18, 0.18, 1);
      ch.userData = {
        zProgress: c / 18,
        bx: ((c % 6) - 2.5) * 0.30,
        dir: 1,
      };
      nanoStation.add(ch);
      chanCarriers.push(ch);
    }

    scene.add(nanoStation);

    const hardwareCallouts = [
      { id: 'phone', title: 'Smartphone & CMOS', sub: '24-bit RGB Capture', color: '#0284c7', pos: new THREE.Vector3(-11.4, 2.32, -0.35) },
      { id: 'bus', title: 'Copper Data Bus', sub: 'DMA Bit Stream', color: '#d97706', pos: new THREE.Vector3(-7.8, 0.35, 0.0) },
      { id: 'dram', title: 'LPDDR5X Cache', sub: 'VFS Page Buffer', color: '#475569', pos: new THREE.Vector3(-5.55, 0.72, -1.25) },
      { id: 'asic', title: 'UFS 4.0 Controller', sub: 'FTL L2P Mapping', color: '#0284c7', pos: new THREE.Vector3(-3.75, 0.80, -0.25) },
      { id: 'ecc', title: 'SECDED (8,4) ECC', sub: 'Parity Encoder', color: '#7c3aed', pos: new THREE.Vector3(-3.75, 0.90, 0.65) },
      { id: 'pump', title: 'CMOS Charge Pump', sub: '3.3V ➔ 18.0V Step-Up', color: '#d97706', pos: new THREE.Vector3(1.15, 1.05, -0.35) },
      { id: 'array', title: '8-Cell Wordline Array', sub: 'Active SLC Page', color: '#0f766e', pos: new THREE.Vector3(3.85, 1.25, 0.2) },
      { id: 'mosfet', title: 'NAND MOSFET Cell', sub: 'Tunnel Oxide & Poly-1', color: '#b45309', pos: new THREE.Vector3(10.4, 1.75, 0.0) },
    ];
    const tmpProj = new THREE.Vector3();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', onResize);

    let frameId;
    let frameTick = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const tgtPosVec = new THREE.Vector3();
    const tgtLookVec = new THREE.Vector3();

    const animate = (now) => {
      frameId = requestAnimationFrame(animate);
      frameTick++;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const st = stateRef.current;
      const stageIdx = Math.max(0, Math.min(11, st.stage - 1));
      const shot = STAGE_CAMERAS[stageIdx];

      // Smooth video-editing fly-through camera
      if (st.autoFollowCam) {
        tgtPosVec.set(...shot.pos);
        tgtLookVec.set(...shot.target);
        camera.position.lerp(tgtPosVec, 0.075);
        orbit.target.lerp(tgtLookVec, 0.075);
        camera.fov += (shot.fov - camera.fov) * 0.075;
        camera.updateProjectionMatrix();
      }
      orbit.update();

      // Highlight active cell ring on Station 3
      const ac = Math.max(0, Math.min(7, st.activeCell || 0));
      cellHighlightRing.position.set(-1.1 + ac * 0.50, 0.25, 0.2);
      cellHighlightRing.scale.setScalar(1.0 + Math.sin(elapsed * 5) * 0.08);
      cellFgMeshes.forEach((m, idx) => {
        m.material.emissiveIntensity = idx === ac ? 0.45 + Math.sin(elapsed * 4) * 0.15 : 0.12;
      });

      // Glow Charge Pump Stages during Stages 7-10
      const pumpActive = st.stage >= 7 && st.stage <= 10;
      pumpMat.emissiveIntensity = pumpActive ? 0.55 + Math.sin(elapsed * 7) * 0.25 : 0.12;
      pumpStages.forEach((stageMesh, k) => {
        stageMesh.scale.y = pumpActive ? 1.0 + Math.sin(elapsed * 6 + k) * 0.08 : 1.0;
      });

      // Animate Data Packets streaking from Phone -> UFS Controller -> NAND Array
      busPackets.forEach((pkt) => {
        pkt.userData.u = (pkt.userData.u + dt * pkt.userData.speed) % 1.0;
        const xPos = -10.8 + pkt.userData.u * 14.5;
        pkt.position.set(xPos, 0.24 + Math.sin(pkt.userData.u * Math.PI * 10 + elapsed * 4) * 0.04, pkt.userData.zLane);
      });

      // Animate Tunneling packets when Stage >= 9 (active at Stage 9/isTunnelling)
      const activeTunnel = st.isTunnelling || st.stage === 9;
      tunnelPackets.forEach((sp) => {
        sp.visible = activeTunnel;
        if (sp.visible) {
          sp.userData.progress = (sp.userData.progress + dt * sp.userData.speed) % 1.0;
          const t = sp.userData.progress;
          sp.position.set(
            sp.userData.bx + Math.sin(t * Math.PI * 4 + elapsed * 5) * 0.04,
            0.54 + t * 0.44,
            sp.userData.bz
          );
          sp.children[1].material.opacity = Math.sin(t * Math.PI) * 0.95;
        }
      });

      // Animate Trapped Charge Cloud inside Poly-1
      const hasTrapped = st.stage >= 9 || st.storedChargeFc > 0.1;
      const trapCount = st.stage >= 10 || st.isVerified ? 24 : st.stage === 9 ? 14 : 0;
      nanoFgMat.emissiveIntensity = hasTrapped ? 0.32 : 0.10;
      trappedSprites.forEach((tr, i) => {
        tr.visible = i < trapCount;
        if (tr.visible) {
          tr.position.set(
            tr.userData.bx + Math.cos(elapsed * 1.4 + tr.userData.phase) * 0.04,
            0.94 + tr.userData.by + Math.sin(elapsed * 2.2 + tr.userData.phase) * 0.03,
            tr.userData.bz + Math.sin(elapsed * 1.1 + tr.userData.phase) * 0.04
          );
        }
      });

      // Animate Channel Carriers (drift right through when erased, bounce/pinch off when Stage >= 10!)
      const pinched = st.stage >= 10 || st.isVerified;
      chanCarriers.forEach((ch) => {
        if (pinched) {
          ch.userData.zProgress += dt * 0.85 * ch.userData.dir;
          if (ch.userData.zProgress > 1) {
            ch.userData.zProgress = 1;
            ch.userData.dir = -1;
          } else if (ch.userData.zProgress < 0) {
            ch.userData.zProgress = 0;
            ch.userData.dir = 1;
          }
          const zp = -0.9 + ch.userData.zProgress * 0.55;
          ch.position.set(ch.userData.bx, 0.52, zp);
          ch.material.map = glowAmber;
        } else {
          ch.userData.zProgress = (ch.userData.zProgress + dt * 0.72) % 1.0;
          ch.position.set(ch.userData.bx, 0.52, -0.9 + ch.userData.zProgress * 1.8);
          ch.material.map = glowGreen;
        }
      });

      renderer.render(scene, camera);

      if (frameTick % 2 === 0 && container.clientWidth > 0 && container.clientHeight > 0) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const visible = [];
        hardwareCallouts.forEach((c) => {
          tmpProj.copy(c.pos).project(camera);
          if (tmpProj.z > 0 && tmpProj.z < 1) {
            const sx = (tmpProj.x * 0.5 + 0.5) * cw;
            const sy = (-tmpProj.y * 0.5 + 0.5) * ch;
            if (sx > 65 && sx < cw - 65 && sy > 52 && sy < ch - 28) {
              visible.push({ ...c, x: sx, y: sy });
            }
          }
        });
        setStationPins(visible);
      }
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      orbit.removeEventListener('start', onOrbitStart);
      orbit.dispose();
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      cleanupEnv();
      renderer.dispose();
    };
  }, []);

  const currentShot = STAGE_CAMERAS[Math.max(0, Math.min(11, stage - 1))];

  return (
    <div
      ref={wrapperRef}
      style={{
        position: isMaximized ? 'fixed' : 'relative',
        inset: isMaximized ? 0 : 'auto',
        zIndex: isMaximized ? 99999 : 1,
        width: isMaximized ? '100vw' : '100%',
        height: isMaximized ? '100vh' : '100%',
        background: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Camera Director Overlay Bar */}
      <div
        style={{
          position: 'absolute',
          top: '10px',
          left: '12px',
          right: '12px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          pointerEvents: 'none',
          zIndex: 5,
        }}
      >
        <div
          style={{
            background: 'rgba(255,255,255,0.94)',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            padding: '5px 10px',
            fontSize: '0.74rem',
            fontWeight: 800,
            color: '#000000',
            pointerEvents: 'auto',
          }}
        >
          🎥 {currentShot.label}
        </div>
        <div style={{ display: 'flex', gap: '6px', pointerEvents: 'auto' }}>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              background: showLabels ? '#f1f5f9' : '#ffffff',
              color: '#000000',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {showLabels ? '🏷 Names: ON' : '🏷 Names: OFF'}
          </button>
          <button
            type="button"
            onClick={() => setAutoFollowCam(true)}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: autoFollowCam ? '1px solid #0284c7' : '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#000000',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {autoFollowCam ? 'Auto-Track: ON' : 'Reset Director Cam'}
          </button>
          <button
            type="button"
            onClick={toggleMaximize}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: '1px solid #000000',
              background: '#ffffff',
              color: '#000000',
              fontSize: '0.72rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {isMaximized ? '🗗 EXIT' : '⛶ MAXIMIZE'}
          </button>
        </div>
      </div>

      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {/* Crisp Projected Hardware Component Callouts */}
      {showLabels && stationPins.length > 0 && (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
          {stationPins.map((pin) => (
            <div
              key={pin.id}
              style={{
                position: 'absolute',
                left: `${pin.x}px`,
                top: `${Math.max(46, pin.y - 36)}px`,
                transform: 'translate(-50%, -100%)',
                background: 'rgba(255,255,255,0.94)',
                border: `1.5px solid ${pin.color}`,
                borderRadius: '6px',
                padding: '3px 8px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                whiteSpace: 'nowrap',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '0.70rem', fontWeight: 800, color: '#000000', lineHeight: 1.2 }}>
                {pin.title}
              </div>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: pin.color, lineHeight: 1.2 }}>
                {pin.sub}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
