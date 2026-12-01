import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { calculateTunneling } from '../core/physics.js';
import {
  setupStudioEnvironment,
  createGlowSpriteTexture,
  createPolysiliconTextures,
  createSiliconWaferTextures,
  createBrushedMetalTextures,
  createOnoStrataTexture,
  createRoundedBoxGeometry,
  createStudioOrbitControls,
  createWaferChuckPedestal,
  sampleCameraSequence,
} from '../core/threeStudio.js';

export const COMPONENT_DETAILS = {
  control_gate: {
    id: 'control_gate',
    name: 'Control Gate & Word Line',
    shortName: 'Control Gate',
    badgeSub: 'Poly-2 · Wordline Gate',
    material: 'Poly-2 / Tungsten Silicide (WSiₓ) Strap',
    spec: '70 nm Word Line thickness · Brushed refractory shunt',
    color: '#475569',
    colorHex: 0x475569,
    side: 'right',
    slotIndex: 0,
    func: 'Continuous Word Line electrode running perpendicular to the bitline strings, wrapping into inter-cell valleys.',
    role: 'Applies ISPP programming pulses (14V–20V) to establish a vertical electric field across the oxide for Fowler–Nordheim tunneling.',
    desc: 'Top electrode connected to the memory Word Line. Wraps around the floating gate shoulders to provide a high gate coupling ratio (GCR ≈ 0.65–0.75).',
  },
  ipd: {
    id: 'ipd',
    name: 'Inter-Poly Dielectric (IPD)',
    shortName: 'Inter-Poly Dielectric',
    badgeSub: 'ONO 3-Layer Block',
    material: 'Oxide-Nitride-Oxide (ONO) 3-Layer Stack',
    spec: '17.0 nm Physical (5nm SiO₂ / 7nm Si₃N₄ / 5nm SiO₂) · 13.6 nm EOT',
    color: '#7c3aed',
    colorHex: 0x8b5cf6,
    side: 'right',
    slotIndex: 1,
    func: 'Conformal saddle dielectric wrapping the top face and upper shoulders of the floating gate.',
    role: 'Provides high capacitive coupling to the control gate while preventing stored electrons from leaking upward during retention.',
    desc: 'High-integrity ONO composite stack. The middle Si₃N₄ layer provides a high dielectric constant (κ ≈ 7.5), yielding an Effective Oxide Thickness (EOT) of ~13.6 nm from 17.0 nm of physical material.',
  },
  floating_gate: {
    id: 'floating_gate',
    name: 'Floating Gate',
    shortName: 'Floating Gate',
    badgeSub: 'Poly-1 · Charge Trap',
    material: 'Phosphorus-doped Polycrystalline Silicon (Poly-1)',
    spec: '45 nm physical gate length · 40 nm height · Isolated Conductor',
    color: '#b45309',
    colorHex: 0xb45309,
    side: 'right',
    slotIndex: 2,
    func: 'Electrically isolated conductive charge reservoir completely surrounded by high-integrity dielectrics.',
    role: 'Stores negative electrical charge (electrons). Trapped charge screens the channel, shifting the transistor threshold voltage (Vt) to encode binary data.',
    desc: 'Isolated doped polysilicon island with slightly tapered RIE sidewalls (87°) and rounded shoulders. Trapped electrons remain contained without continuous power.',
  },
  drain: {
    id: 'drain',
    name: 'Drain Region & Bit Line Via',
    shortName: 'Drain (n+)',
    badgeSub: 'Bitline Sense Well',
    material: 'n+ Arsenic-doped Silicon + NiSi Cap + W/TiN Contact',
    spec: '100 nm Gaussian junction depth · M1 Bit Line contact',
    color: '#1e3a8a',
    colorHex: 0x1e3a8a,
    side: 'right',
    slotIndex: 3,
    func: 'Heavily doped n-type carrier collector embedded inside the monocrystalline silicon substrate.',
    role: 'Connects to the column sense amplifier via conical tungsten contact plugs and M1 Bit Line bus, sensing drain current during reads.',
    desc: 'Self-aligned n+ diffusion region with curved metallurgical junction contours and Nickel Silicide (NiSi) ohmic contact surface.',
  },
  source: {
    id: 'source',
    name: 'Source Region & CSL Via',
    shortName: 'Source (n+)',
    badgeSub: 'CSL Electron Supply',
    material: 'n+ Arsenic-doped Silicon + NiSi Cap + W/TiN Contact',
    spec: '100 nm Gaussian junction depth · Common Source Line',
    color: '#1e3a8a',
    colorHex: 0x1e3a8a,
    side: 'left',
    slotIndex: 0,
    func: 'Heavily doped n-type electron reservoir embedded inside the silicon substrate.',
    role: 'Supplies electrons into the channel during read operations and supports self-boost channel inhibit during unselected write cycles.',
    desc: 'Self-aligned n+ diffusion region with curved sub-junction boundaries extending laterally underneath the gate oxide edges.',
  },
  channel: {
    id: 'channel',
    name: 'Silicon Inversion Channel',
    shortName: 'Inversion Channel',
    badgeSub: 'p-Si Current Path',
    material: 'p-Type Silicon Surface Inversion Layer',
    spec: '10 nm inversion depth · 45 nm effective gate length (Leff)',
    color: '#0d9488',
    colorHex: 0x0d9488,
    side: 'left',
    slotIndex: 1,
    func: 'Surface semiconductor conduction bridge formed between Source and Drain beneath the gate oxide.',
    role: 'Supplies cold conduction electrons for Fowler–Nordheim tunneling under high gate bias, and conducts read current when Vg > Vt.',
    desc: 'Bias-dependent surface inversion zone bridging Source and Drain. Visually pinches off when floating-gate negative charge shifts Vt above Vg.',
  },
  tunnel_oxide: {
    id: 'tunnel_oxide',
    name: 'Tunnel Oxide',
    shortName: 'Tunnel Oxide',
    badgeSub: '9 nm SiO₂ Barrier',
    material: 'Thermally Grown Silicon Dioxide (SiO₂)',
    spec: '9.0 nm physical thickness · 3.1 eV barrier (φB) · IOR 1.46',
    color: '#0284c7',
    colorHex: 0x7dd3fc,
    side: 'left',
    slotIndex: 2,
    func: 'Ultra-thin, atomically uniform insulating barrier separating the silicon channel from the floating gate.',
    role: 'Blocks classical electrons at low bias. Under high field (>0.8 GV/m), tilts into a triangular barrier permitting Fowler–Nordheim tunneling.',
    desc: 'Atomically uniform thermal SiO₂ dielectric layer. Vertically magnified ~3.5× relative to wafer bulk for clear barrier & wavefunction inspection.',
  },
  substrate: {
    id: 'substrate',
    name: 'Silicon Substrate & STI',
    shortName: 'Silicon Substrate',
    badgeSub: 'p-Type Wafer Body',
    material: 'p-Type Monocrystalline Silicon (100) + STI Oxide',
    spec: 'Boron-doped (10¹⁶ cm⁻³) · Active Mesa & HDP STI Trenches',
    color: '#334155',
    colorHex: 0x334155,
    side: 'left',
    slotIndex: 3,
    func: 'Continuous monocrystalline semiconductor wafer body supporting all active regions and STI isolation.',
    role: 'Forms p-n junctions with source/drain wells and maintains substrate ground bias (0V) to establish the vertical oxide drop.',
    desc: 'Continuous monocrystalline silicon wafer featuring raised Active Area (AA) mesa flanked by recessed Shallow Trench Isolation (STI) oxide.',
  },
};

export const STAGE_DESCRIPTIONS = [
  {
    stage: 1,
    title: 'Shot 1 · Thermodynamic Equilibrium',
    desc: 'Unbiased device on metrology wafer chuck. Thermal electrons oscillate in n+ Source & Drain wells; flat energy bands block tunneling.',
    subtitle: 'Zero gate bias · Neutral floating gate · Vt ≈ 0.45 V (Logical Erased "1")',
  },
  {
    stage: 2,
    title: 'Shot 2 · High-Field & Gate Polarization',
    desc: 'ISPP programming voltage on Control Gate drops ~72% across the 9 nm oxide, tilting the barrier and forming vertical field lines (>0.8 GV/m).',
    subtitle: 'Vox = 0.72 · (Vg - 1.2) · Vertical electric field tilts SiO₂ into triangular barrier',
  },
  {
    stage: 3,
    title: 'Shot 3 · Channel Inversion & Carrier Drift',
    desc: 'Inversion electrons surge from Source across the surface channel while incident & reflected de Broglie wavepackets interfere at the oxide wall.',
    subtitle: 'Active channel conduction · Real-time incident/reflected interference Ψ(x,t)',
  },
  {
    stage: 4,
    title: 'Shot 4 · Fowler–Nordheim Quantum Tunneling',
    desc: 'Evanescent wave amplitude decays exponentially through the thin triangular SiO₂ barrier, injecting hot electrons straight into Poly-1.',
    subtitle: 'J_FN = A_FN · F² · exp(-B_FN / F) · Direct quantum tunneling flux into Floating Gate',
  },
  {
    stage: 5,
    title: 'Shot 5 · Charge Storage & Channel Pinch-Off',
    desc: 'Stored negative charge screens the channel and pushes threshold voltage Vt upward—deflecting incoming read electrons backward at the barrier.',
    subtitle: 'ΔVt = ΔQ / Ccg · Trapped electrons repel channel carriers (Logical Programmed "0")',
  },
  {
    stage: 6,
    title: 'Shot 6 · Non-Volatile Quantum Retention',
    desc: 'Gate bias drops to 0V. Full 3.1 eV SiO₂ and 17 nm ONO barriers confine electrons inside Poly-1 for years without continuous power.',
    subtitle: 'Retained quantum well · Sense comparator locks bit "0" vs erased "1"',
  },
];

// Video-editing 6-shot camera director sequence across normalized timeline [0..1]
const DIRECTOR_CAMERA_KEYFRAMES = [
  { t: 0.00, pos: [6.4, 3.8, 7.2], target: [0.0, 0.75, 0.0], fov: 35 },
  { t: 0.16, pos: [5.4, 4.1, 5.2], target: [0.0, 1.05, 0.0], fov: 33 },
  { t: 0.34, pos: [4.2, 2.3, 4.6], target: [0.0, 0.85, 0.15], fov: 31 },
  { t: 0.54, pos: [4.7, 1.55, 1.95], target: [0.0, 0.98, 0.0], fov: 28 },
  { t: 0.76, pos: [4.1, 2.15, 3.3], target: [0.0, 1.15, 0.0], fov: 30 },
  { t: 1.00, pos: [6.0, 3.4, 6.4], target: [0.0, 0.82, 0.0], fov: 35 },
];

function createCurvedDiffusionGeometry(width, peakDepth, length, zCenter, sigma = 0.32) {
  const geom = new THREE.BufferGeometry();
  const xSegs = 16;
  const zSegs = 24;
  const positions = [];
  const indices = [];
  const hw = width / 2;
  const hl = length / 2;

  for (let iz = 0; iz <= zSegs; iz++) {
    const zNorm = iz / zSegs;
    const z = -hl + zNorm * length;
    const dist = z - (zCenter || 0);
    const depth = peakDepth * Math.exp(-(dist * dist) / (2 * sigma * sigma));

    for (let ix = 0; ix <= xSegs; ix++) {
      const x = -hw + (ix / xSegs) * width;
      positions.push(x, 0.85, z);
      positions.push(x, 0.85 - depth, z);
    }
  }

  const stride = (xSegs + 1) * 2;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const p1 = iz * stride + ix * 2;
      const p2 = p1 + 2;
      const p3 = (iz + 1) * stride + ix * 2;
      const p4 = p3 + 2;
      indices.push(p1, p3, p2, p2, p3, p4);
      indices.push(p1 + 1, p2 + 1, p3 + 1, p2 + 1, p4 + 1, p3 + 1);
    }
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createTaperedFloatingGateGeometry(w, h, d) {
  const shape = new THREE.Shape();
  const hwBot = w / 2;
  const hwTop = w / 2 - 0.045;
  const r = 0.04;

  shape.moveTo(-hwBot, -h / 2);
  shape.lineTo(hwBot, -h / 2);
  shape.lineTo(hwTop + 0.02, h / 2 - r);
  shape.quadraticCurveTo(hwTop + 0.02, h / 2, hwTop - r, h / 2);
  shape.lineTo(-hwTop + r, h / 2);
  shape.quadraticCurveTo(-hwTop - 0.02, h / 2, -hwTop - 0.02, h / 2 - r);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: d - 0.06,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  geom.center();
  return geom;
}

function createOnoSaddleGeometry(fgWidth, fgDepth, onoThickness, wrapDownHeight) {
  const shape = new THREE.Shape();
  const hw = fgWidth / 2 + 0.015;
  const ot = onoThickness;

  shape.moveTo(-hw - ot, -wrapDownHeight);
  shape.lineTo(-hw - ot, ot);
  shape.quadraticCurveTo(-hw - ot, ot + ot, -hw, ot + ot);
  shape.lineTo(hw, ot + ot);
  shape.quadraticCurveTo(hw + ot, ot + ot, hw + ot, ot);
  shape.lineTo(hw + ot, -wrapDownHeight);
  shape.lineTo(hw, -wrapDownHeight);
  shape.lineTo(hw, 0);
  shape.lineTo(-hw, 0);
  shape.lineTo(-hw, -wrapDownHeight);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: fgDepth + 0.05,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  geom.rotateY(Math.PI / 2);
  geom.center();
  return geom;
}

function createNitrideSpacerGeometry(width, height, thickness, isFront) {
  const shape = new THREE.Shape();
  if (isFront) {
    shape.moveTo(0, 0);
    shape.lineTo(thickness, 0);
    shape.quadraticCurveTo(thickness * 0.28, height * 0.22, 0, height);
    shape.closePath();
  } else {
    shape.moveTo(0, 0);
    shape.lineTo(-thickness, 0);
    shape.quadraticCurveTo(-thickness * 0.28, height * 0.22, 0, height);
    shape.closePath();
  }
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.01,
    bevelThickness: 0.01,
  });
  geom.rotateY(Math.PI / 2);
  geom.center();
  return geom;
}

export default function TransistorScene({
  oxideThicknessNm = 9.0,
  gateVoltageV = 10,
  storedChargeFc = 0,
  selectedComponent = 'tunnel_oxide',
  onSelectComponent,
  viewMode = 'assembled', // 'assembled' | 'exploded' | 'cross_section'
  onViewModeChange,
  stage = 1,
  showField = false,
  showWave = false,
  isTunnelling = false,
  pulseTrigger = 0,
  resetTrigger = 0,
  selected,
  onSelect,
  resetKey,
}) {
  const outerWrapperRef = useRef(null);
  const containerRef = useRef(null);

  const activeSelected = selectedComponent || selected || 'tunnel_oxide';
  const handleSelectCallback = onSelectComponent || onSelect;
  const selectCallbackRef = useRef(handleSelectCallback);
  selectCallbackRef.current = handleSelectCallback;
  const lastStageRef = useRef(stage);

  const [isMaximized, setIsMaximized] = useState(false);
  const [opticalCutaway, setOpticalCutaway] = useState(true); // Default optical cutaway so internal electrons are ALWAYS visible
  const [crossSectionAxis, setCrossSectionAxis] = useState('bitline'); // 'bitline' | 'wordline'
  const [isPlaying, setIsPlaying] = useState(true); // Smooth documentary playback on load
  const [autoDirectorCamera, setAutoDirectorCamera] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [timelineProgress, setTimelineProgress] = useState(() => Math.max(0, Math.min(0.99, (stage - 1) / 6)));
  const [activeStageIndex, setActiveStageIndex] = useState(Math.max(0, Math.min(5, stage - 1)));
  const [showLabels, setShowLabels] = useState(true);
  const [showInspectionCard, setShowInspectionCard] = useState(false);
  const [labelCoords, setLabelCoords] = useState({});
  const [containerSize, setContainerSize] = useState({ width: 820, height: 560 });

  const activeComp = useMemo(() => {
    return COMPONENT_DETAILS[activeSelected] || COMPONENT_DETAILS.tunnel_oxide;
  }, [activeSelected]);

  const currentStageInfo = STAGE_DESCRIPTIONS[activeStageIndex] || STAGE_DESCRIPTIONS[0];

  // Live Quantum & Electrostatics Physics Solver from physics.js
  const physicsData = useMemo(() => {
    const effVg = activeStageIndex >= 1 && activeStageIndex <= 3
      ? Math.max(gateVoltageV, 16.5)
      : activeStageIndex === 5
        ? 0
        : gateVoltageV;
    const solver = calculateTunneling({
      gateV: effVg,
      oxideNm: oxideThicknessNm,
      barrierEv: 3.1,
      energyEv: 1.0,
      effectiveMass: 0.5,
    });
    const effCharge = activeStageIndex >= 4 ? Math.max(storedChargeFc, 0.72) : storedChargeFc;
    const vtV = 0.45 + effCharge / 0.25;
    const vtShiftV = effCharge / 0.25;
    const isConducting = effVg >= vtV + 0.5;
    const isPinchedOff = effCharge >= 0.45 && effVg < vtV + 0.35;
    const tunnelingActive = isTunnelling || activeStageIndex === 3 || (solver.fieldVm / 1e9 >= 0.75 && effVg > 8);
    return {
      ...solver,
      effVg,
      effCharge,
      fieldGvm: solver.fieldVm / 1e9,
      vtV,
      vtShiftV,
      isConducting,
      isPinchedOff,
      tunnelingActive,
    };
  }, [gateVoltageV, oxideThicknessNm, storedChargeFc, activeStageIndex, isTunnelling]);

  const nativeFsRef = useRef(false);

  const toggleMaximize = async () => {
    const el = outerWrapperRef.current;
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
          // Fixed CSS fallback exits cleanly regardless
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
      if (e.key === 'Escape' && isMaximized) {
        setIsMaximized(false);
      }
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

  const simRef = useRef({
    oxideNm: oxideThicknessNm,
    gateV: gateVoltageV,
    chargeFc: storedChargeFc,
    viewMode,
    opticalCutaway,
    crossSectionAxis,
    selectedComp: activeSelected,
    showField,
    showWave,
    tunnelling: isTunnelling,
    pulseFlash: 0,
    isPlaying,
    autoDirectorCamera,
    playbackSpeed,
    timelineProgress,
    stageIdx: activeStageIndex,
    physics: physicsData,
    setTimelineProgress,
    setStageIdx: setActiveStageIndex,
    setAutoDirectorCamera,
  });

  useEffect(() => {
    simRef.current.oxideNm = oxideThicknessNm;
    simRef.current.gateV = gateVoltageV;
    simRef.current.chargeFc = storedChargeFc;
    simRef.current.viewMode = viewMode;
    simRef.current.opticalCutaway = opticalCutaway;
    simRef.current.crossSectionAxis = crossSectionAxis;
    simRef.current.selectedComp = activeSelected;
    simRef.current.showField = showField;
    simRef.current.showWave = showWave;
    simRef.current.tunnelling = isTunnelling;
    simRef.current.isPlaying = isPlaying;
    simRef.current.autoDirectorCamera = autoDirectorCamera;
    simRef.current.playbackSpeed = playbackSpeed;
    simRef.current.physics = physicsData;
  }, [
    oxideThicknessNm,
    gateVoltageV,
    storedChargeFc,
    viewMode,
    opticalCutaway,
    crossSectionAxis,
    activeSelected,
    showField,
    showWave,
    isTunnelling,
    isPlaying,
    autoDirectorCamera,
    playbackSpeed,
    physicsData,
  ]);

  useEffect(() => {
    if (stage !== lastStageRef.current) {
      lastStageRef.current = stage;
      const idx = Math.max(0, Math.min(5, stage - 1));
      setActiveStageIndex(idx);
      const p = idx / 6 + 0.04;
      setTimelineProgress(p);
      simRef.current.timelineProgress = p;
      simRef.current.stageIdx = idx;
    }
  }, [stage]);

  useEffect(() => {
    simRef.current.stageIdx = activeStageIndex;
  }, [activeStageIndex]);

  useEffect(() => {
    if (pulseTrigger > 0) {
      simRef.current.pulseFlash = 1.0;
    }
  }, [pulseTrigger]);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);

    const width = container.clientWidth || 820;
    const height = container.clientHeight || 560;
    setContainerSize({ width, height });

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(6.4, 3.8, 7.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.localClippingEnabled = true;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const cleanupEnv = setupStudioEnvironment(scene, renderer, 0.88);
    const orbit = createStudioOrbitControls(camera, renderer.domElement, [0, 0.82, 0]);
    const onOrbitStart = () => {
      simRef.current.autoDirectorCamera = false;
      setAutoDirectorCamera(false);
    };
    orbit.addEventListener('start', onOrbitStart);

    // Clipping planes for architectural Cross-Section slicing
    const clipBitline = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.18);
    const clipWordline = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.18);

    // Studio cleanroom lighting
    scene.add(new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 0.72));
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    keyLight.position.set(7.5, 11.5, 8.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.78);
    fillLight.position.set(-8.0, 5.5, 4.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfef3c7, 0.95);
    rimLight.position.set(-2.5, 7.5, -8.5);
    scene.add(rimLight);

    // Cleanroom metrology wafer chuck pedestal underneath device
    const waferChuck = createWaferChuckPedestal({ radiusX: 3.1, radiusZ: 2.35, yTop: -0.02 });
    scene.add(waferChuck);

    // Subtle scientific grid on metrology bench
    const floorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShadowMaterial({ opacity: 0.12 })
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = -0.30;
    floorShadow.receiveShadow = true;
    scene.add(floorShadow);

    // Procedural PBR textures
    const siliconTex = createSiliconWaferTextures();
    const polyTex = createPolysiliconTextures();
    const metalTex = createBrushedMetalTextures();
    const onoTex = createOnoStrataTexture();
    const glowCyan = createGlowSpriteTexture('#ffffff', '#0284c7', 'rgba(2, 132, 199, 0)');
    const glowAmber = createGlowSpriteTexture('#fffbeb', '#f59e0b', 'rgba(245, 158, 11, 0)');
    const glowRed = createGlowSpriteTexture('#fef2f2', '#ef4444', 'rgba(239, 68, 68, 0)');

    // Root device assembly
    const deviceRoot = new THREE.Group();
    scene.add(deviceRoot);

    const clickableMeshes = [];
    const meshesMap = new Map();
    const cutawayShellMaterials = [];

    const registerComp = (mesh, id) => {
      mesh.userData.compId = id;
      mesh.traverse((ch) => {
        if (ch.isMesh) ch.userData.compId = id;
      });
      clickableMeshes.push(mesh);
      meshesMap.set(id, mesh);
    };

    // --- MATERIALS ---
    const subMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.34,
      metalness: 0.42,
      bumpMap: siliconTex.bumpMap,
      bumpScale: 0.008,
    });
    const stiMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.16,
      metalness: 0.0,
      transmission: 0.42,
      transparent: true,
      opacity: 0.88,
      ior: 1.46,
    });
    const sdMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      roughness: 0.25,
      metalness: 0.48,
      bumpMap: siliconTex.bumpMap,
      bumpScale: 0.006,
    });
    const silicideMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.22,
      metalness: 0.86,
      bumpMap: metalTex.bumpMap,
      bumpScale: 0.005,
    });
    const chanMat = new THREE.MeshStandardMaterial({
      color: 0x0d9488,
      emissive: new THREE.Color(0x0d9488),
      emissiveIntensity: 0.22,
      roughness: 0.25,
      metalness: 0.28,
      transparent: true,
      opacity: 0.86,
    });
    const toxMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.08,
      metalness: 0.0,
      transmission: 0.62,
      transparent: true,
      opacity: 0.72,
      ior: 1.46,
      reflectivity: 0.6,
    });
    const fgMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      emissive: new THREE.Color(0xb45309),
      emissiveIntensity: 0.08,
      roughness: 0.28,
      metalness: 0.86,
      bumpMap: polyTex.bumpMap,
      bumpScale: 0.015,
      transparent: true,
      opacity: 0.86,
    });
    cutawayShellMaterials.push({ mat: fgMat, opticalOpacity: 0.42, solidOpacity: 0.96 });

    const ipdMat = new THREE.MeshPhysicalMaterial({
      color: 0xa78bfa,
      map: onoTex,
      roughness: 0.16,
      metalness: 0.08,
      transmission: 0.45,
      transparent: true,
      opacity: 0.65,
      ior: 1.55,
    });
    cutawayShellMaterials.push({ mat: ipdMat, opticalOpacity: 0.36, solidOpacity: 0.86 });

    const spacerMat = new THREE.MeshPhysicalMaterial({
      color: 0x7c3aed,
      roughness: 0.24,
      metalness: 0.05,
      transparent: true,
      opacity: 0.55,
    });
    cutawayShellMaterials.push({ mat: spacerMat, opticalOpacity: 0.28, solidOpacity: 0.72 });

    const cgMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.28,
      metalness: 0.88,
      bumpMap: metalTex.bumpMap,
      bumpScale: 0.012,
      transparent: true,
      opacity: 0.88,
    });
    cutawayShellMaterials.push({ mat: cgMat, opticalOpacity: 0.34, solidOpacity: 0.98 });

    const copperBusMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.22,
      metalness: 0.92,
      bumpMap: metalTex.bumpMap,
      bumpScale: 0.008,
    });
    const tungstenMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.24,
      metalness: 0.88,
      bumpMap: metalTex.bumpMap,
      bumpScale: 0.007,
    });
    const goldProbeMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.16,
      metalness: 0.96,
    });

    // 1. P-TYPE MONOCRYSTALLINE SUBSTRATE & STI TRENCHES
    const subGroup = new THREE.Group();
    const waferBody = new THREE.Mesh(createRoundedBoxGeometry(3.8, 0.52, 3.0, 0.06, 4), subMat);
    waferBody.position.set(0, 0.26, 0);
    waferBody.castShadow = true;
    waferBody.receiveShadow = true;
    subGroup.add(waferBody);

    const activeMesa = new THREE.Mesh(createRoundedBoxGeometry(2.3, 0.34, 3.0, 0.04, 3), subMat);
    activeMesa.position.set(0, 0.68, 0);
    activeMesa.castShadow = true;
    activeMesa.receiveShadow = true;
    subGroup.add(activeMesa);

    [-1.50, 1.50].forEach((sx) => {
      const sti = new THREE.Mesh(createRoundedBoxGeometry(0.75, 0.34, 2.98, 0.03, 3), stiMat);
      sti.position.set(sx, 0.67, 0);
      subGroup.add(sti);
    });
    deviceRoot.add(subGroup);
    registerComp(subGroup, 'substrate');

    // 2. SOURCE & DRAIN n+ GAUSSIAN DIFFUSIONS + NiSi CAPS + CONICAL W VIAS + COPPER M1 RAILS
    const createJunctionAssembly = (zSign, busLabel) => {
      const grp = new THREE.Group();
      const zCenter = zSign * 0.96;

      // Curved metallurgical Gaussian well embedded in Active Mesa
      const diffMesh = new THREE.Mesh(
        createCurvedDiffusionGeometry(2.26, 0.34, 1.06, 0, 0.34),
        sdMat
      );
      diffMesh.position.set(0, 0.008, zCenter);
      diffMesh.castShadow = true;
      diffMesh.receiveShadow = true;
      grp.add(diffMesh);

      // NiSi Silicide Ohmic Pad
      const nisi = new THREE.Mesh(createRoundedBoxGeometry(2.14, 0.045, 0.72, 0.015, 2), silicideMat);
      nisi.position.set(0, 0.875, zCenter);
      grp.add(nisi);

      // Dual Tungsten Contact Plugs (tapered W core + TiN liner collar)
      [-0.58, 0.58].forEach((px) => {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.09, 0.68, 24), tungstenMat);
        collar.position.set(px, 1.24, zCenter + zSign * 0.08);
        collar.castShadow = true;
        grp.add(collar);

        const viaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 24), copperBusMat);
        viaCap.position.set(px, 1.58, zCenter + zSign * 0.08);
        grp.add(viaCap);
      });

      // Top M1 Copper Interconnect Rail (Bit Line / Common Source Line)
      const m1Rail = new THREE.Mesh(createRoundedBoxGeometry(2.7, 0.11, 0.34, 0.03, 3), copperBusMat);
      m1Rail.position.set(0, 1.66, zCenter + zSign * 0.08);
      m1Rail.castShadow = true;
      grp.add(m1Rail);

      // Flush Gold Terminal Test Pad on M1 Rail
      const termPad = new THREE.Mesh(createRoundedBoxGeometry(0.26, 0.04, 0.24, 0.012, 2), goldProbeMat);
      termPad.position.set(zSign > 0 ? 1.05 : -1.05, 1.73, zCenter + zSign * 0.08);
      grp.add(termPad);

      grp.userData.busLabel = busLabel;
      return grp;
    };

    const sourceGroup = createJunctionAssembly(-1, 'CSL');
    deviceRoot.add(sourceGroup);
    registerComp(sourceGroup, 'source');

    const drainGroup = createJunctionAssembly(1, 'BL');
    deviceRoot.add(drainGroup);
    registerComp(drainGroup, 'drain');

    // 3. SURFACE INVERSION CHANNEL BRIDGE (Bridging Source & Drain beneath Gate Stack)
    const chanGroup = new THREE.Group();
    const chanMesh = new THREE.Mesh(createRoundedBoxGeometry(2.28, 0.072, 1.06, 0.02, 3), chanMat);
    chanMesh.position.set(0, 0.822, 0);
    chanGroup.add(chanMesh);
    deviceRoot.add(chanGroup);
    registerComp(chanGroup, 'channel');

    // 4. TUNNEL OXIDE (SiO2) WITH OPTICAL FRAME
    const toxGroup = new THREE.Group();
    const toxSlab = new THREE.Mesh(createRoundedBoxGeometry(2.36, 0.14, 1.06, 0.02, 3), toxMat);
    toxSlab.position.set(0, 0.93, 0);
    toxGroup.add(toxSlab);
    // Subtle luminous interface outline so the 9nm barrier clearly pops against white studio
    const toxEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(toxSlab.geometry),
      new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.45 })
    );
    toxEdge.position.copy(toxSlab.position);
    toxGroup.add(toxEdge);
    deviceRoot.add(toxGroup);
    registerComp(toxGroup, 'tunnel_oxide');

    // 5. TAPERED FLOATING GATE (POLY-1) WITH TRANSPARENT CUTAWAY CAVITY
    const fgGroup = new THREE.Group();
    const fgCoreMesh = new THREE.Mesh(createTaperedFloatingGateGeometry(2.32, 0.34, 1.04), fgMat);
    fgCoreMesh.position.set(0, 1.18, 0);
    fgCoreMesh.castShadow = true;
    fgGroup.add(fgCoreMesh);
    const fgWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(fgCoreMesh.geometry),
      new THREE.LineBasicMaterial({ color: 0xb45309, transparent: true, opacity: 0.35 })
    );
    fgWire.position.copy(fgCoreMesh.position);
    fgGroup.add(fgWire);
    deviceRoot.add(fgGroup);
    registerComp(fgGroup, 'floating_gate');

    // 6. CONFORMAL ONO INTER-POLY DIELECTRIC & NITRIDE SPACERS
    const ipdGroup = new THREE.Group();
    const onoSaddle = new THREE.Mesh(createOnoSaddleGeometry(1.04, 2.34, 0.075, 0.24), ipdMat);
    onoSaddle.position.set(0, 1.38, 0);
    ipdGroup.add(onoSaddle);

    [-1, 1].forEach((dir) => {
      const spacer = new THREE.Mesh(createNitrideSpacerGeometry(2.36, 0.62, 0.16, dir > 0), spacerMat);
      spacer.position.set(0, 1.17, dir * 0.57);
      ipdGroup.add(spacer);
    });
    deviceRoot.add(ipdGroup);
    registerComp(ipdGroup, 'ipd');

    // 7. CONTROL GATE (POLY-2 + WSiₓ WORD LINE + HELICAL PROBE NEEDLE)
    const cgGroup = new THREE.Group();
    const cgBody = new THREE.Mesh(createRoundedBoxGeometry(3.85, 0.25, 1.24, 0.04, 3), cgMat);
    cgBody.position.set(0, 1.62, 0);
    cgBody.castShadow = true;
    cgGroup.add(cgBody);

    const wsiStrap = new THREE.Mesh(createRoundedBoxGeometry(3.86, 0.09, 1.16, 0.025, 3), silicideMat);
    wsiStrap.position.set(0, 1.78, 0);
    wsiStrap.castShadow = true;
    cgGroup.add(wsiStrap);

    // Flush Wordline Via Contact Pad on WSiₓ Strap
    const wlPad = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.04, 0.42, 0.012, 2), copperBusMat);
    wlPad.position.set(1.52, 1.84, 0);
    cgGroup.add(wlPad);
    deviceRoot.add(cgGroup);
    registerComp(cgGroup, 'control_gate');

    // 8. QUANTUM PHYSICS & ELECTRON CARRIER VISUALIZATION SYSTEM
    const physicsGroup = new THREE.Group();
    scene.add(physicsGroup);

    // A) Vertical Electric Field Vector Cones
    const fieldGroup = new THREE.Group();
    const fieldCones = [];
    const coneGeo = new THREE.ConeGeometry(0.036, 0.13, 12);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.9 });
    for (let x = -0.82; x <= 0.84; x += 0.41) {
      for (let z = -0.34; z <= 0.36; z += 0.34) {
        const cone = new THREE.Mesh(coneGeo, coneMat.clone());
        cone.rotation.x = Math.PI; // Downward field E points Gate -> Substrate
        cone.position.set(x, 1.0, z);
        cone.userData.baseX = x;
        cone.userData.baseZ = z;
        cone.userData.phase = Math.random();
        fieldGroup.add(cone);
        fieldCones.push(cone);
      }
    }
    physicsGroup.add(fieldGroup);

    // B) Live 3D Schrödinger Wavefunction Ribbon Surface (Driven by calculateTunneling points!)
    const waveGroup = new THREE.Group();
    const waveNx = 72;
    const waveNz = 14;
    const waveVertCount = (waveNx + 1) * (waveNz + 1);
    const wavePos = new Float32Array(waveVertCount * 3);
    const waveColors = new Float32Array(waveVertCount * 3);
    const waveIndices = [];
    for (let iz = 0; iz < waveNz; iz++) {
      for (let ix = 0; ix < waveNx; ix++) {
        const a = iz * (waveNx + 1) + ix;
        const b = a + 1;
        const c = (iz + 1) * (waveNx + 1) + ix;
        const d = c + 1;
        waveIndices.push(a, c, b, b, c, d);
      }
    }
    const waveGeo = new THREE.BufferGeometry();
    waveGeo.setAttribute('position', new THREE.BufferAttribute(wavePos, 3));
    waveGeo.setAttribute('color', new THREE.BufferAttribute(waveColors, 3));
    waveGeo.setIndex(waveIndices);

    const waveMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const waveMesh = new THREE.Mesh(waveGeo, waveMat);
    const waveWireMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });
    const waveWireMesh = new THREE.Mesh(waveGeo, waveWireMat);
    waveGroup.add(waveMesh, waveWireMesh);
    physicsGroup.add(waveGroup);

    // C) 32 Bright Source -> Channel -> Drain Conduction Electrons (With Real Pinch-Off Repulsion!)
    const carrierGroup = new THREE.Group();
    const sphereGeo = new THREE.SphereGeometry(0.036, 14, 14);
    const carriers = [];
    for (let i = 0; i < 32; i++) {
      const carrierHolder = new THREE.Group();
      const core = new THREE.Mesh(
        sphereGeo,
        new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
      );
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowCyan, transparent: true, opacity: 0.92, depthWrite: false })
      );
      halo.scale.set(0.18, 0.18, 1);
      carrierHolder.add(core, halo);
      carrierHolder.userData = {
        x: -0.92 + ((i * 0.618) % 1) * 1.84,
        zProgress: (i / 32),
        speed: 0.0085 + (i % 5) * 0.0022,
        phase: i * 1.37,
        direction: 1,
        bounceZ: -0.32 - (i % 4) * 0.05,
      };
      carrierGroup.add(carrierHolder);
      carriers.push({ holder: carrierHolder, core, halo });
    }
    physicsGroup.add(carrierGroup);

    // D) Fowler–Nordheim Quantum Tunneling Electron Flux (Channel -> Oxide -> Floating Gate)
    const tunnelFluxGroup = new THREE.Group();
    const tunnelPackets = [];
    for (let i = 0; i < 24; i++) {
      const pkt = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc })
      );
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowCyan, transparent: true, opacity: 0.95, depthWrite: false })
      );
      glow.scale.set(0.21, 0.21, 1);
      pkt.add(sphere, glow);
      pkt.userData = {
        progress: i / 24,
        speed: 0.011 + (i % 4) * 0.0028,
        baseX: ((i % 6) - 2.5) * 0.34,
        baseZ: ((Math.floor(i / 6) % 4) - 1.5) * 0.22,
      };
      tunnelFluxGroup.add(pkt);
      tunnelPackets.push(pkt);
    }
    physicsGroup.add(tunnelFluxGroup);

    // E) Trapped Floating-Gate Electrons (Orbital Quantum Well Cloud inside Poly-1)
    const trappedGroup = new THREE.Group();
    const trappedElectrons = [];
    for (let i = 0; i < 36; i++) {
      const node = new THREE.Group();
      const eSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.030, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
      );
      const eHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowAmber, transparent: true, opacity: 0.95, depthWrite: false })
      );
      eHalo.scale.set(0.20, 0.20, 1);
      node.add(eSphere, eHalo);
      node.userData = {
        bx: ((i % 9) - 4) * 0.22,
        by: ((Math.floor(i / 9) % 2) - 0.5) * 0.14,
        bz: (Math.floor(i / 18) - 0.5) * 0.44,
        phase: i * 0.95,
        speed: 1.5 + (i % 5) * 0.35,
      };
      trappedGroup.add(node);
      trappedElectrons.push(node);
    }
    physicsGroup.add(trappedGroup);

    // Layer Offset Targets (Assembled vs Exploded)
    const targetY = {
      assembled: {
        substrate: 0,
        source: 0,
        drain: 0,
        channel: 0,
        tunnel_oxide: 0,
        floating_gate: 0,
        ipd: 0,
        control_gate: 0,
      },
      exploded: {
        substrate: -0.35,
        source: -0.05,
        drain: -0.05,
        channel: 0.28,
        tunnel_oxide: 0.68,
        floating_gate: 1.25,
        ipd: 1.85,
        control_gate: 2.55,
      },
    };
    const currentLayerOffsets = { ...targetY.assembled };

    // Anchor 3D positions placed on unmistakable visible regions of each physical layer
    const anchorPoints = new Map([
      ['control_gate', new THREE.Vector3(0.45, 1.76, 0.15)],
      ['ipd', new THREE.Vector3(0.88, 1.42, -0.18)],
      ['floating_gate', new THREE.Vector3(0.62, 1.18, 0.34)],
      ['tunnel_oxide', new THREE.Vector3(-0.32, 0.93, 0.50)],
      ['channel', new THREE.Vector3(-0.08, 0.82, 0.50)],
      ['drain', new THREE.Vector3(-0.35, 0.72, 1.02)],
      ['source', new THREE.Vector3(0.88, 0.72, -1.00)],
      ['substrate', new THREE.Vector3(-1.35, 0.32, 1.20)],
    ]);

    // Raycasting on click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, true);
      if (hits.length > 0) {
        const compId = hits[0].object.userData.compId;
        if (compId && selectCallbackRef.current) {
          selectCallbackRef.current(compId);
          setShowInspectionCard(true);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      setContainerSize({ width: w, height: h });
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', onResize);

    const tempVec = new THREE.Vector3();
    let frameId;
    let frameCounter = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now) => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;
      frameCounter++;

      const st = simRef.current;

      // 1. Advance Video-Editing Director Timeline if playing
      if (st.isPlaying) {
        let nextP = st.timelineProgress + dt * 0.048 * st.playbackSpeed;
        if (nextP >= 1.0) nextP = 0.0;
        st.timelineProgress = nextP;
        const nextStage = Math.min(5, Math.floor(nextP * 6));
        if (nextStage !== st.stageIdx) {
          st.stageIdx = nextStage;
          st.setStageIdx(nextStage);
        }
        if (frameCounter % 3 === 0) {
          st.setTimelineProgress(nextP);
        }
      }

      // 2. Smooth Director Camera Choreography vs OrbitControls
      if (st.autoDirectorCamera) {
        const shot = sampleCameraSequence(DIRECTOR_CAMERA_KEYFRAMES, st.timelineProgress);
        camera.position.lerp(shot.pos, 0.065);
        orbit.target.lerp(shot.target, 0.065);
        camera.fov += (shot.fov - camera.fov) * 0.065;
        camera.updateProjectionMatrix();
      }
      orbit.update();

      // 3. Apply Optical Cutaway vs Solid vs Cross-Section
      const activeClip =
        st.viewMode === 'cross_section'
          ? st.crossSectionAxis === 'wordline'
            ? [clipWordline]
            : [clipBitline]
          : [];
      const allDeviceMats = [subMat, stiMat, sdMat, silicideMat, chanMat, toxMat, fgMat, ipdMat, spacerMat, cgMat];
      allDeviceMats.forEach((m) => {
        if (m.clippingPlanes !== activeClip) {
          m.clippingPlanes = activeClip;
          m.needsUpdate = true;
        }
      });

      const useOptical = st.opticalCutaway && st.viewMode === 'assembled';
      cutawayShellMaterials.forEach(({ mat, opticalOpacity, solidOpacity }) => {
        const targetOp = useOptical ? opticalOpacity : solidOpacity;
        mat.opacity += (targetOp - mat.opacity) * 0.14;
      });

      // 4. Smooth Layer Exploded Offsets & Oxide Thickness Scaling
      const toxScaleY = Math.max(0.55, Math.min(2.1, st.oxideNm / 9.0));
      toxGroup.scale.y += (toxScaleY - toxGroup.scale.y) * 0.12;
      const toxYDelta = (toxScaleY - 1.0) * 0.07;

      const modeKey = st.viewMode === 'exploded' ? 'exploded' : 'assembled';
      meshesMap.forEach((mesh, id) => {
        let tgtY = targetY[modeKey][id] || 0;
        if (id === 'floating_gate' || id === 'ipd' || id === 'control_gate') {
          tgtY += toxYDelta;
        }
        currentLayerOffsets[id] += (tgtY - currentLayerOffsets[id]) * 0.10;
        mesh.position.y = currentLayerOffsets[id];
      });

      // 5. Highlight active selected component subtly
      if (st.pulseFlash > 0) st.pulseFlash = Math.max(0, st.pulseFlash - dt * 1.4);

      const fgOffset = currentLayerOffsets.floating_gate || 0;
      const toxOffset = currentLayerOffsets.tunnel_oxide || 0;
      const chanOffset = currentLayerOffsets.channel || 0;

      // 6. REAL PHYSICS: Vertical Electric Field Cones
      const phy = st.physics;
      const showEField = st.showField || phy.fieldGvm >= 0.35 || st.stageIdx === 1 || st.stageIdx === 2 || st.stageIdx === 3;
      fieldGroup.visible = showEField && st.viewMode !== 'exploded';
      if (fieldGroup.visible) {
        const speed = 0.35 + Math.min(1.5, phy.fieldGvm * 0.9);
        const coneScale = Math.max(0.65, Math.min(1.35, 0.55 + phy.fieldGvm * 0.45));
        fieldCones.forEach((c) => {
          c.userData.phase = (c.userData.phase + dt * speed) % 1.0;
          c.position.y = 1.08 + toxOffset - c.userData.phase * 0.22;
          c.scale.setScalar(coneScale);
          c.material.opacity = Math.sin(c.userData.phase * Math.PI) * 0.85;
        });
      }

      // 7. REAL PHYSICS: 3D Schrödinger Wavefunction Driven Directly by calculateTunneling()!
      const showWaveFn = st.showWave || phy.tunnelingActive || st.stageIdx === 2 || st.stageIdx === 3;
      waveGroup.visible = showWaveFn && st.viewMode !== 'exploded';
      if (waveGroup.visible && phy.points && phy.points.length > 0) {
        const pts = phy.points;
        const posAttr = waveGeo.attributes.position.array;
        const colAttr = waveGeo.attributes.color.array;
        const isTunnel = phy.tunnelingActive;

        for (let iz = 0; iz <= waveNz; iz++) {
          const z = (iz / waveNz - 0.5) * 0.78;
          for (let ix = 0; ix <= waveNx; ix++) {
            const u = ix / waveNx; // 0 (Channel) -> 1 (Floating Gate)
            const ptIdx = Math.min(pts.length - 1, Math.floor(u * (pts.length - 1)));
            const pt = pts[ptIdx];
            const idx = (iz * (waveNx + 1) + ix) * 3;

            // Vertical coordinate rises from Channel across Tunnel Oxide into Poly-1
            const yBase = 0.82 + chanOffset + u * (0.44 + toxYDelta);
            const realAmp = pt.re * Math.cos(elapsed * 6.0 - u * 4.0) - pt.im * Math.sin(elapsed * 6.0 - u * 4.0);
            const scaledAmp = Math.max(-0.075, Math.min(0.075, realAmp * (isTunnel ? 0.065 : 0.045)));

            // Spatial color: Teal channel -> Cyan SiO2 decay -> Amber trapped Floating Gate
            let r = 0.05, g = 0.58, b = 0.53;
            if (u > 0.34 && u < 0.70) {
              r = 0.01; g = 0.52; b = 0.82;
            } else if (u >= 0.70) {
              r = isTunnel ? 0.92 : 0.65;
              g = isTunnel ? 0.52 : 0.25;
              b = isTunnel ? 0.05 : 0.72;
            }

            posAttr[idx] = (u - 0.5) * 2.05;
            posAttr[idx + 1] = yBase + scaledAmp;
            posAttr[idx + 2] = z;

            colAttr[idx] = r;
            colAttr[idx + 1] = g;
            colAttr[idx + 2] = b;
          }
        }
        waveGeo.attributes.position.needsUpdate = true;
        waveGeo.attributes.color.needsUpdate = true;
      }

      // 8. REAL PHYSICS: Source -> Channel -> Drain Carriers + Thermal Jitter + Pinch-Off Deflection
      carrierGroup.visible = st.viewMode !== 'exploded';
      const inEquilibrium = st.stageIdx === 0 && st.gateV < 1.0;
      const inPinchOff = phy.isPinchedOff || st.stageIdx === 4 || st.stageIdx === 5;
      carriers.forEach(({ holder, core, halo }) => {
        const ud = holder.userData;
        if (inEquilibrium) {
          // Thermal Brownian vibration in Source (z < -0.7) and Drain (z > +0.7)
          const side = ud.phase % 2 > 1 ? 1 : -1;
          holder.position.set(
            ud.x,
            0.78 + Math.sin(elapsed * 4 + ud.phase) * 0.03,
            side * 0.92 + Math.cos(elapsed * 3.2 + ud.phase) * 0.14
          );
          core.material.color.setHex(0x38bdf8);
          halo.material.map = glowCyan;
        } else if (inPinchOff) {
          // Incoming electrons from Source visibly bounce/deflect at depletion barrier under trapped FG!
          ud.zProgress += dt * 0.95 * ud.direction;
          if (ud.zProgress > 1.0) {
            ud.zProgress = 1.0;
            ud.direction = -1;
          } else if (ud.zProgress < 0.0) {
            ud.zProgress = 0.0;
            ud.direction = 1;
          }
          const zPos = -1.12 + ud.zProgress * (ud.bounceZ + 1.12);
          holder.position.set(ud.x, 0.82 + chanOffset + Math.sin(elapsed * 6 + ud.phase) * 0.015, zPos);
          const nearBarrier = ud.zProgress > 0.78;
          core.material.color.setHex(nearBarrier ? 0xf59e0b : 0x06b6d4);
          halo.material.map = nearBarrier ? glowRed : glowCyan;
        } else {
          // Active Channel Inversion Drift: Source (-1.15) -> Channel -> Drain (+1.15)
          const speedBoost = 1.0 + Math.max(0, phy.effVg - 2) * 0.08;
          ud.zProgress = (ud.zProgress + dt * (0.48 + (ud.speed * 18)) * speedBoost) % 1.0;
          const zPos = -1.15 + ud.zProgress * 2.30;
          holder.position.set(
            ud.x + Math.sin(ud.zProgress * Math.PI * 4 + ud.phase) * 0.03,
            0.825 + chanOffset,
            zPos
          );
          core.material.color.setHex(0x06b6d4);
          halo.material.map = glowCyan;
        }
      });

      // 9. REAL PHYSICS: Fowler–Nordheim Quantum Tunneling Beam (Channel -> Oxide -> Floating Gate)
      tunnelFluxGroup.visible = phy.tunnelingActive && st.viewMode !== 'exploded';
      if (tunnelFluxGroup.visible) {
        const tunnelRate = Math.max(0.7, Math.min(2.4, phy.fieldGvm * 1.15));
        tunnelPackets.forEach((pkt) => {
          pkt.userData.progress = (pkt.userData.progress + dt * pkt.userData.speed * 42 * tunnelRate) % 1.0;
          const t = pkt.userData.progress;
          const startY = 0.84 + chanOffset;
          const endY = 1.24 + fgOffset;
          pkt.position.set(
            pkt.userData.baseX + Math.sin(t * Math.PI * 3 + elapsed * 5) * 0.045,
            startY + t * (endY - startY),
            pkt.userData.baseZ + Math.cos(t * Math.PI * 2 + elapsed * 4) * 0.03
          );
          const fade = Math.sin(t * Math.PI);
          pkt.scale.setScalar(0.75 + fade * 0.55);
          pkt.children[1].material.opacity = fade * 0.95;
        });
      }

      // 10. REAL PHYSICS: Trapped Electrons Inside Poly-1 Floating Gate
      const activeCount = Math.min(
        36,
        Math.round(Math.max(st.stageIdx >= 3 ? 16 : 0, (phy.effCharge / 1.4) * 36))
      );
      trappedGroup.visible = activeCount > 0;
      fgMat.emissiveIntensity = 0.06 + (activeCount / 36) * 0.28 + st.pulseFlash * 0.35;
      trappedElectrons.forEach((node, idx) => {
        node.visible = idx < activeCount;
        if (node.visible) {
          const ud = node.userData;
          node.position.set(
            ud.bx + Math.cos(elapsed * 0.9 + ud.phase) * 0.04,
            1.18 + fgOffset + ud.by + Math.sin(elapsed * ud.speed + ud.phase) * 0.032,
            ud.bz + Math.sin(elapsed * 1.1 + ud.phase) * 0.04
          );
        }
      });

      // 11. Update 2D projected anchor coordinates for leader lines
      if (frameCounter % 2 === 0 && container.clientWidth > 0 && container.clientHeight > 0) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const nextCoords = {};
        anchorPoints.forEach((basePos, id) => {
          const mesh = meshesMap.get(id);
          if (mesh) {
            tempVec.copy(basePos);
            tempVec.y += mesh.position.y;
            tempVec.project(camera);
            if (tempVec.z < 1) {
              nextCoords[id] = {
                x: (tempVec.x * 0.5 + 0.5) * cw,
                y: (-tempVec.y * 0.5 + 0.5) * ch,
              };
            }
          }
        });
        setLabelCoords(nextCoords);
      }

      renderer.render(scene, camera);
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      orbit.removeEventListener('start', onOrbitStart);
      orbit.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      cleanupEnv();
      renderer.dispose();
    };
  }, [resetTrigger, resetKey]);

  const handleStageSelect = (idx) => {
    const clamped = Math.max(0, Math.min(5, idx));
    setActiveStageIndex(clamped);
    const p = clamped / 6 + 0.06;
    setTimelineProgress(p);
    simRef.current.timelineProgress = p;
    simRef.current.stageIdx = clamped;
    setAutoDirectorCamera(true);
    simRef.current.autoDirectorCamera = true;
  };

  const handleScrub = (e) => {
    const p = parseFloat(e.target.value);
    setTimelineProgress(p);
    simRef.current.timelineProgress = p;
    const idx = Math.min(5, Math.floor(p * 6));
    setActiveStageIndex(idx);
    simRef.current.stageIdx = idx;
    setAutoDirectorCamera(true);
    simRef.current.autoDirectorCamera = true;
  };

  const labelEntries = Object.values(COMPONENT_DETAILS);

  return (
    <div
      ref={outerWrapperRef}
      style={{
        position: isMaximized ? 'fixed' : 'relative',
        inset: isMaximized ? 0 : 'auto',
        zIndex: isMaximized ? 99999 : 1,
        width: isMaximized ? '100vw' : '100%',
        height: isMaximized ? '100vh' : 'auto',
        background: '#ffffff',
        border: '1px solid #cbd5e1',
        borderRadius: isMaximized ? 0 : '12px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        color: '#000000',
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      {/* Top Precision Engineering Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '8px 14px',
          background: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          flexWrap: 'wrap',
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 800,
              letterSpacing: '0.06em',
              padding: '3px 8px',
              background: '#0f172a',
              color: '#ffffff',
              borderRadius: '4px',
            }}
          >
            3D NAND CELL · LIVE PHYSICS
          </span>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#000000' }}>
            {currentStageInfo.title}
          </span>
        </div>

        {/* View Mode & Cutaway Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setOpticalCutaway((v) => !v)}
            style={{
              padding: '4px 10px',
              fontSize: '0.72rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: '1px solid #0284c7',
              background: opticalCutaway ? '#e0f2fe' : '#ffffff',
              color: '#000000',
              cursor: 'pointer',
            }}
            title="Toggle semi-transparent gate stack to inspect live internal electrons"
          >
            {opticalCutaway ? '🔬 Optical Cutaway: ON' : '🧱 Solid Stack'}
          </button>

          {onViewModeChange && (
            <>
              {[
                { key: 'assembled', label: 'Assembled' },
                { key: 'exploded', label: 'Exploded' },
                { key: 'cross_section', label: 'Cross-Section' },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => onViewModeChange(m.key)}
                  style={{
                    padding: '4px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    borderRadius: '6px',
                    border: viewMode === m.key ? '1.5px solid #000000' : '1px solid #cbd5e1',
                    background: viewMode === m.key ? '#000000' : '#ffffff',
                    color: viewMode === m.key ? '#ffffff' : '#000000',
                    cursor: 'pointer',
                  }}
                >
                  {m.label}
                </button>
              ))}
            </>
          )}

          {viewMode === 'cross_section' && (
            <button
              type="button"
              onClick={() => setCrossSectionAxis((a) => (a === 'bitline' ? 'wordline' : 'bitline'))}
              style={{
                padding: '4px 9px',
                fontSize: '0.72rem',
                fontWeight: 700,
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                color: '#000000',
                cursor: 'pointer',
              }}
            >
              Axis: {crossSectionAxis === 'bitline' ? 'Bitline' : 'Wordline'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            style={{
              padding: '4px 9px',
              fontSize: '0.72rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              background: showLabels ? '#f1f5f9' : '#ffffff',
              color: '#000000',
              cursor: 'pointer',
            }}
          >
            {showLabels ? '🏷 Labels: ON' : '🏷 Labels: OFF'}
          </button>

          <button
            type="button"
            onClick={() => setAutoDirectorCamera(true)}
            style={{
              padding: '4px 9px',
              fontSize: '0.72rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: autoDirectorCamera ? '1px solid #0284c7' : '1px solid #cbd5e1',
              background: autoDirectorCamera ? '#eff6ff' : '#ffffff',
              color: '#000000',
              cursor: 'pointer',
            }}
          >
            🎥 {autoDirectorCamera ? 'Director Cam' : 'Reset Cam'}
          </button>

          <button
            type="button"
            onClick={toggleMaximize}
            style={{
              padding: '4px 10px',
              fontSize: '0.72rem',
              fontWeight: 800,
              borderRadius: '6px',
              border: '1px solid #000000',
              background: '#ffffff',
              color: '#000000',
              cursor: 'pointer',
            }}
          >
            {isMaximized ? '🗗 EXIT' : '⛶ MAXIMIZE'}
          </button>
        </div>
      </div>

      {/* Main 3D Viewport Area */}
      <div style={{ position: 'relative', flex: isMaximized ? 1 : 'none', height: isMaximized ? 'auto' : '475px', minHeight: 0, background: '#ffffff' }}>
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

        {/* Live Quantitative Telemetry Pill Strip (White card, black crisp text) */}
        <div
          style={{
            position: 'absolute',
            top: '10px',
            left: '12px',
            background: 'rgba(255,255,255,0.94)',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            padding: '7px 11px',
            fontSize: '0.73rem',
            color: '#000000',
            pointerEvents: 'none',
            boxShadow: '0 2px 8px rgba(15,23,42,0.06)',
          }}
        >
          <div style={{ fontWeight: 800, marginBottom: '2px' }}>
            Vg={physicsData.effVg.toFixed(1)}V · tox={oxideThicknessNm.toFixed(1)}nm · F_ox={physicsData.fieldGvm.toFixed(2)} GV/m
          </div>
          <div style={{ display: 'flex', gap: '10px', fontFamily: 'monospace', fontWeight: 700 }}>
            <span>Vt={physicsData.vtV.toFixed(2)}V</span>
            <span>T={physicsData.transmission.toExponential(1)}</span>
            <span style={{ color: physicsData.isPinchedOff ? '#b45309' : '#0f766e' }}>
              {physicsData.isPinchedOff ? 'Bit "0" (Pinched-Off)' : 'Channel Active ("1")'}
            </span>
          </div>
        </div>

        {/* Dynamic Non-Crossing 2D CAD Annotation Pin Layer */}
        {showLabels && (() => {
          const cw = containerSize.width || 820;
          const ch = containerSize.height || 475;
          const projected = labelEntries
            .map((comp) => ({ comp, pt: labelCoords[comp.id] }))
            .filter((item) => item.pt && item.pt.x >= 0 && item.pt.x <= cw && item.pt.y >= 0 && item.pt.y <= ch);

          // Partition dynamically by screen X (left 4 to Left column, right 4 to Right column) then sort each column top-to-bottom by pt.y so leader lines NEVER cross!
          const sortedByX = [...projected].sort((a, b) => a.pt.x - b.pt.x);
          const half = Math.ceil(sortedByX.length / 2);
          const leftGroup = sortedByX.slice(0, half).sort((a, b) => a.pt.y - b.pt.y);
          const rightGroup = sortedByX.slice(half).sort((a, b) => a.pt.y - b.pt.y);

          const renderColumn = (items, isLeft) => {
            const boxW = 166;
            const boxH = 34;
            const marginX = 12;
            const topStart = isLeft ? 84 : 42;
            const stepY = Math.min(44, Math.max(38, (ch - topStart - 24) / Math.max(1, items.length)));

            return items.map(({ comp, pt }, idx) => {
              const targetY = topStart + idx * stepY;
              const boxX = isLeft ? marginX : cw - marginX - boxW;
              const edgeX = isLeft ? boxX + boxW : boxX;
              const elbowX = isLeft ? edgeX + 18 : edgeX - 18;
              const isActive = activeSelected === comp.id;
              const lineColor = isActive ? '#000000' : comp.color;

              return (
                <g key={comp.id}>
                  <polyline
                    points={`${pt.x.toFixed(1)},${pt.y.toFixed(1)} ${elbowX.toFixed(1)},${targetY.toFixed(1)} ${edgeX.toFixed(1)},${targetY.toFixed(1)}`}
                    fill="none"
                    stroke={lineColor}
                    strokeOpacity={isActive ? 1 : 0.72}
                    strokeWidth={isActive ? 2.0 : 1.35}
                    strokeDasharray={isActive ? 'none' : '4,3'}
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isActive ? 5 : 4}
                    fill={comp.color}
                    stroke="#ffffff"
                    strokeWidth="1.6"
                  />
                  <g
                    style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                    onClick={() => {
                      if (handleSelectCallback) handleSelectCallback(comp.id);
                      setShowInspectionCard(true);
                    }}
                  >
                    <rect
                      x={boxX}
                      y={targetY - boxH / 2}
                      width={boxW}
                      height={boxH}
                      rx="6"
                      fill={isActive ? '#0f172a' : 'rgba(255,255,255,0.96)'}
                      stroke={isActive ? '#000000' : '#cbd5e1'}
                      strokeWidth={isActive ? '1.5' : '1'}
                    />
                    <rect
                      x={boxX + 6}
                      y={targetY - 10}
                      width="4"
                      height="20"
                      rx="2"
                      fill={comp.color}
                    />
                    <text
                      x={boxX + 16}
                      y={targetY - 2}
                      fontSize="11"
                      fontWeight="800"
                      fill={isActive ? '#ffffff' : '#000000'}
                    >
                      {comp.shortName}
                    </text>
                    <text
                      x={boxX + 16}
                      y={targetY + 11}
                      fontSize="9.5"
                      fontWeight="600"
                      fill={isActive ? '#cbd5e1' : '#475569'}
                    >
                      {comp.badgeSub}
                    </text>
                  </g>
                </g>
              );
            });
          };

          return (
            <svg
              width={cw}
              height={ch}
              style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
            >
              {renderColumn(leftGroup, true)}
              {renderColumn(rightGroup, false)}
            </svg>
          );
        })()}

        {/* Selected Component Engineering Inspector Card */}
        {showInspectionCard && (
          <div
            style={{
              position: 'absolute',
              bottom: '12px',
              right: '12px',
              width: '320px',
              background: '#ffffff',
              border: '1.5px solid #000000',
              borderRadius: '10px',
              padding: '12px 14px',
              boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
              zIndex: 12,
              color: '#000000',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>{activeComp.name}</span>
              <button
                type="button"
                onClick={() => setShowInspectionCard(false)}
                style={{
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#000000',
                  borderRadius: '4px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: '2px 6px',
                }}
              >
                ✕
              </button>
            </div>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0284c7', marginBottom: '4px' }}>
              {activeComp.material}
            </div>
            <div style={{ fontSize: '0.72rem', fontFamily: 'monospace', background: '#f8fafc', padding: '4px 6px', borderRadius: '4px', marginBottom: '6px' }}>
              {activeComp.spec}
            </div>
            <p style={{ margin: 0, fontSize: '0.75rem', lineHeight: 1.45, color: '#000000' }}>
              {activeComp.role}
            </p>
          </div>
        )}
      </div>

      {/* Video-Editing Keyframed Animation Director Footer Bar */}
      <div
        style={{
          padding: '10px 14px',
          background: '#f8fafc',
          borderTop: '1px solid #cbd5e1',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => handleStageSelect(activeStageIndex - 1)}
              style={{ padding: '4px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#000000', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
            >
              ⏮ Prev
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              style={{ padding: '4px 12px', borderRadius: '6px', border: '1px solid #000000', background: isPlaying ? '#0f172a' : '#ffffff', color: isPlaying ? '#ffffff' : '#000000', fontWeight: 800, fontSize: '0.74rem', cursor: 'pointer' }}
            >
              {isPlaying ? '⏸ Pause Cinema' : '▶ Play Cinema'}
            </button>
            <button
              type="button"
              onClick={() => handleStageSelect(activeStageIndex + 1)}
              style={{ padding: '4px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#000000', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
            >
              Next ⏭
            </button>
            <button
              type="button"
              onClick={() => handleStageSelect(0)}
              style={{ padding: '4px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#000000', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
            >
              ↻ Replay
            </button>
          </div>

          {/* Interactive Timeline Scrubber */}
          <div style={{ flex: '1 1 220px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.70rem', fontWeight: 800, fontFamily: 'monospace', minWidth: '34px', textAlign: 'right' }}>
              {Math.max(0, Math.round(timelineProgress * 100))}%
            </span>
            <input
              type="range"
              min="0"
              max="0.999"
              step="0.005"
              value={timelineProgress}
              onChange={handleScrub}
              style={{ flex: 1, accentColor: '#0284c7', cursor: 'pointer' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {[0.5, 1, 2].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setPlaybackSpeed(spd)}
                style={{
                  padding: '3px 8px',
                  borderRadius: '5px',
                  fontSize: '0.70rem',
                  fontWeight: 700,
                  border: playbackSpeed === spd ? '1px solid #000000' : '1px solid #cbd5e1',
                  background: playbackSpeed === spd ? '#000000' : '#ffffff',
                  color: playbackSpeed === spd ? '#ffffff' : '#000000',
                  cursor: 'pointer',
                }}
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>

        {/* 6 Shot Keyframe Pills */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '6px' }}>
          {[
            '1 · Equilibrium',
            '2 · E-Field',
            '3 · Inversion',
            '4 · Tunneling',
            '5 · Pinch-Off',
            '6 · Retention',
          ].map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => handleStageSelect(i)}
              style={{
                padding: '4px 6px',
                fontSize: '0.70rem',
                fontWeight: 800,
                borderRadius: '5px',
                border: activeStageIndex === i ? '1.5px solid #000000' : '1px solid #cbd5e1',
                background: activeStageIndex === i ? '#0284c7' : '#ffffff',
                color: activeStageIndex === i ? '#ffffff' : '#000000',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div style={{ fontSize: '0.75rem', color: '#000000', fontWeight: 600 }}>
          {currentStageInfo.desc} <span style={{ color: '#475569' }}>({currentStageInfo.subtitle})</span>
        </div>
      </div>
    </div>
  );
}
