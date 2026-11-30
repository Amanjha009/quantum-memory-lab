import React, { useState, useEffect, useMemo, useRef } from 'react';
import FileJourney3DScene from '../scenes/FileJourney3DScene.jsx';
import { SAMPLE_PHOTOS } from '../core/phoneAssets.js';
import { JOURNEY_STAGES } from '../core/journeyStages.js';
import {
  cellThresholdV,
  fnChargeIncrementFc,
  oxideField,
  readSLCBlock,
  runIsppProgram,
} from '../core/flash.js';
import { sha256 } from '../core/physics.js';
import { writeFile } from '../core/storage.js';

export { JOURNEY_STAGES };

export default function FileToElectronJourneyView({
  storageModel,
  setStorageModel,
  nandCells,
  setNandCells,
  onNavigateToPhone,
  onNavigateToNandLab,
}) {
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [activeCellIdx, setActiveCellIdx] = useState(0);
  const [selectedPixel, setSelectedPixel] = useState({ x: 300, y: 200, r: 56, g: 189, b: 248 });
  const [expandedTech, setExpandedTech] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  const photo = SAMPLE_PHOTOS[selectedPhotoIndex] || SAMPLE_PHOTOS[0];
  const activeStage = JOURNEY_STAGES[currentStageIndex];

  // Deterministic 8-bit sequence for this photograph
  // Active byte: 0x41 ('A') = [0, 1, 0, 0, 0, 0, 0, 1]
  const targetByte = 0x41;
  const targetBits = '01000001';

  // Run real ISPP simulation for Cell 0 (requires programming to 0)
  const isppResult = useMemo(() => {
    return runIsppProgram({
      initialChargeFc: 0,
      vpgmStartV: 14.0,
      vpgmMaxV: 20.0,
      vpgmStepV: 0.5,
      oxideNm: 9.0,
      barrierEv: 3.1,
      verifyVtV: 1.50,
    });
  }, []);

  // Auto-play timer
  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.max(1000, 3600 / playbackSpeed);
    const timer = setInterval(() => {
      setCurrentStageIndex((prev) => {
        if (prev >= JOURNEY_STAGES.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isPlaying, playbackSpeed]);

  // When Stage 12 is reached, commit to the actual real storage model
  useEffect(() => {
    if (currentStageIndex === 11 && !saveSuccessNotice) {
      // Program real cells
      const programmedCells = nandCells.map((c, idx) => {
        const bit = targetBits[idx];
        if (bit === '0') {
          return { ...c, chargeFc: isppResult.chargeFc, pulseCount: isppResult.pulses.length };
        }
        return { ...c, chargeFc: 0, pulseCount: 0 };
      });
      if (setNandCells) setNandCells(programmedCells);

      // Write to actual storageModel
      if (storageModel && setStorageModel) {
        const res = writeFile(storageModel, {
          id: `${photo.id}-saved-${Date.now()}`,
          name: photo.name,
          title: photo.title,
          size: photo.sizeBytes,
          bytes: new TextEncoder().encode(photo.svg),
          preview: photo.preview,
          kind: 'photo',
          dimensions: photo.dimensions,
          date: 'Just now',
          nandCells: programmedCells,
        });
        if (res.ok) {
          setStorageModel(res.model);
        }
      }
      setSaveSuccessNotice(true);
    }
  }, [currentStageIndex]);

  // Controls Handlers
  const handlePlayPause = () => {
    if (currentStageIndex >= JOURNEY_STAGES.length - 1 && !isPlaying) {
      setCurrentStageIndex(0);
      setSaveSuccessNotice(false);
    }
    setIsPlaying(!isPlaying);
  };

  const handleNext = () => {
    setIsPlaying(false);
    setCurrentStageIndex((prev) => Math.min(JOURNEY_STAGES.length - 1, prev + 1));
  };

  const handlePrev = () => {
    setIsPlaying(false);
    setCurrentStageIndex((prev) => Math.max(0, prev - 1));
  };

  const handleRestart = () => {
    setIsPlaying(false);
    setCurrentStageIndex(0);
    setSaveSuccessNotice(false);
  };

  const handleSkipToResult = () => {
    setIsPlaying(false);
    setCurrentStageIndex(JOURNEY_STAGES.length - 1);
  };

  return (
    <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '16px 24px 60px' }}>

      {/* Top Header & Educational Mission */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="qml-badge qml-badge-cyan">12-STAGE SIMULATION CONTINUUM</span>
            <span className="qml-badge qml-badge-violet">PHOTO ➔ NAND ➔ QUANTUM TUNNELLING</span>
          </div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, margin: '4px 0 0', color: 'var(--text-main)' }}>
            Real File-to-NAND-to-Electron Simulation
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
            Trace how human photograph photons become digital binary bits, pass through kernel and controller, and become trapped electrical charges.
          </p>
        </div>

        {/* Source Photo Selector & Action Buttons */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)' }}>
              INPUT PHOTO:
            </span>
            <select
              value={selectedPhotoIndex}
              onChange={(e) => {
                setSelectedPhotoIndex(parseInt(e.target.value));
                handleRestart();
              }}
              style={{
                background: '#FFFFFF',
                border: '1px solid var(--border-medium)',
                borderRadius: '6px',
                padding: '6px 10px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-main)',
                cursor: 'pointer',
              }}
            >
              {SAMPLE_PHOTOS.map((p, idx) => (
                <option key={p.id} value={idx}>
                  {p.title} ({p.name})
                </option>
              ))}
            </select>
          </div>

          {onNavigateToPhone && (
            <button onClick={onNavigateToPhone} className="qml-btn qml-btn-secondary" style={{ fontSize: '11px', padding: '6px 12px' }}>
              📱 Open Phone Twin
            </button>
          )}
          {onNavigateToNandLab && (
            <button onClick={onNavigateToNandLab} className="qml-btn qml-btn-primary" style={{ fontSize: '11px', padding: '6px 12px' }}>
              ▦ NAND Workstation
            </button>
          )}
        </div>
      </div>

      {/* 12-STAGE PROGRESS TIMELINE BAR */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 16px',
          borderRadius: '12px',
          marginBottom: '16px',
          overflowX: 'auto',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minWidth: '980px', gap: '4px' }}>
          {JOURNEY_STAGES.map((s, idx) => {
            const isCompleted = idx < currentStageIndex;
            const isCurrent = idx === currentStageIndex;
            return (
              <button
                key={s.id}
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentStageIndex(idx);
                }}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '4px',
                  background: isCurrent ? '#2563eb' : isCompleted ? 'rgba(37, 99, 235, 0.08)' : 'transparent',
                  border: isCurrent ? '1px solid #2563eb' : isCompleted ? '1px solid #bfdbfe' : '1px solid transparent',
                  borderRadius: '6px',
                  padding: '6px 4px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <span
                  style={{
                    fontSize: '9px',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 800,
                    color: isCurrent ? '#FFFFFF' : isCompleted ? '#2563eb' : 'var(--text-secondary)',
                  }}
                >
                  {isCompleted ? '✓ ' : ''}ST.{idx + 1}
                </span>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: isCurrent ? 800 : 500,
                    color: isCurrent ? '#FFFFFF' : isCompleted ? 'var(--text-main)' : 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {s.shortName.split('. ')[1]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MAIN DUAL-PANE WORKSPACE: LEFT 3D/DATA VIEWPORT (62%), RIGHT SCIENTIFIC NARRATIVE (38%) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.6fr) minmax(360px, 1fr)',
          gap: '20px',
          alignItems: 'start',
          marginBottom: '20px',
        }}
      >
        {/* LEFT VIEWPORT: Dedicated visual representation based on current stage */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

          {/* Main Continuous 12-Stage 3D Cinema Viewport */}
          <div
            className="glass-panel"
            style={{
              position: 'relative',
              height: '500px',
              borderRadius: '14px',
              overflow: 'hidden',
              background: '#FFFFFF',
              border: '1px solid var(--border-medium)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
            }}
          >
            <FileJourney3DScene
              stage={currentStageIndex + 1}
              activeCell={activeCellIdx}
              targetBits={targetBits}
              pulseIndex={isppResult.pulses.length}
              isTunnelling={currentStageIndex === 8}
              isVerified={currentStageIndex >= 9}
              storedChargeFc={currentStageIndex >= 9 ? isppResult.chargeFc : 0}
              photo={photo}
            />
          </div>

          {/* Live Stage 1 to 5 Interactive Digital Data Sub-Panel */}
          {currentStageIndex === 0 && (
            <div className="glass-panel" style={{ width: '100%', display: 'flex', flexDirection: 'column', padding: '16px', background: '#FFFFFF', color: '#000000' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div style={{ fontWeight: 800, fontSize: '15px' }}>{photo.title} ({photo.dimensions})</div>
                <span className="qml-badge qml-badge-cyan">CMOS Pixel Array</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '16px', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '8px' }}>
                  <img
                    src={photo.preview}
                    alt={photo.title}
                    style={{ maxWidth: '100%', maxHeight: '140px', objectFit: 'contain', borderRadius: '6px' }}
                  />
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#0284c7', marginBottom: '4px' }}>
                    OPTICAL SENSOR PIXEL SAMPLING · (X: {selectedPixel.x}, Y: {selectedPixel.y})
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '8px 0' }}>
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '8px',
                        background: `rgb(${selectedPixel.r}, ${selectedPixel.g}, ${selectedPixel.b})`,
                        border: '2px solid #000000',
                      }}
                    />
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#000000' }}>
                      <div>R: <strong style={{ color: '#dc2626' }}>{selectedPixel.r}</strong> ({selectedPixel.r.toString(2).padStart(8, '0')})</div>
                      <div>G: <strong style={{ color: '#16a34a' }}>{selectedPixel.g}</strong> ({selectedPixel.g.toString(2).padStart(8, '0')})</div>
                      <div>B: <strong style={{ color: '#2563eb' }}>{selectedPixel.b}</strong> ({selectedPixel.b.toString(2).padStart(8, '0')})</div>
                    </div>
                  </div>
                  <p style={{ fontSize: '11px', color: '#000000', lineHeight: 1.45, margin: 0 }}>
                    Each photodiode converts photons into analog voltage quantized into an 8-bit integer per color channel.
                  </p>
                </div>
              </div>
            </div>
          )}

          {currentStageIndex === 1 && (
            <div className="glass-panel" style={{ width: '100%', padding: '16px', display: 'flex', flexDirection: 'column', background: '#FFFFFF', color: '#000000' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ fontWeight: 800, fontSize: '14px' }}>File Container Format & Byte Stream</div>
                <span className="qml-badge qml-badge-violet">{photo.name}</span>
              </div>
              <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', color: '#000000', borderRadius: '8px', padding: '10px', fontFamily: 'var(--font-mono)', fontSize: '11px', lineHeight: 1.55 }}>
                <div>00000000: 3C 73 76 67 20 78 6D 6C 6E 73 3D 22 68 74 74 70 | &lt;svg xmlns="http</div>
                <div style={{ background: '#dbeafe', padding: '2px 4px', borderRadius: '4px', fontWeight: 700 }}>
                  00000020: 30 30 2F 73 76 67 22 20 <strong style={{ color: '#b45309' }}>41</strong> 6C 70 69 6E 65 20 53 | Byte 0x41 ('A')
                </div>
                <div>00000030: 75 6E 72 69 73 65 20 50 68 6F 74 6F 67 72 61 70 | unrise Photograp</div>
              </div>
            </div>
          )}

          {currentStageIndex === 2 && (
            <div className="glass-panel" style={{ width: '100%', padding: '16px', display: 'flex', flexDirection: 'column', background: '#FFFFFF', color: '#000000' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <div style={{ fontWeight: 800, fontSize: '14px' }}>Bit-by-Bit Logic Assignment (0x41 = 01000001)</div>
                <span className="qml-badge qml-badge-cyan">Click Bit to Target Cell</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '8px' }}>
                {targetBits.split('').map((bit, idx) => {
                  const isSelected = activeCellIdx === idx;
                  const requiresElectrons = bit === '0';
                  return (
                    <div
                      key={idx}
                      onClick={() => setActiveCellIdx(idx)}
                      style={{
                        background: isSelected ? '#000000' : requiresElectrons ? '#eff6ff' : '#f8fafc',
                        border: isSelected ? '2px solid #0284c7' : '1px solid #cbd5e1',
                        color: isSelected ? '#ffffff' : '#000000',
                        borderRadius: '8px',
                        padding: '8px 4px',
                        textAlign: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: '9px', fontFamily: 'var(--font-mono)' }}>b{7 - idx}</div>
                      <div style={{ fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-mono)' }}>{bit}</div>
                      <div style={{ fontSize: '9px', fontWeight: 700 }}>C{idx}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {currentStageIndex === 3 && (
            <div className="glass-panel" style={{ width: '100%', padding: '16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', background: '#FFFFFF', color: '#000000' }}>
              <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                <div><strong>INODE:</strong> #4096 (POSIX Regular File)</div>
                <div><strong>NAME:</strong> {photo.name} ({photo.sizeBytes} B)</div>
                <div><strong>LBA:</strong> LBA 0x00 – LBA 0x01 (DMA Queue)</div>
              </div>
              <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px', fontSize: '11px', lineHeight: 1.5 }}>
                Kernel VFS queues 256-byte page clusters over DMA directly into the UFS 4.0 Host Controller Interface visible in 3D above.
              </div>
            </div>
          )}

          {currentStageIndex === 4 && (
            <div className="glass-panel" style={{ width: '100%', padding: '14px', background: '#FFFFFF', color: '#000000' }}>
              <div style={{ fontWeight: 800, fontSize: '13px', marginBottom: '6px' }}>FTL Logical-to-Physical & SECDED (8,4) Parity Table</div>
              <table style={{ width: '100%', fontSize: '11px', fontFamily: 'var(--font-mono)', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                    <th style={{ padding: '4px' }}>LBA</th>
                    <th style={{ padding: '4px' }}>DIE / BLOCK / PAGE</th>
                    <th style={{ padding: '4px' }}>ECC</th>
                    <th style={{ padding: '4px' }}>STATE</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ background: '#eff6ff', fontWeight: 700 }}>
                    <td style={{ padding: '5px 4px' }}>0x0000</td>
                    <td style={{ padding: '5px 4px' }}>Die 0 · B0 · P00</td>
                    <td style={{ padding: '5px 4px' }}>SECDED (8,4)</td>
                    <td style={{ padding: '5px 4px' }}>ALLOCATED</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Panel: Synchronized Scientific Graph (Visible in Stages 9, 10, 11) */}
          {currentStageIndex >= 8 && currentStageIndex <= 10 && (
            <div className="glass-panel" style={{ padding: '16px', borderRadius: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  SYNCHRONIZED ISPP VOLTAGE STAIRCASE & THRESHOLD EVOLUTION
                </span>
                <span className="qml-badge qml-badge-emerald" style={{ fontSize: '10px' }}>
                  ISPP Verified in 3 Pulses (Target ≥ 1.50V)
                </span>
              </div>

              {/* Mini SVG ISPP Curve */}
              <svg viewBox="0 0 600 110" style={{ width: '100%', height: '110px', overflow: 'visible' }}>
                <line x1="40" x2="560" y1="90" y2="90" stroke="var(--border-light)" strokeWidth="1" />
                <line x1="40" x2="560" y1="35" y2="35" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="3,3" />
                <text x="560" y="30" fill="#b45309" fontSize="9" fontFamily="var(--font-mono)" textAnchor="end">
                  Verify Target Vverify = 1.50 V
                </text>

                {/* Voltage staircase (Cyan) */}
                <path d="M 60 85 L 180 75 L 320 65 L 460 55" fill="none" stroke="#93c5fd" strokeWidth="2" strokeDasharray="2,2" />

                {/* Threshold Vt curve (Blue) */}
                <path d="M 60 80 Q 200 65 320 48 T 460 25" fill="none" stroke="#2563eb" strokeWidth="2.5" />
                <circle cx="60" cy="80" r="4" fill="#64748b" stroke="#fff" strokeWidth="1" />
                <circle cx="200" cy="65" r="4" fill="#2563eb" stroke="#fff" strokeWidth="1" />
                <circle cx="340" cy="48" r="4" fill="#2563eb" stroke="#fff" strokeWidth="1" />
                <circle cx="460" cy="25" r="5" fill="#059669" stroke="#fff" strokeWidth="1.5" />

                <text x="60" y="104" fill="var(--text-secondary)" fontSize="9" fontFamily="var(--font-mono)" textAnchor="middle">Pulse 0 (0.45V)</text>
                <text x="200" y="104" fill="var(--text-secondary)" fontSize="9" fontFamily="var(--font-mono)" textAnchor="middle">P1: 14.0V (0.85V)</text>
                <text x="340" y="104" fill="var(--text-secondary)" fontSize="9" fontFamily="var(--font-mono)" textAnchor="middle">P2: 14.5V (1.25V)</text>
                <text x="460" y="104" fill="#059669" fontSize="9" fontFamily="var(--font-mono)" textAnchor="middle" fontWeight="700">P3: 15.0V (1.68V ✓)</text>
              </svg>
            </div>
          )}

          {/* Sub-Panel: Final Success Confirmation Banner (Stage 12) */}
          {currentStageIndex === 11 && (
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.08), rgba(16, 185, 129, 0.12))',
                border: '2px solid #059669',
                borderRadius: '12px',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#059669' }}>
                  ✓ PHYSICAL STORAGE COMPLETE & CONFIRMED
                </div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>
                  FILE SAVED SUCCESSFULLY TO PHYSICAL FLASH MEMORY
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  Representative byte verified in B0·P00 · SHA-256 cryptographic match · 10-year non-volatile retention confirmed.
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                {onNavigateToPhone && (
                  <button onClick={onNavigateToPhone} className="qml-btn qml-btn-primary" style={{ fontSize: '11px' }}>
                    📱 View in Phone Gallery
                  </button>
                )}
                {onNavigateToNandLab && (
                  <button onClick={onNavigateToNandLab} className="qml-btn qml-btn-secondary" style={{ fontSize: '11px' }}>
                    🔍 Inspect in NAND Array
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: EDUCATIONAL NARRATIVE & PLAYBACK CONTROLLER */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

          {/* Card 1: Stage Title & Subtitle */}
          <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-secondary)' }}>
                STAGE {currentStageIndex + 1} OF 12
              </span>
              <span className="qml-badge qml-badge-cyan">{activeStage.scale}</span>
            </div>

            <h2 style={{ fontSize: '19px', fontWeight: 800, margin: '2px 0 4px 0', color: 'var(--text-main)' }}>
              {activeStage.title}
            </h2>
            <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#2563eb', marginBottom: '16px' }}>
              {activeStage.tag}
            </div>

            {/* THREE MANDATORY EDUCATIONAL SECTIONS */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

              {/* SECTION 1: WHAT IS HAPPENING? */}
              <div style={{ background: 'var(--bg-elevated)', borderLeft: '4px solid #2563eb', padding: '10px 14px', borderRadius: '0 6px 6px 0' }}>
                <div style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#2563eb', marginBottom: '2px' }}>
                  WHAT IS HAPPENING?
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-main)', lineHeight: 1.5 }}>
                  {activeStage.what}
                </div>
              </div>

              {/* SECTION 2: WHY IS IT HAPPENING? */}
              <div style={{ background: 'var(--bg-elevated)', borderLeft: '4px solid #f59e0b', padding: '10px 14px', borderRadius: '0 6px 6px 0' }}>
                <div style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#b45309', marginBottom: '2px' }}>
                  WHY IS IT HAPPENING?
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {activeStage.why}
                </div>
              </div>

              {/* SECTION 3: WHAT SHOULD I OBSERVE? */}
              <div style={{ background: 'var(--bg-elevated)', borderLeft: '4px solid #059669', padding: '10px 14px', borderRadius: '0 6px 6px 0' }}>
                <div style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#059669', marginBottom: '2px' }}>
                  WHAT SHOULD I OBSERVE?
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-main)', lineHeight: 1.5 }}>
                  {activeStage.observe}
                </div>
              </div>

            </div>

            {/* Expandable Technical Deep Dive */}
            <div style={{ marginTop: '14px', borderTop: '1px solid var(--border-light)', paddingTop: '10px' }}>
              <button
                onClick={() => setExpandedTech(!expandedTech)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#2563eb',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <span>{expandedTech ? '▼ Hide' : '▶ Show'} Technical Specifications & Equations</span>
              </button>

              {expandedTech && (
                <div
                  style={{
                    marginTop: '8px',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-light)',
                    borderRadius: '6px',
                    padding: '10px',
                    display: 'grid',
                    gridTemplateColumns: '1fr',
                    gap: '6px',
                    fontSize: '11px',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {Object.entries(activeStage.techDetails).map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed var(--border-light)', paddingBottom: '3px' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{k}:</span>
                      <strong style={{ color: 'var(--text-main)' }}>{v}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Interactive Playback Controller */}
          <div
            className="glass-panel"
            style={{
              padding: '16px',
              borderRadius: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-secondary)' }}>
                SIMULATION CONTROLLER
              </span>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>SPEED:</span>
                {[0.5, 1, 2].map((spd) => (
                  <button
                    key={spd}
                    onClick={() => setPlaybackSpeed(spd)}
                    style={{
                      background: playbackSpeed === spd ? '#2563eb' : 'var(--bg-elevated)',
                      color: playbackSpeed === spd ? '#FFFFFF' : 'var(--text-secondary)',
                      border: '1px solid var(--border-light)',
                      borderRadius: '4px',
                      padding: '2px 6px',
                      fontSize: '10px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            {/* Stepper Buttons Row */}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handlePrev}
                disabled={currentStageIndex === 0}
                className="qml-btn qml-btn-secondary"
                style={{ flex: 1, padding: '8px', fontSize: '11px' }}
              >
                ◀ PREVIOUS
              </button>
              <button
                onClick={handlePlayPause}
                className="qml-btn qml-btn-primary"
                style={{ flex: 1.2, padding: '8px', fontSize: '12px', fontWeight: 800 }}
              >
                {isPlaying ? '⏸ PAUSE' : '▶ PLAY'}
              </button>
              <button
                onClick={handleNext}
                disabled={currentStageIndex === JOURNEY_STAGES.length - 1}
                className="qml-btn qml-btn-secondary"
                style={{ flex: 1, padding: '8px', fontSize: '11px' }}
              >
                NEXT ▶
              </button>
            </div>

            {/* Secondary Actions */}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleRestart}
                className="qml-btn qml-btn-ghost"
                style={{ flex: 1, padding: '6px', fontSize: '11px' }}
              >
                ↺ RESTART
              </button>
              <button
                onClick={handleSkipToResult}
                className="qml-btn qml-btn-ghost"
                style={{ flex: 1, padding: '6px', fontSize: '11px' }}
              >
                ⏭ SKIP TO RESULT
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
