import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  setupStudioEnvironment,
  createBeveledBoxGeometry,
  createBrushedMetalTextures,
  createGlowSpriteTexture,
} from '../core/threeStudio.js';

export default function LandingScene({ onInspectPart }) {
  const outerWrapperRef = useRef(null);
  const nativeFsRef = useRef(false);
  const containerRef = useRef(null);
  const [activeHotspot, setActiveHotspot] = useState(null);
  const [isMaximized, setIsMaximized] = useState(false);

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
        try { await document.exitFullscreen(); } catch {}
      }
      nativeFsRef.current = false;
    }
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    if (isMaximized) document.body.style.overflow = 'hidden';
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

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // 1. Clean White Studio Scene & Camera
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);

    const camera = new THREE.PerspectiveCamera(
      38,
      container.clientWidth / container.clientHeight,
      0.1,
      100
    );
    camera.position.set(0, 3.6, 5.9);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const disposeEnv = setupStudioEnvironment(scene, renderer, 0.90);
    const metalTex = createBrushedMetalTextures();
    const glowTex = createGlowSpriteTexture('#ffffff', '#0284c7', 'rgba(2, 132, 199, 0)');

    // 2. Studio Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(6, 10, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.5);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    // Subtle ground grid + radial shadow
    const gridHelper = new THREE.GridHelper(12, 24, 0xcbd5e1, 0xf1f5f9);
    gridHelper.position.y = -0.82;
    scene.add(gridHelper);

    const shCanvas = document.createElement('canvas');
    shCanvas.width = 256;
    shCanvas.height = 256;
    const shCtx = shCanvas.getContext('2d');
    const shGrad = shCtx.createRadialGradient(128, 128, 10, 128, 128, 120);
    shGrad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
    shGrad.addColorStop(0.7, 'rgba(15, 23, 42, 0.05)');
    shGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    shCtx.fillStyle = shGrad;
    shCtx.fillRect(0, 0, 256, 256);
    const floorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 6.5),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCanvas), transparent: true, depthWrite: false })
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = -0.80;
    scene.add(floorShadow);

    // 3. Detailed FBGA NAND Chip Assembly
    const chipGroup = new THREE.Group();
    scene.add(chipGroup);

    // Chamfered PCB Laminate with Copper Trace Routing Texture
    const pcbCanvas = document.createElement('canvas');
    pcbCanvas.width = 512;
    pcbCanvas.height = 512;
    const pCtx = pcbCanvas.getContext('2d');
    pCtx.fillStyle = '#064e3b';
    pCtx.fillRect(0, 0, 512, 512);
    pCtx.strokeStyle = '#059669';
    pCtx.lineWidth = 2;
    for (let k = 24; k < 512; k += 16) {
      pCtx.beginPath();
      pCtx.moveTo(k, 24);
      pCtx.lineTo(k, 488);
      pCtx.stroke();
      pCtx.beginPath();
      pCtx.moveTo(24, k);
      pCtx.lineTo(488, k);
      pCtx.stroke();
    }
    // Gold bond finger ring
    pCtx.strokeStyle = '#fbbf24';
    pCtx.lineWidth = 5;
    pCtx.strokeRect(72, 72, 368, 368);

    const substrateMat = new THREE.MeshStandardMaterial({
      map: new THREE.CanvasTexture(pcbCanvas),
      roughness: 0.34,
      metalness: 0.25,
    });

    const substrateMesh = new THREE.Mesh(createBeveledBoxGeometry(4.3, 0.24, 4.3, 0.05, 3), substrateMat);
    substrateMesh.position.y = -0.12;
    substrateMesh.castShadow = true;
    substrateMesh.receiveShadow = true;
    substrateMesh.userData = { id: 'substrate', name: 'FBGA Organic Package Substrate', desc: 'Multi-layer BT laminate routing high-density UFS 4.0 differential M-PHY traces and power delivery networks.' };
    chipGroup.add(substrateMesh);

    // Die-Attach Epoxy Fillet Skirt
    const epoxyMesh = new THREE.Mesh(
      createBeveledBoxGeometry(2.65, 0.06, 2.65, 0.03, 2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.1 })
    );
    epoxyMesh.position.y = 0.025;
    chipGroup.add(epoxyMesh);

    // Detailed Lithography Silicon Die
    const dieCanvas = document.createElement('canvas');
    dieCanvas.width = 512;
    dieCanvas.height = 512;
    const dCtx = dieCanvas.getContext('2d');
    dCtx.fillStyle = '#0f172a';
    dCtx.fillRect(0, 0, 512, 512);

    // 4 Memory Plane Sub-Arrays with fine bitline/wordline lithography striations
    const planes = [[38, 38], [268, 38], [38, 268], [268, 268]];
    planes.forEach(([px, py]) => {
      dCtx.fillStyle = '#1e293b';
      dCtx.fillRect(px, py, 206, 206);
      dCtx.strokeStyle = '#38bdf8';
      dCtx.lineWidth = 1.5;
      dCtx.strokeRect(px, py, 206, 206);
      dCtx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      dCtx.lineWidth = 1;
      for (let g = 12; g < 206; g += 12) {
        dCtx.beginPath();
        dCtx.moveTo(px + g, py);
        dCtx.lineTo(px + g, py + 206);
        dCtx.stroke();
      }
    });

    // Center row/column decoder + charge pump strip
    dCtx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    dCtx.fillRect(100, 210, 312, 92);
    dCtx.strokeStyle = '#f59e0b';
    dCtx.strokeRect(100, 210, 312, 92);
    dCtx.fillStyle = '#ffffff';
    dCtx.font = 'bold 22px "JetBrains Mono", monospace';
    dCtx.textAlign = 'center';
    dCtx.fillText('QUANTUM MEMORY DIE', 256, 248);
    dCtx.font = '600 15px "JetBrains Mono", monospace';
    dCtx.fillStyle = '#7dd3fc';
    dCtx.fillText('9.0 nm SiO₂ · 18V ISPP ARRAY', 256, 278);

    const dieMat = new THREE.MeshPhysicalMaterial({
      map: new THREE.CanvasTexture(dieCanvas),
      metalness: 0.78,
      roughness: 0.14,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    });
    const dieMesh = new THREE.Mesh(createBeveledBoxGeometry(2.45, 0.18, 2.45, 0.025, 3), dieMat);
    dieMesh.position.y = 0.12;
    dieMesh.castShadow = true;
    dieMesh.userData = { id: 'die', name: '3D NAND Monolithic Silicon Die', desc: 'Monolithic semiconductor wafer die housing 4 memory planes, Dickson charge pumps, and billions of floating-gate cells.' };
    chipGroup.add(dieMesh);

    // 8 SMT Ceramic MLCC Decoupling Capacitors on Substrate
    const mlccBodyMat = new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.38, metalness: 0.1 });
    const mlccCapMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.20, metalness: 0.92 });
    [
      [-1.7, 0.04, -0.7], [-1.7, 0.04, 0.7],
      [1.7, 0.04, -0.7], [1.7, 0.04, 0.7],
      [-0.7, 0.04, 1.7], [0.7, 0.04, 1.7],
    ].forEach(([cx, cy, cz]) => {
      const cap = new THREE.Mesh(createBeveledBoxGeometry(0.16, 0.08, 0.10, 0.012, 2), mlccBodyMat);
      cap.position.set(cx, cy, cz);
      chipGroup.add(cap);
      [-0.08, 0.08].forEach((tx) => {
        const term = new THREE.Mesh(createBeveledBoxGeometry(0.035, 0.084, 0.105, 0.008, 2), mlccCapMat);
        term.position.set(cx + tx, cy, cz);
        chipGroup.add(term);
      });
    });

    // 40 Catenary Gold Wire Bonds (25 µm Au)
    const goldWireMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.96,
      roughness: 0.18,
      bumpMap: metalTex.bumpMap,
      bumpScale: 0.003,
    });
    const bondWires = [];
    for (let side = 0; side < 4; side++) {
      const angle = (side * Math.PI) / 2;
      for (let i = 0; i < 10; i++) {
        const t = (i / 9 - 0.5) * 1.85;
        const pStart = new THREE.Vector3(t, 0.21, 1.16).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        const pEnd = new THREE.Vector3(t * 1.48, 0.008, 1.56).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        const pMid = new THREE.Vector3().addVectors(pStart, pEnd).multiplyScalar(0.5);
        pMid.y += 0.34;
        const curve = new THREE.QuadraticBezierCurve3(pStart, pMid, pEnd);
        const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.013, 8, false), goldWireMat);
        wireMesh.userData = { id: 'wires', name: '25 µm Gold Wire Bonds', desc: 'Catenary wire-bond interconnects carrying high-voltage ISPP programming pulses and serialized UFS data to the die.' };
        chipGroup.add(wireMesh);
        bondWires.push(wireMesh);
      }
    }

    // Shiny SnAgCu BGA Solder Ball Matrix underneath
    const ballGeo = new THREE.SphereGeometry(0.085, 16, 16);
    const solderBallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.95, roughness: 0.14 });
    for (let x = -1.8; x <= 1.8; x += 0.45) {
      for (let z = -1.8; z <= 1.8; z += 0.45) {
        if (Math.abs(x) < 0.55 && Math.abs(z) < 0.55) continue;
        const ball = new THREE.Mesh(ballGeo, solderBallMat);
        ball.position.set(x, -0.30, z);
        chipGroup.add(ball);
      }
    }

    // Subtle Electron Activity Sprites hovering near Die Array
    const activitySprites = [];
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.55, depthWrite: false })
      );
      sp.scale.set(0.14, 0.14, 0.14);
      sp.position.set((Math.random() - 0.5) * 2.1, 0.25 + Math.random() * 0.25, (Math.random() - 0.5) * 2.1);
      sp.userData = { phase: Math.random() * Math.PI * 2, baseY: sp.position.y };
      chipGroup.add(sp);
      activitySprites.push(sp);
    }

    // 4. Interactive Orbit & Raycasting
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let isDragging = false;
    let prevMouseX = 0;
    let prevMouseY = 0;
    let rotX = 0.28;
    let rotY = 0.6;
    let targetRotX = 0.28;
    let targetRotY = 0.6;

    const handlePointerDown = (e) => {
      isDragging = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects([dieMesh, substrateMesh, ...bondWires]);
      if (hits.length > 0) {
        const hitData = hits[0].object.userData;
        setActiveHotspot(hitData);
        onInspectPart?.(hitData);
      }
    };
    const handlePointerMove = (e) => {
      if (!isDragging) return;
      targetRotY += (e.clientX - prevMouseX) * 0.007;
      targetRotX = Math.max(-0.2, Math.min(1.05, targetRotX + (e.clientY - prevMouseY) * 0.007));
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    };
    const handlePointerUp = () => { isDragging = false; };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    let animId;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const time = clock.getElapsedTime();
      if (!isDragging) targetRotY += delta * 0.22;
      rotX += (targetRotX - rotX) * 0.08;
      rotY += (targetRotY - rotY) * 0.08;
      chipGroup.rotation.x = rotX;
      chipGroup.rotation.y = rotY;
      chipGroup.position.y = Math.sin(time * 1.4) * 0.06;

      activitySprites.forEach((sp) => {
        sp.position.y = sp.userData.baseY + Math.sin(time * 2.2 + sp.userData.phase) * 0.04;
      });

      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      disposeEnv();
      renderer.dispose();
      if (dom.parentNode) dom.parentNode.removeChild(dom);
    };
  }, [onInspectPart]);

  return (
    <div
      ref={outerWrapperRef}
      style={
        isMaximized
          ? { position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 9999, background: '#FFFFFF' }
          : { position: 'relative', width: '100%', height: '100%', background: '#FFFFFF' }
      }
    >
      <div ref={containerRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} />

      <button
        onClick={toggleMaximize}
        style={{
          position: 'absolute',
          top: '12px',
          right: '12px',
          zIndex: 25,
          background: isMaximized ? '#000000' : '#FFFFFF',
          color: isMaximized ? '#FFFFFF' : '#000000',
          border: '1.5px solid #000000',
          borderRadius: '6px',
          padding: '4px 10px',
          fontSize: '10px',
          fontWeight: 800,
          fontFamily: 'var(--font-mono)',
          cursor: 'pointer',
        }}
      >
        {isMaximized ? '✕ EXIT FULL SCREEN' : '⛶ MAXIMIZE'}
      </button>

      <div style={{
        position: 'absolute',
        bottom: '12px',
        left: '16px',
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        background: 'rgba(255, 255, 255, 0.94)',
        padding: '5px 11px',
        borderRadius: '6px',
        border: '1px solid #CBD5E1',
        fontSize: '10px',
        fontFamily: 'var(--font-mono)',
        color: '#000000',
        fontWeight: 600,
      }}>
        <span className="status-dot cyan pulse" />
        <span>3D FBGA NAND CHIP · DRAG TO ROTATE · CLICK DIE OR WIRE BONDS</span>
      </div>

      {activeHotspot && (
        <div style={{
          position: 'absolute',
          top: '48px',
          right: '12px',
          maxWidth: '300px',
          background: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(8px)',
          border: '1.5px solid #000000',
          borderRadius: '10px',
          padding: '12px 16px',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
          zIndex: 20,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '9px', fontFamily: 'var(--font-mono)', color: '#0369A1', fontWeight: 700, textTransform: 'uppercase' }}>COMPONENT INSPECTION</span>
            <button
              onClick={() => setActiveHotspot(null)}
              style={{ background: 'none', border: 'none', color: '#000000', cursor: 'pointer', fontSize: '14px', padding: '0 4px' }}
            >
              ✕
            </button>
          </div>
          <h4 style={{ margin: '0 0 4px 0', fontSize: '14px', color: '#000000' }}>{activeHotspot.name}</h4>
          <p style={{ margin: '0', fontSize: '12px', color: '#111827', lineHeight: '1.45' }}>{activeHotspot.desc}</p>
        </div>
      )}
    </div>
  );
}
