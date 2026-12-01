import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  setupStudioEnvironment,
  createBrushedMetalTextures,
  createBeveledBoxGeometry,
} from '../core/threeStudio.js';

export default function Smartphone3DScene({
  powered = true,
  activePhoto = null,
  activeTab = 'Photos',
  saveAnimStage = 0, // 0 = idle, 1..5 = live photo save pipeline animation
}) {
  const outerWrapperRef = useRef(null);
  const nativeFsRef = useRef(false);
  const containerRef = useRef(null);
  const [viewAngle, setViewAngle] = useState('iso');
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
        try { await document.exitFullscreen(); } catch { }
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

    const camera = new THREE.PerspectiveCamera(32, container.clientWidth / container.clientHeight, 0.1, 50);
    camera.position.set(0, 0.15, 7.2);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const disposeEnv = setupStudioEnvironment(scene, renderer, 0.92);
    const metalTex = createBrushedMetalTextures();

    // 2. Studio Lighting Rig
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf5, 2.3);
    keyLight.position.set(5, 8, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.6);
    rimLight.position.set(-6, 4, -6);
    scene.add(rimLight);

    // Radial soft pedestal shadow
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 256;
    shCanvas.height = 256;
    const shCtx = shCanvas.getContext('2d');
    const shGrad = shCtx.createRadialGradient(128, 128, 8, 128, 128, 120);
    shGrad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
    shGrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.06)');
    shGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    shCtx.fillStyle = shGrad;
    shCtx.fillRect(0, 0, 256, 256);
    const floorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 5.2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCanvas), transparent: true, depthWrite: false })
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = -2.28;
    scene.add(floorShadow);

    // 3. Complete Flagship Smartphone Assembly
    const phoneGroup = new THREE.Group();
    scene.add(phoneGroup);

    const phoneW = 1.84;
    const phoneH = 3.78;
    const phoneD = 0.19;
    const cornerR = 0.29;

    const titaniumFrameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.90,
      roughness: 0.24,
      bumpMap: metalTex.bumpMap,
      bumpScale: 0.005,
    });

    const backGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    });

    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.15, metalness: 0.3 });

    // Dynamic High-DPI OLED Display Canvas
    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 512;
    screenCanvas.height = 1024;
    const sCtx = screenCanvas.getContext('2d');

    // Preload real activePhoto preview image if available
    let cachedPhotoImg = null;
    if (activePhoto?.preview) {
      const imgObj = new Image();
      imgObj.onload = () => {
        cachedPhotoImg = imgObj;
        drawScreen(saveAnimStage, Date.now() * 0.0016);
        screenTexture.needsUpdate = true;
      };
      imgObj.src = activePhoto.preview;
    }

    const drawScreen = (animStage = 0, pulseT = 0) => {
      if (!sCtx) return;
      if (!powered) {
        sCtx.fillStyle = '#05070a';
        sCtx.fillRect(0, 0, 512, 1024);
        return;
      }

      const grad = sCtx.createLinearGradient(0, 0, 512, 1024);
      grad.addColorStop(0, '#050811');
      grad.addColorStop(0.55, '#0f172a');
      grad.addColorStop(1, '#0c4a6e');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 512, 1024);

      sCtx.fillStyle = '#ffffff';
      sCtx.font = 'bold 26px Inter, sans-serif';
      sCtx.fillText('9:41', 42, 58);

      // Signal bars & realistic battery icon
      for (let b = 0; b < 4; b++) {
        sCtx.fillStyle = '#ffffff';
        sCtx.fillRect(368 + b * 9, 54 - b * 4, 6, 8 + b * 4);
      }
      sCtx.strokeStyle = 'rgba(255,255,255,0.8)';
      sCtx.lineWidth = 2.5;
      sCtx.beginPath();
      sCtx.roundRect(415, 38, 48, 22, 5);
      sCtx.stroke();
      sCtx.fillStyle = '#22c55e';
      sCtx.beginPath();
      sCtx.roundRect(419, 42, 36, 14, 3);
      sCtx.fill();

      if (activePhoto) {
        sCtx.fillStyle = 'rgba(255, 255, 255, 0.10)';
        sCtx.beginPath();
        sCtx.roundRect(32, 130, 448, 450, 28);
        sCtx.fill();

        sCtx.fillStyle = '#ffffff';
        sCtx.font = 'bold 26px Inter, sans-serif';
        sCtx.fillText(activePhoto.title || activePhoto.name || 'Saved Photograph', 54, 185);

        sCtx.font = '18px JetBrains Mono, monospace';
        sCtx.fillStyle = '#38bdf8';
        sCtx.fillText(`${activePhoto.sizeBytes || activePhoto.size || 256} Bytes · LBA 0x00`, 54, 224);

        // Actual photograph inside rounded OLED preview frame
        sCtx.save();
        sCtx.beginPath();
        sCtx.roundRect(54, 246, 404, 254, 18);
        sCtx.clip();
        if (cachedPhotoImg) {
          sCtx.drawImage(cachedPhotoImg, 54, 246, 404, 254);
        } else {
          const picGrad = sCtx.createLinearGradient(54, 246, 458, 500);
          picGrad.addColorStop(0, '#0284c7');
          picGrad.addColorStop(0.6, '#38bdf8');
          picGrad.addColorStop(1, '#0f766e');
          sCtx.fillStyle = picGrad;
          sCtx.fillRect(54, 246, 404, 254);
        }
        if (animStage > 0) {
          const scanY = 246 + ((Math.sin(pulseT * 3) * 0.5 + 0.5) * 246);
          sCtx.fillStyle = 'rgba(254, 240, 138, 0.9)';
          sCtx.fillRect(54, scanY, 404, 5);
        }
        sCtx.restore();

        sCtx.fillStyle = '#e2e8f0';
        sCtx.font = '19px JetBrains Mono, monospace';
        sCtx.fillText('BYTE 0x41 -> [0,1,0,0,0,0,0,1]', 54, 545);
      } else {
        sCtx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        sCtx.beginPath();
        sCtx.roundRect(36, 140, 440, 260, 24);
        sCtx.fill();
        sCtx.fillStyle = '#ffffff';
        sCtx.font = 'bold 28px Inter, sans-serif';
        sCtx.fillText('Quantum Memory Lab', 60, 210);
        sCtx.fillStyle = '#cbd5e1';
        sCtx.font = '22px Inter, sans-serif';
        sCtx.fillText('Active App: ' + activeTab, 60, 255);
      }

      // Live NAND Storage Status Widget
      sCtx.fillStyle = animStage > 0 ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 255, 255, 0.1)';
      sCtx.beginPath();
      sCtx.roundRect(36, 610, 440, 195, 24);
      sCtx.fill();
      sCtx.fillStyle = '#ffffff';
      sCtx.font = 'bold 22px JetBrains Mono, monospace';
      sCtx.fillText(animStage > 0 ? `SAVING TO NAND: STAGE ${animStage}/5` : 'UFS 4.0 FLASH STATUS', 60, 665);
      sCtx.font = '18px JetBrains Mono, monospace';
      sCtx.fillStyle = '#7dd3fc';
      sCtx.fillText('18.0 V ISPP · 9.0 nm SiO₂ Tunneling', 60, 710);
      sCtx.fillStyle = '#a7f3d0';
      sCtx.fillText('SECDED (8,4) ECC Verified ✓', 60, 755);

      sCtx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      sCtx.beginPath();
      sCtx.roundRect(40, 880, 432, 82, 40);
      sCtx.fill();
      sCtx.fillStyle = '#ffffff';
      sCtx.beginPath();
      sCtx.roundRect(176, 995, 160, 8, 4);
      sCtx.fill();
    };

    drawScreen(saveAnimStage, 0);
    const screenTexture = new THREE.CanvasTexture(screenCanvas);
    screenTexture.generateMipmaps = true;
    screenTexture.minFilter = THREE.LinearMipmapLinearFilter;

    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTexture,
      roughness: 0.08,
      metalness: 0.08,
    });

    // A. Extruded Titanium Chassis with Chamfered Frame
    const phoneShape = new THREE.Shape();
    const x0 = -phoneW / 2, y0 = -phoneH / 2, w = phoneW, h = phoneH, r = cornerR;
    phoneShape.moveTo(x0 + r, y0);
    phoneShape.lineTo(x0 + w - r, y0);
    phoneShape.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    phoneShape.lineTo(x0 + w, y0 + h - r);
    phoneShape.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
    phoneShape.lineTo(x0 + r, y0 + h);
    phoneShape.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
    phoneShape.lineTo(x0, y0 + r);
    phoneShape.quadraticCurveTo(x0, y0, x0 + r, y0);

    const chassisGeo = new THREE.ExtrudeGeometry(phoneShape, {
      depth: phoneD,
      bevelEnabled: true,
      bevelSegments: 5,
      steps: 1,
      bevelSize: 0.025,
      bevelThickness: 0.025,
    });
    chassisGeo.center();
    const chassisMesh = new THREE.Mesh(chassisGeo, titaniumFrameMat);
    chassisMesh.castShadow = true;
    chassisMesh.receiveShadow = true;
    phoneGroup.add(chassisMesh);

    // Antenna isolation bands on titanium sides
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.1 });
    [-phoneW / 2 - 0.022, phoneW / 2 + 0.022].forEach((bx) => {
      [-phoneH / 2 + 0.45, phoneH / 2 - 0.45].forEach((by) => {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.14), bandMat);
        band.position.set(bx, by, 0);
        phoneGroup.add(band);
      });
    });

    // B. Rounded Back Frosted Ceramic Glass Plate
    const backShape = new THREE.Shape();
    const bw = phoneW - 0.08, bh = phoneH - 0.08, br = 0.25;
    backShape.moveTo(-bw / 2 + br, -bh / 2);
    backShape.lineTo(bw / 2 - br, -bh / 2);
    backShape.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, -bh / 2 + br);
    backShape.lineTo(bw / 2, bh / 2 - br);
    backShape.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - br, bh / 2);
    backShape.lineTo(-bw / 2 + br, bh / 2);
    backShape.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - br);
    backShape.lineTo(-bw / 2, -bh / 2 + br);
    backShape.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + br, -bh / 2);
    const backPlate = new THREE.Mesh(new THREE.ShapeGeometry(backShape), backGlassMat);
    backPlate.position.set(0, 0, -phoneD / 2 - 0.027);
    backPlate.rotation.y = Math.PI;
    phoneGroup.add(backPlate);

    // C. Rounded Chamfered Camera Island Plateau (Zero sharp BoxGeometry!)
    const cameraPlateauGeo = createBeveledBoxGeometry(0.76, 0.78, 0.06, 0.14, 4);
    const cameraPlateauMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.18,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const cameraPlateau = new THREE.Mesh(cameraPlateauGeo, cameraPlateauMat);
    cameraPlateau.position.set(-phoneW / 2 + 0.50, phoneH / 2 - 0.53, -phoneD / 2 - 0.05);
    phoneGroup.add(cameraPlateau);

    // Multi-Element Sapphire Camera Lenses
    const lensPositions = [
      [-phoneW / 2 + 0.36, phoneH / 2 - 0.38],
      [-phoneW / 2 + 0.36, phoneH / 2 - 0.68],
      [-phoneW / 2 + 0.64, phoneH / 2 - 0.53],
    ];

    const outerBezelGeo = new THREE.CylinderGeometry(0.125, 0.13, 0.055, 32);
    const innerBaffleGeo = new THREE.CylinderGeometry(0.098, 0.098, 0.06, 32);
    const sensorEyeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.064, 24);
    const lensGlassGeo = new THREE.CylinderGeometry(0.094, 0.094, 0.068, 32);

    const outerBezelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.96, roughness: 0.14 });
    const innerBaffleMat = new THREE.MeshStandardMaterial({ color: 0x090d14, metalness: 0.2, roughness: 0.6 });
    const sensorEyeMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.9, roughness: 0.1, emissive: 0x0c4a6e, emissiveIntensity: 0.5 });
    const lensGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.05,
      roughness: 0.03,
      transmission: 0.92,
      ior: 1.77,
      clearcoat: 1.0,
    });

    lensPositions.forEach(([lx, ly]) => {
      const bz = new THREE.Mesh(outerBezelGeo, outerBezelMat);
      bz.rotation.x = Math.PI / 2;
      bz.position.set(lx, ly, -phoneD / 2 - 0.088);
      phoneGroup.add(bz);

      const baf = new THREE.Mesh(innerBaffleGeo, innerBaffleMat);
      baf.rotation.x = Math.PI / 2;
      baf.position.set(lx, ly, -phoneD / 2 - 0.09);
      phoneGroup.add(baf);

      const eye = new THREE.Mesh(sensorEyeGeo, sensorEyeMat);
      eye.rotation.x = Math.PI / 2;
      eye.position.set(lx, ly, -phoneD / 2 - 0.092);
      phoneGroup.add(eye);

      const glass = new THREE.Mesh(lensGlassGeo, lensGlassMat);
      glass.rotation.x = Math.PI / 2;
      glass.position.set(lx, ly, -phoneD / 2 - 0.095);
      phoneGroup.add(glass);
    });

    // Dual-tone Flash & LiDAR ToF Scanner
    const flash = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.04, 24),
      new THREE.MeshPhysicalMaterial({ color: 0xfef08a, roughness: 0.15, clearcoat: 1.0 })
    );
    flash.rotation.x = Math.PI / 2;
    flash.position.set(-phoneW / 2 + 0.64, phoneH / 2 - 0.34, -phoneD / 2 - 0.085);
    phoneGroup.add(flash);

    const lidar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.2, metalness: 0.4 })
    );
    lidar.rotation.x = Math.PI / 2;
    lidar.position.set(-phoneW / 2 + 0.64, phoneH / 2 - 0.72, -phoneD / 2 - 0.085);
    phoneGroup.add(lidar);

    // D. Rounded Front Display Glass + Dynamic Island
    const frontScreen = new THREE.Mesh(new THREE.ShapeGeometry(backShape), powered ? screenMat : bezelMat);
    const uvAttr = frontScreen.geometry.attributes.position;
    const uvs = [];
    for (let i = 0; i < uvAttr.count; i++) {
      const px = uvAttr.getX(i);
      const py = uvAttr.getY(i);
      uvs.push((px + bw / 2) / bw, (py + bh / 2) / bh);
    }
    frontScreen.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    frontScreen.position.set(0, 0, phoneD / 2 + 0.027);
    phoneGroup.add(frontScreen);

    const islandMesh = new THREE.Mesh(createBeveledBoxGeometry(0.50, 0.13, 0.02, 0.05, 3), bezelMat);
    islandMesh.position.set(0, phoneH / 2 - 0.16, phoneD / 2 + 0.032);
    phoneGroup.add(islandMesh);

    const selfieMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.030, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.04, clearcoat: 1.0, emissive: 0x0369a1, emissiveIntensity: 0.45 })
    );
    selfieMesh.position.set(0.14, phoneH / 2 - 0.16, phoneD / 2 + 0.045);
    phoneGroup.add(selfieMesh);

    // E. Chamfered Side Buttons, Precision Speaker Slots & Machined USB-C Port
    const btnMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.92, roughness: 0.20 });
    [
      [-phoneW / 2 - 0.035, phoneH / 2 - 0.65, 0.14],
      [-phoneW / 2 - 0.035, phoneH / 2 - 0.95, 0.25],
      [-phoneW / 2 - 0.035, phoneH / 2 - 1.25, 0.25],
      [phoneW / 2 + 0.035, phoneH / 2 - 0.95, 0.34],
    ].forEach(([bx, by, bh2]) => {
      const btn = new THREE.Mesh(createBeveledBoxGeometry(0.03, bh2, 0.055, 0.01, 2), btnMat);
      btn.position.set(bx, by, 0);
      phoneGroup.add(btn);
    });

    // USB-C port + speaker perforations
    const usbcSlot = new THREE.Mesh(createBeveledBoxGeometry(0.24, 0.05, 0.06, 0.018, 2), bezelMat);
    usbcSlot.position.set(0, -phoneH / 2 - 0.024, 0);
    phoneGroup.add(usbcSlot);

    const holeGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.04, 12);
    [-0.45, -0.38, -0.31, -0.24, 0.24, 0.31, 0.38, 0.45].forEach((hx) => {
      const hole = new THREE.Mesh(holeGeo, bezelMat);
      hole.position.set(hx, -phoneH / 2 - 0.024, 0);
      phoneGroup.add(hole);
    });

    // 4. Orbit Controls & Presets
    let isDragging = false;
    let prevMouse = { x: 0, y: 0 };
    let targetRotation = { x: 0.16, y: 0.48 };

    const setPresetAngle = (ang) => {
      setViewAngle(ang);
      if (ang === 'front') {
        targetRotation.x = 0;
        targetRotation.y = 0;
      } else if (ang === 'back') {
        targetRotation.x = 0.05;
        targetRotation.y = Math.PI;
      } else {
        targetRotation.x = 0.18;
        targetRotation.y = 0.52;
      }
    };

    const onPointerDown = (e) => {
      isDragging = true;
      prevMouse = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e) => {
      if (!isDragging) return;
      const dx = (e.clientX - prevMouse.x) * 0.008;
      const dy = (e.clientY - prevMouse.y) * 0.008;
      targetRotation.y += dx;
      targetRotation.x = Math.max(-0.9, Math.min(0.9, targetRotation.x + dy));
      prevMouse = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => { isDragging = false; };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let animId;
    let frameIdx = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      frameIdx++;
      phoneGroup.rotation.y += (targetRotation.y - phoneGroup.rotation.y) * 0.1;
      phoneGroup.rotation.x += (targetRotation.x - phoneGroup.rotation.x) * 0.1;
      const t = Date.now() * 0.0016;
      phoneGroup.position.y = Math.sin(t) * 0.04;

      if (saveAnimStage > 0 && frameIdx % 4 === 0) {
        drawScreen(saveAnimStage, t);
        screenTexture.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    container._setPreset = setPresetAngle;

    return () => {
      cancelAnimationFrame(animId);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      resizeObserver.disconnect();
      disposeEnv();
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [powered, activePhoto, activeTab, saveAnimStage]);

  return (
    <div
      ref={outerWrapperRef}
      style={
        isMaximized
          ? { position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 9999, background: '#FFFFFF' }
          : { position: 'relative', width: '100%', height: '100%', minHeight: '580px', background: '#FFFFFF' }
      }
    >
      <div ref={containerRef} style={{ width: '100%', height: '100%', minHeight: isMaximized ? '100vh' : '580px', cursor: 'grab' }} />

      {/* Angle Switcher */}
      <div
        style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          display: 'flex',
          gap: '4px',
          background: 'rgba(255, 255, 255, 0.95)',
          padding: '4px 8px',
          borderRadius: '8px',
          border: '1px solid #CBD5E1',
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
          zIndex: 10,
        }}
      >
        <button
          onClick={() => containerRef.current?._setPreset?.('front')}
          className={`qml-btn ${viewAngle === 'front' ? 'qml-btn-primary' : 'qml-btn-secondary'}`}
          style={{ fontSize: '10px', padding: '3px 8px' }}
        >
          FRONT
        </button>
        <button
          onClick={() => containerRef.current?._setPreset?.('iso')}
          className={`qml-btn ${viewAngle === 'iso' ? 'qml-btn-primary' : 'qml-btn-secondary'}`}
          style={{ fontSize: '10px', padding: '3px 8px' }}
        >
          ISOMETRIC
        </button>
        <button
          onClick={() => containerRef.current?._setPreset?.('back')}
          className={`qml-btn ${viewAngle === 'back' ? 'qml-btn-primary' : 'qml-btn-secondary'}`}
          style={{ fontSize: '10px', padding: '3px 8px' }}
        >
          TRIPLE CAM
        </button>
      </div>

      {/* Maximize Button */}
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
          padding: '5px 10px',
          fontSize: '10px',
          fontWeight: 800,
          fontFamily: 'var(--font-mono)',
          cursor: 'pointer',
        }}
      >
        {isMaximized ? '✕ EXIT FULL SCREEN' : '⛶ MAXIMIZE'}
      </button>

      {/* Drag Tip */}
      <div
        style={{
          position: 'absolute',
          bottom: '12px',
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: '11px',
          color: '#000000',
          fontWeight: 600,
          background: 'rgba(255, 255, 255, 0.94)',
          padding: '4px 12px',
          borderRadius: '14px',
          border: '1px solid #CBD5E1',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          zIndex: 10,
        }}
      >
        Drag to inspect 360° titanium frame, optical camera island & OLED display
      </div>
    </div>
  );
}
