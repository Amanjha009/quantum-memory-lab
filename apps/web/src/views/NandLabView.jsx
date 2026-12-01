import React, { useState, useMemo } from 'react';
import {
  cellThresholdV,
  enduranceEstimate,
  fnChargeIncrementFc,
  fnCurrentDensity,
  oxideField,
  readSLCBlock,
  runFnErase,
  runIsppProgram,
} from '../core/flash.js';
import { pagesForDisplay, storageStats } from '../core/storage.js';

export default function NandLabView({
  storageModel,
  nandCells,
  setNandCells,
  selectedCell,
  setSelectedCell,
  blockCycles,
  setBlockCycles,
  readReferenceV,
  setReadReferenceV,
  programSettings,
  setProgramSettings,
  onProgramPayload,
  onEraseBlock,
  onReadBlock,
  payloadByte = 0x41,
  payloadBits = '01000001',
  lastProgram,
  lastRead,
  lastOperation,
}) {
  // Hierarchical Navigation Level: 'package' | 'blocks' | 'pages' | 'cells'
  const [navLevel, setNavLevel] = useState('cells');
  const [selectedBlockId, setSelectedBlockId] = useState(0);
  const [selectedPageIdx, setSelectedPageIdx] = useState(0);
  const [activeTab, setActiveTab] = useState('ispp'); // 'ispp' | 'read' | 'erase'

  // Pulse-by-pulse manual stepping state
  const [isppStepIndex, setIsppStepIndex] = useState(0);
  const [stepPulses, setStepPulses] = useState([]);
  const [isStepActive, setIsStepActive] = useState(false);

  const stats = useMemo(() => storageStats(storageModel), [storageModel]);
  const displayBlocks = useMemo(() => pagesForDisplay(storageModel), [storageModel]);
  const currentBlock = displayBlocks[selectedBlockId] || displayBlocks[0];
  const currentPage = currentBlock.pages[selectedPageIdx] || currentBlock.pages[0];

  const activeCellData = nandCells[selectedCell] || { chargeFc: 0, pulseCount: 0 };
  const activeVt = cellThresholdV(activeCellData.chargeFc);
  const isProgrammed = activeVt >= readReferenceV;

  // Single ISPP pulse stepping logic
  const handleStepPulse = () => {
    const startV = programSettings.vpgmStartV || 14.0;
    const stepV = programSettings.vpgmStepV || 0.5;
    const maxV = programSettings.vpgmMaxV || 24.0;
    const pulseWidthUs = programSettings.pulseWidthUs || 5.0;
    const areaUm2 = programSettings.areaUm2 || 0.02;
    const verifyVt = programSettings.verifyVtV || 1.50;

    const nextIndex = isStepActive ? isppStepIndex + 1 : 1;
    const voltageV = Math.min(maxV, startV + (nextIndex - 1) * stepV);

    const { oxideDropV, fieldVm } = oxideField(voltageV, 9.0);
    const { currentDensity, chargeFc: deltaChargeFc } = fnChargeIncrementFc({
      fieldVm,
      barrierEv: 3.1,
      pulseWidthUs,
      areaUm2,
    });

    const prevCharge = isStepActive && stepPulses.length > 0 ? stepPulses.at(-1).chargeFc : activeCellData.chargeFc;
    const newCharge = prevCharge + deltaChargeFc;
    const vtV = cellThresholdV(newCharge);
    const verified = vtV >= verifyVt;

    const newPulse = {
      index: nextIndex,
      voltageV,
      oxideDropV,
      fieldVm,
      currentDensity,
      deltaChargeFc,
      chargeFc: newCharge,
      vtV,
      verified,
    };

    const nextPulses = isStepActive ? [...stepPulses, newPulse] : [newPulse];
    setStepPulses(nextPulses);
    setIsppStepIndex(nextIndex);
    setIsStepActive(true);

    // Update target cell in array
    const updatedCells = nandCells.slice();
    updatedCells[selectedCell] = {
      ...activeCellData,
      chargeFc: newCharge,
      pulseCount: nextIndex,
    };
    setNandCells(updatedCells);
  };

  const handleResetPulseStepper = () => {
    setIsStepActive(false);
    setIsppStepIndex(0);
    setStepPulses([]);
  };

  const pulsesToDisplay = isStepActive && stepPulses.length > 0
    ? stepPulses
    : lastProgram?.pulses || [];

  // Always compute full ISPP model trajectory from live settings so graphs never sit blank
  // and react immediately as the user adjusts Vstart, dVpgm, Pulse Width, or Vverify.
  const simulatedPreview = useMemo(() => {
    return runIsppProgram({
      initialChargeFc: 0,
      vpgmStartV: programSettings.vpgmStartV || 14.0,
      vpgmMaxV: programSettings.vpgmMaxV || 24.0,
      vpgmStepV: programSettings.vpgmStepV || 0.5,
      oxideNm: 9.0,
      barrierEv: 3.1,
      pulseWidthUs: programSettings.pulseWidthUs || 5.0,
      areaUm2: programSettings.areaUm2 || 0.02,
      verifyVtV: programSettings.verifyVtV || 1.5,
    });
  }, [programSettings]);

  const activePulses = pulsesToDisplay.length > 0 ? pulsesToDisplay : simulatedPreview.pulses;
  const isShowingPreview = pulsesToDisplay.length === 0;
  const wearMetrics = useMemo(() => enduranceEstimate(blockCycles), [blockCycles]);

  return (
    <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '16px 24px 60px' }}>
      
      {/* Header & Hierarchy Breadcrumb Navigation */}
      <div style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '8px' }}>
          <div>
            <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-secondary)' }}>
              MULTISCALE SOLID-STATE MEMORY ARRAY
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 800, margin: '2px 0 0', color: 'var(--text-main)' }}>
              Interactive NAND Memory Exploration
            </h1>
          </div>

          {/* Breadcrumb Hierarchy Level Pills */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: '#FFFFFF',
              border: '1px solid var(--border-light)',
              borderRadius: '24px',
              padding: '4px 8px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
            }}
          >
            <button
              onClick={() => setNavLevel('package')}
              style={{
                background: navLevel === 'package' ? '#2563eb' : 'transparent',
                color: navLevel === 'package' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: '16px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              1. Chip Package
            </button>
            <span style={{ color: 'var(--text-secondary)', fontSize: '10px' }}>➔</span>
            <button
              onClick={() => setNavLevel('blocks')}
              style={{
                background: navLevel === 'blocks' ? '#2563eb' : 'transparent',
                color: navLevel === 'blocks' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: '16px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              2. Blocks (B{selectedBlockId})
            </button>
            <span style={{ color: 'var(--text-secondary)', fontSize: '10px' }}>➔</span>
            <button
              onClick={() => setNavLevel('pages')}
              style={{
                background: navLevel === 'pages' ? '#2563eb' : 'transparent',
                color: navLevel === 'pages' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: '16px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              3. Pages (P{String(selectedPageIdx).padStart(2, '0')})
            </button>
            <span style={{ color: 'var(--text-secondary)', fontSize: '10px' }}>➔</span>
            <button
              onClick={() => setNavLevel('cells')}
              style={{
                background: navLevel === 'cells' ? '#2563eb' : 'transparent',
                color: navLevel === 'cells' ? '#FFFFFF' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: '16px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              4. Transistor Cells (C{selectedCell})
            </button>
          </div>
        </div>

        {/* Physical Address Coordinate Banner */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-light)',
            borderRadius: '8px',
            padding: '8px 14px',
            fontSize: '12px',
            fontFamily: 'var(--font-mono)',
          }}
        >
          <span style={{ color: 'var(--text-secondary)' }}>Physical Coordinates:</span>
          <strong style={{ color: '#2563eb' }}>
            Die 0 ➔ Block {selectedBlockId} ➔ Page P{String(selectedPageIdx).padStart(2, '0')} ➔ Cell C{selectedCell}
          </strong>
          <span style={{ marginLeft: 'auto', color: 'var(--text-secondary)' }}>
            Total Array: 4 Blocks · 32 Pages · 256 Transistor Cells
          </span>
        </div>
      </div>

      {/* LEVEL 1: CHIP PACKAGE OVERVIEW */}
      {navLevel === 'package' && (
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '14px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
            <div>
              <span className="qml-badge qml-badge-cyan" style={{ fontSize: '11px' }}>
                MACROSCOPIC SILICON DIE PACKAGE
              </span>
              <h2 style={{ fontSize: '20px', fontWeight: 800, margin: '6px 0 2px 0', color: 'var(--text-main)' }}>
                NAND Flash Monolithic Die (6.5 × 8.2 mm)
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>
                High-density solid-state memory package with integrated Dickson charge pump and row/column decoders.
              </p>
            </div>
            <button onClick={() => setNavLevel('blocks')} className="qml-btn qml-btn-primary" style={{ fontSize: '12px' }}>
              Inspect Memory Blocks ➔
            </button>
          </div>

          {/* Package Architecture Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
            <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-light)', borderRadius: '8px', padding: '14px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>BLOCK ENDURANCE</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                3,000 P/E Cycles
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Current wear: {blockCycles} cycles
              </div>
            </div>
            <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-light)', borderRadius: '8px', padding: '14px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>ARRAY CAPACITY</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                4 Blocks · 32 Pages
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {stats.validPages} Valid · {stats.freePages} Free · {stats.invalidPages} Invalid
              </div>
            </div>
            <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-light)', borderRadius: '8px', padding: '14px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>ON-CHIP CHARGE PUMP</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#f59e0b', marginTop: '4px' }}>
                18.0 V ISPP
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Multiplied from 3.3 V Vcc
              </div>
            </div>
            <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-light)', borderRadius: '8px', padding: '14px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>STORAGE CELL TYPE</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#2563eb', marginTop: '4px' }}>
                Single-Level Cell (SLC)
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                1 Bit / Transistor (Highest Reliability)
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL 2: MEMORY BLOCKS OVERVIEW */}
      {(navLevel === 'blocks' || navLevel === 'package') && (
        <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div>
              <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-secondary)' }}>
                LEVEL 2: PHYSICAL ERASE BLOCKS
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-main)' }}>
                Select a Block to open its constituent Wordline Pages
              </div>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Click any block to drill down
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            {displayBlocks.map((b) => {
              const isSelected = selectedBlockId === b.id;
              const validCount = b.pages.filter((p) => p.state === 'valid').length;
              const invalidCount = b.pages.filter((p) => p.state === 'invalid').length;
              const freeCount = b.pages.filter((p) => p.state === 'free').length;

              return (
                <div
                  key={b.id}
                  onClick={() => {
                    setSelectedBlockId(b.id);
                    setNavLevel('pages');
                  }}
                  style={{
                    background: isSelected ? 'rgba(37, 99, 235, 0.08)' : 'var(--bg-elevated)',
                    border: isSelected ? '2px solid #2563eb' : '1px solid var(--border-light)',
                    borderRadius: '10px',
                    padding: '16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <strong style={{ fontSize: '15px', color: 'var(--text-main)' }}>Block {b.id}</strong>
                    <span className="qml-badge qml-badge-cyan" style={{ fontSize: '10px' }}>
                      {b.eraseCount} Erases
                    </span>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                    {validCount} Valid · {invalidCount} Invalid · {freeCount} Free
                  </div>

                  {/* Page state mini-heatmap */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '4px' }}>
                    {b.pages.map((p) => {
                      const color = p.state === 'valid' ? '#2563eb' : p.state === 'invalid' ? '#f59e0b' : '#cbd5e1';
                      return (
                        <div
                          key={p.address}
                          title={`Page P${p.index}: ${p.state}`}
                          style={{
                            height: '16px',
                            background: color,
                            borderRadius: '3px',
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LEVEL 3: MEMORY PAGES OVERVIEW */}
      {(navLevel === 'pages' || navLevel === 'blocks') && (
        <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-secondary)' }}>
                LEVEL 3: MEMORY PAGES (BLOCK {selectedBlockId})
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-main)' }}>
                Pages sharing Wordlines inside Block {selectedBlockId}
              </div>
            </div>
            <button onClick={() => setNavLevel('cells')} className="qml-btn qml-btn-primary" style={{ fontSize: '11px' }}>
              Inspect Page {selectedPageIdx} Cells ➔
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px' }}>
            {currentBlock.pages.map((p) => {
              const isSelected = selectedPageIdx === p.index;
              const stateBadge = p.state === 'valid' ? '#2563eb' : p.state === 'invalid' ? '#d97706' : '#64748b';

              return (
                <button
                  key={p.address}
                  onClick={() => {
                    setSelectedPageIdx(p.index);
                    setNavLevel('cells');
                  }}
                  style={{
                    background: isSelected ? '#2563eb' : 'var(--bg-elevated)',
                    border: isSelected ? '1px solid #2563eb' : '1px solid var(--border-light)',
                    color: isSelected ? '#FFFFFF' : 'var(--text-main)',
                    borderRadius: '8px',
                    padding: '12px 10px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 800 }}>
                    P{String(p.index).padStart(2, '0')}
                  </div>
                  <div
                    style={{
                      fontSize: '10px',
                      textTransform: 'uppercase',
                      color: isSelected ? '#e0f2fe' : stateBadge,
                      fontWeight: 700,
                      marginTop: '4px',
                    }}
                  >
                    {p.state}
                  </div>
                  <div style={{ fontSize: '9px', color: isSelected ? '#cbd5e1' : 'var(--text-secondary)', marginTop: '2px' }}>
                    Word Line {p.index}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* LEVEL 4: TRANSISTOR CELLS & LIVE WORKSTATION CONTROLS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(320px, 380px) minmax(0, 1fr)',
          gap: '20px',
          alignItems: 'start',
        }}
      >
        {/* Left Column: Operation Controls (ISPP, Sense Read, Whole-Block Erase) */}
        <aside className="glass-panel" style={{ padding: '20px', borderRadius: '12px' }}>
          {/* Operation Tab Switcher */}
          <div style={{ display: 'flex', gap: '4px', marginBottom: '16px', background: 'var(--bg-elevated)', padding: '3px', borderRadius: '8px' }}>
            {[
              ['ispp', 'ISPP PROGRAM'],
              ['read', 'SENSE READ'],
              ['erase', 'BLOCK ERASE'],
            ].map(([tab, label]) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  flex: 1,
                  background: activeTab === tab ? '#2563eb' : 'transparent',
                  color: activeTab === tab ? '#FFFFFF' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '8px 4px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Tab 1: ISPP Programming */}
          {activeTab === 'ispp' && (
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '10px' }}>
                ISPP PULSE PARAMETERS
              </div>

              <div className="qml-slider-row">
                <div className="qml-slider-header">
                  <span className="qml-slider-label">Start Pulse Voltage (Vstart)</span>
                  <span className="qml-slider-val">{programSettings.vpgmStartV.toFixed(1)} V</span>
                </div>
                <div className="qml-slider-controls">
                  <input
                    type="range"
                    min="12.0"
                    max="18.0"
                    step="0.5"
                    value={programSettings.vpgmStartV}
                    onChange={(e) => setProgramSettings((s) => ({ ...s, vpgmStartV: parseFloat(e.target.value) }))}
                  />
                </div>
              </div>

              <div className="qml-slider-row">
                <div className="qml-slider-header">
                  <span className="qml-slider-label">Voltage Step (ΔVpgm)</span>
                  <span className="qml-slider-val">+{programSettings.vpgmStepV.toFixed(2)} V</span>
                </div>
                <div className="qml-slider-controls">
                  <input
                    type="range"
                    min="0.2"
                    max="1.0"
                    step="0.05"
                    value={programSettings.vpgmStepV}
                    onChange={(e) => setProgramSettings((s) => ({ ...s, vpgmStepV: parseFloat(e.target.value) }))}
                  />
                </div>
              </div>

              <div className="qml-slider-row">
                <div className="qml-slider-header">
                  <span className="qml-slider-label">Verify Target Voltage (Vverify)</span>
                  <span className="qml-slider-val">{programSettings.verifyVtV.toFixed(2)} V</span>
                </div>
                <div className="qml-slider-controls">
                  <input
                    type="range"
                    min="1.2"
                    max="2.2"
                    step="0.05"
                    value={programSettings.verifyVtV}
                    onChange={(e) => setProgramSettings((s) => ({ ...s, verifyVtV: parseFloat(e.target.value) }))}
                  />
                </div>
              </div>

              <div className="qml-slider-row">
                <div className="qml-slider-header">
                  <span className="qml-slider-label">Pulse Duration (tpulse)</span>
                  <span className="qml-slider-val">{(programSettings.pulseWidthUs || 5.0).toFixed(1)} µs</span>
                </div>
                <div className="qml-slider-controls">
                  <input
                    type="range"
                    min="1.0"
                    max="20.0"
                    step="0.5"
                    value={programSettings.pulseWidthUs || 5.0}
                    onChange={(e) => setProgramSettings((s) => ({ ...s, pulseWidthUs: parseFloat(e.target.value) }))}
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '16px' }}>
                <button
                  onClick={() => {
                    handleResetPulseStepper();
                    onProgramPayload();
                  }}
                  className="qml-btn qml-btn-primary"
                  style={{ width: '100%', padding: '10px', fontSize: '12px' }}
                >
                  ⚡ RUN AUTOMATIC ISPP BYTE PROGRAM
                </button>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <button
                    onClick={handleStepPulse}
                    className="qml-btn qml-btn-secondary"
                    style={{ fontSize: '11px', padding: '8px' }}
                  >
                    ⏭ STEP 1 PULSE
                  </button>
                  <button
                    onClick={handleResetPulseStepper}
                    className="qml-btn qml-btn-ghost"
                    style={{ fontSize: '11px', padding: '8px' }}
                  >
                    ↺ RESET PULSES
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Sense Read */}
          {activeTab === 'read' && (
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '10px' }}>
                SENSE REFERENCE & THRESHOLD COMPARATOR
              </div>

              <div className="qml-slider-row">
                <div className="qml-slider-header">
                  <span className="qml-slider-label">Read Reference Voltage (Vref)</span>
                  <span className="qml-slider-val">{readReferenceV.toFixed(2)} V</span>
                </div>
                <div className="qml-slider-controls">
                  <input
                    type="range"
                    min="0.6"
                    max="2.0"
                    step="0.025"
                    value={readReferenceV}
                    onChange={(e) => setReadReferenceV(parseFloat(e.target.value))}
                  />
                </div>
                <div className="qml-slider-bounds">
                  <span>0.60 V (Erased)</span>
                  <span>Decision Threshold</span>
                  <span>2.00 V (Programmed)</span>
                </div>
              </div>

              <button
                onClick={() => onReadBlock()}
                className="qml-btn qml-btn-primary"
                style={{ width: '100%', padding: '10px', marginTop: '16px', fontSize: '12px' }}
              >
                🔍 SENSE ALL 8 BITS AT Vref
              </button>

              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-light)',
                  borderRadius: '8px',
                  padding: '12px',
                  marginTop: '16px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                }}
              >
                <div style={{ color: '#2563eb', fontWeight: 700, marginBottom: '4px' }}>
                  SLC COMPARATOR DECISION RULE:
                </div>
                <div>• Vt ≥ Vref ({readReferenceV.toFixed(2)} V) ➔ <strong>Bit = 0</strong> (No current)</div>
                <div>• Vt &lt; Vref ({readReferenceV.toFixed(2)} V) ➔ <strong>Bit = 1</strong> (Channel conducts)</div>
              </div>
            </div>
          )}

          {/* Tab 3: Whole-Block Erase */}
          {activeTab === 'erase' && (
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#dc2626', marginBottom: '10px' }}>
                WHOLE-BLOCK REVERSE-FIELD ERASE
              </div>

              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 16px 0' }}>
                In solid-state physics, single cells cannot be erased in isolation. Erase is applied to all pages across the entire block simultaneously via reverse-field tunneling pulses.
              </p>

              <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-light)', borderRadius: '8px', padding: '12px', marginBottom: '16px', fontSize: '11px', fontFamily: 'var(--font-mono)' }}>
                <div>TARGET: <strong>BLOCK {selectedBlockId}</strong></div>
                <div>AFFECTED: <strong>8 Pages (All cells reset)</strong></div>
                <div>CYCLE COUNT: <strong>{blockCycles} P/E</strong></div>
              </div>

              <button
                onClick={() => onEraseBlock()}
                className="qml-btn qml-btn-danger"
                style={{ width: '100%', padding: '10px', fontSize: '12px' }}
              >
                ⚠ REVERSE-FIELD ERASE BLOCK {selectedBlockId}
              </button>
            </div>
          )}

          {/* Last Operation Result */}
          {lastOperation && (
            <div
              style={{
                marginTop: '16px',
                padding: '10px 12px',
                borderRadius: '6px',
                background: lastOperation.ok ? 'rgba(37, 99, 235, 0.08)' : 'rgba(245, 158, 11, 0.08)',
                border: `1px solid ${lastOperation.ok ? '#2563eb' : '#f59e0b'}`,
                fontSize: '11px',
                color: 'var(--text-main)',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '2px' }}>{lastOperation.title}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{lastOperation.detail}</div>
            </div>
          )}
        </aside>

        {/* Right Column: 8 Transistors Array & Threshold Voltage Distribution */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Section: The 8 SLC Transistors Array */}
          <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-secondary)', fontWeight: 700 }}>
                  ACTIVE WORD LINE ARRAY (8 SLC MEMORY TRANSISTORS)
                </span>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-main)' }}>
                  Target Byte: 0x{payloadByte.toString(16).padStart(2, '0').toUpperCase()} ('{String.fromCharCode(payloadByte)}')
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-secondary)' }}>
                  TARGET BITS:
                </span>
                <code style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', color: '#2563eb', fontWeight: 700, letterSpacing: '2px' }}>
                  {payloadBits}
                </code>
              </div>
            </div>

            {/* 8-Cell Transistor Row */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(8, 1fr)',
                gap: '8px',
                marginBottom: '16px',
              }}
            >
              {nandCells.map((cell, idx) => {
                const cellRead = lastRead?.cells?.[idx];
                const vt = cellRead?.measuredVtV ?? cellThresholdV(cell.chargeFc);
                const bit = cellRead?.bit ?? (vt >= readReferenceV ? 0 : 1);
                const isSelected = selectedCell === idx;
                const programmed = bit === 0;

                return (
                  <button
                    key={idx}
                    onClick={() => setSelectedCell(idx)}
                    style={{
                      padding: '12px 6px',
                      textAlign: 'center',
                      background: isSelected ? '#2563eb' : programmed ? 'rgba(37, 99, 235, 0.08)' : 'var(--bg-elevated)',
                      border: isSelected ? '2px solid #2563eb' : programmed ? '1px solid #93c5fd' : '1px solid var(--border-light)',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      color: isSelected ? '#FFFFFF' : 'var(--text-main)',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: isSelected ? '#e0f2fe' : 'var(--text-secondary)' }}>
                      C{idx}
                    </span>
                    <b style={{ fontFamily: 'var(--font-mono)', fontSize: '20px', fontWeight: 800 }}>
                      {bit}
                    </b>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: isSelected ? '#e0f2fe' : programmed ? '#2563eb' : 'var(--text-secondary)' }}>
                      {vt.toFixed(2)} V
                    </span>

                    {/* Stored Charge Bar Indicator */}
                    <div style={{ width: '100%', height: '3px', background: isSelected ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.06)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.min(100, Math.max(8, (vt / 2.5) * 100))}%`,
                          height: '100%',
                          background: programmed ? (isSelected ? '#FFFFFF' : '#f59e0b') : '#94a3b8',
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Cell Detailed Physics Inspector */}
            <div
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-light)',
                borderRadius: '8px',
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-secondary)', fontWeight: 700 }}>
                  INSPECTED CELL: C{selectedCell} (COORDINATE: B{selectedBlockId}·P{String(selectedPageIdx).padStart(2, '0')}·Bit{selectedCell})
                </span>
                <div style={{ fontSize: '14px', fontWeight: 800, color: isProgrammed ? '#2563eb' : 'var(--text-main)' }}>
                  State: {isProgrammed ? 'PROGRAMMED (LOGICAL 0 · CHANNEL BLOCKED)' : 'ERASED (LOGICAL 1 · CHANNEL CONDUCTS)'}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '16px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>STORED CHARGE: </span>
                  <strong style={{ color: '#f59e0b' }}>{activeCellData.chargeFc.toFixed(4)} fC</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>THRESHOLD Vt: </span>
                  <strong style={{ color: '#2563eb' }}>{activeVt.toFixed(3)} V</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>MARGIN vs Vref: </span>
                  <strong style={{ color: activeVt >= readReferenceV ? '#059669' : '#d97706' }}>
                    {(activeVt - readReferenceV).toFixed(3)} V
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Threshold Voltage Distribution Curve */}
          <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', background: '#FFFFFF', color: '#000000' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#475569', fontWeight: 700 }}>
                  STATISTICAL PHYSICS DISTRIBUTION · σVt = {(wearMetrics.thresholdSigmaV * 1000).toFixed(0)} mV ({blockCycles} P/E CYCLES)
                </span>
                <div style={{ fontSize: '15px', fontWeight: 800, color: '#000000' }}>
                  Threshold Voltage Distribution & Read Margin (Vref = {readReferenceV.toFixed(2)} V)
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <span className="qml-badge qml-badge-cyan" style={{ fontSize: '10px' }}>
                  Window: {wearMetrics.thresholdWindowV.toFixed(2)} V
                </span>
                <span className="qml-badge qml-badge-violet" style={{ fontSize: '10px' }}>
                  Vverify: {(programSettings.verifyVtV || 1.5).toFixed(2)} V
                </span>
              </div>
            </div>

            <ThresholdDistributionChart
              cells={nandCells}
              readCells={lastRead?.cells}
              readRefV={readReferenceV}
              verifyVtV={programSettings.verifyVtV || 1.5}
              wear={wearMetrics}
              selectedCellIdx={selectedCell}
              onSelectCell={setSelectedCell}
            />
          </div>

          {/* Section: Dual-Axis ISPP Pulse Staircase, FN Operating Point & Pulse Telemetry */}
          <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', background: '#FFFFFF', color: '#000000' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#475569', fontWeight: 700 }}>
                  ISPP VOLTAGE STAIRCASE & FOWLER–NORDHEIM PULSE TELEMETRY
                </span>
                <div style={{ fontSize: '15px', fontWeight: 800, color: '#000000' }}>
                  Pulse-by-Pulse Threshold Evolution {isShowingPreview ? '(Live Model Trajectory)' : '(Measured Array Program)'}
                </div>
              </div>

              <span className={`qml-badge ${activePulses.at(-1)?.verified ? 'qml-badge-emerald' : 'qml-badge-cyan'}`} style={{ fontSize: '10px' }}>
                {activePulses.length} Pulses · Peak {activePulses.at(-1)?.voltageV.toFixed(1)} V · Final Vt {activePulses.at(-1)?.vtV.toFixed(3)} V
              </span>
            </div>

            <PulseVerifyChart
              pulses={activePulses}
              verifyVt={programSettings.verifyVtV || 1.5}
              isPreview={isShowingPreview}
            />

            <FnOperatingCurveChart pulses={activePulses} />

            {/* Quantitative Step-by-Step Pulse Table */}
            <div style={{ marginTop: '14px', maxHeight: '190px', overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#000000' }}>
                <thead style={{ position: 'sticky', top: 0, background: '#f8fafc', borderBottom: '1.5px solid #cbd5e1', textAlign: 'right' }}>
                  <tr>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Pulse</th>
                    <th style={{ padding: '6px 8px' }}>Vpgm (V)</th>
                    <th style={{ padding: '6px 8px' }}>Vox (V)</th>
                    <th style={{ padding: '6px 8px' }}>E_ox (GV/m)</th>
                    <th style={{ padding: '6px 8px' }}>J_FN (A/m²)</th>
                    <th style={{ padding: '6px 8px' }}>ΔQ (fC)</th>
                    <th style={{ padding: '6px 8px' }}>Q_FG (fC)</th>
                    <th style={{ padding: '6px 8px' }}>Vt (V)</th>
                    <th style={{ padding: '6px 8px', textAlign: 'center' }}>Verify</th>
                  </tr>
                </thead>
                <tbody>
                  {activePulses.map((p) => (
                    <tr
                      key={p.index}
                      style={{
                        borderBottom: '1px solid #e2e8f0',
                        background: p.verified ? '#ecfdf5' : '#ffffff',
                        fontWeight: p.verified ? 700 : 500,
                      }}
                    >
                      <td style={{ padding: '5px 8px', textAlign: 'left' }}>#{p.index}</td>
                      <td style={{ padding: '5px 8px' }}>{p.voltageV.toFixed(2)}</td>
                      <td style={{ padding: '5px 8px' }}>{p.oxideDropV.toFixed(2)}</td>
                      <td style={{ padding: '5px 8px' }}>{(p.fieldVm / 1e9).toFixed(3)}</td>
                      <td style={{ padding: '5px 8px' }}>{p.currentDensity > 0 ? p.currentDensity.toExponential(2) : '0.00'}</td>
                      <td style={{ padding: '5px 8px' }}>{p.deltaChargeFc.toExponential(2)}</td>
                      <td style={{ padding: '5px 8px' }}>{p.chargeFc.toFixed(4)}</td>
                      <td style={{ padding: '5px 8px', color: '#1d4ed8' }}>{p.vtV.toFixed(3)}</td>
                      <td style={{ padding: '5px 8px', textAlign: 'center', color: p.verified ? '#15803d' : '#64748b' }}>
                        {p.verified ? 'PASS ✓' : 'STEP'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

// Sub-component: Real Physics Threshold Voltage Distribution Chart (driven by wear sigma & actual cells)
function ThresholdDistributionChart({
  cells = [],
  readCells = null,
  readRefV = 1.2,
  verifyVtV = 1.5,
  wear = { thresholdSigmaV: 0.025, wearFraction: 0 },
  selectedCellIdx = 0,
  onSelectCell,
}) {
  const W = 720;
  const H = 205;
  const pad = { top: 24, right: 28, bottom: 42, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const minV = 0.0;
  const maxV = 3.0;
  const scaleX = (v) => pad.left + (Math.max(minV, Math.min(maxV, v)) / (maxV - minV)) * plotW;
  const scaleY = (pdf) => pad.top + plotH - pdf * plotH;
  const gaussian = (x, mu, sigma) => Math.exp(-0.5 * Math.pow((x - mu) / Math.max(0.03, sigma), 2));

  // Derive real cell Vt values (prefer lastRead noisy/measured values when read)
  const cellVts = cells.map((cell, idx) => readCells?.[idx]?.measuredVtV ?? cellThresholdV(cell.chargeFc));
  const erasedVts = cellVts.filter((vt) => vt < readRefV);
  const progVts = cellVts.filter((vt) => vt >= readRefV);

  const sigmaEff = Math.max(0.065, (wear.thresholdSigmaV || 0.025) * 1.45);
  const muErased = erasedVts.length > 0
    ? erasedVts.reduce((a, b) => a + b, 0) / erasedVts.length
    : 0.45 + 0.7 * (wear.wearFraction || 0);
  const muProg = progVts.length > 0
    ? progVts.reduce((a, b) => a + b, 0) / progVts.length
    : Math.max(verifyVtV + 0.16 - 0.7 * (wear.wearFraction || 0), 1.35);

  const pts = 96;
  const buildCurve = (mu, sigma) =>
    Array.from({ length: pts }, (_, i) => {
      const v = minV + (i / (pts - 1)) * (maxV - minV);
      const y = scaleY(gaussian(v, mu, sigma) * 0.88);
      return `${i === 0 ? 'M' : 'L'} ${scaleX(v).toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');

  const erasedPath = buildCurve(muErased, sigmaEff);
  const progPath = buildCurve(muProg, sigmaEff * 1.12);
  const erasedArea = `${erasedPath} L ${scaleX(maxV).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${scaleX(minV).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;
  const progArea = `${progPath} L ${scaleX(maxV).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${scaleX(minV).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

  const marginLow = Math.min(readRefV, muErased + 1.8 * sigmaEff);
  const marginHigh = Math.max(readRefV, muProg - 1.8 * sigmaEff);
  const xTicks = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {/* Shaded Sense Margin Window */}
      {marginHigh > marginLow && (
        <rect
          x={scaleX(marginLow)}
          y={pad.top}
          width={scaleX(marginHigh) - scaleX(marginLow)}
          height={plotH}
          fill="rgba(16, 185, 129, 0.08)"
        />
      )}

      {/* Grid lines */}
      {xTicks.map((tick) => (
        <g key={tick}>
          <line
            x1={scaleX(tick)}
            x2={scaleX(tick)}
            y1={pad.top}
            y2={pad.top + plotH}
            stroke="#e2e8f0"
            strokeDasharray="2,3"
          />
          <text x={scaleX(tick)} y={H - 22} fill="#334155" fontSize="10" fontFamily="monospace" textAnchor="middle">
            {tick.toFixed(1)}V
          </text>
        </g>
      ))}
      <line x1={pad.left} x2={W - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="#64748b" strokeWidth="1.2" />
      <line x1={pad.left} x2={pad.left} y1={pad.top} y2={pad.top + plotH} stroke="#64748b" strokeWidth="1.2" />

      {/* Distributions */}
      <path d={erasedArea} fill="rgba(100, 116, 139, 0.14)" />
      <path d={erasedPath} fill="none" stroke="#475569" strokeWidth="2.2" />
      <text x={scaleX(muErased)} y={pad.top + 14} fill="#334155" fontSize="10" fontFamily="monospace" textAnchor="middle" fontWeight="700">
        Erased "1" (μ={muErased.toFixed(2)}V)
      </text>

      <path d={progArea} fill="rgba(37, 99, 235, 0.14)" />
      <path
        d={progPath}
        fill="none"
        stroke="#2563eb"
        strokeWidth="2.2"
        strokeDasharray={progVts.length > 0 ? 'none' : '5,4'}
      />
      <text x={scaleX(muProg)} y={pad.top + 14} fill="#1d4ed8" fontSize="10" fontFamily="monospace" textAnchor="middle" fontWeight="700">
        Prog "0" (μ={muProg.toFixed(2)}V){progVts.length === 0 ? ' target' : ''}
      </text>

      {/* Vverify Marker */}
      <line
        x1={scaleX(verifyVtV)}
        x2={scaleX(verifyVtV)}
        y1={pad.top + 20}
        y2={pad.top + plotH}
        stroke="#7c3aed"
        strokeWidth="1.4"
        strokeDasharray="3,3"
      />
      <text x={scaleX(verifyVtV)} y={pad.top + plotH - 6} fill="#6d28d9" fontSize="9" fontFamily="monospace" textAnchor="middle" fontWeight="700">
        Vverify={verifyVtV.toFixed(2)}V
      </text>

      {/* Vref Decision Boundary */}
      <line
        x1={scaleX(readRefV)}
        x2={scaleX(readRefV)}
        y1={pad.top}
        y2={pad.top + plotH}
        stroke="#d97706"
        strokeWidth="2.2"
        strokeDasharray="5,3"
      />
      <text x={scaleX(readRefV)} y={pad.top - 6} fill="#b45309" fontSize="10" fontFamily="monospace" textAnchor="middle" fontWeight="800">
        Vref = {readRefV.toFixed(2)} V
      </text>

      {/* Active 8 Cells plotted at exact Vt coordinates with non-overlapping cluster callouts */}
      {(() => {
        const grouped = new Map();
        cellVts.forEach((vt, idx) => {
          const key = vt.toFixed(2);
          if (!grouped.has(key)) grouped.set(key, []);
          grouped.get(key).push({ vt, idx });
        });
        const items = [];
        grouped.forEach((group) => {
          const repVt = group[0].vt;
          const cx = scaleX(repVt);
          const hasSelected = group.some((g) => g.idx === selectedCellIdx);
          const isProg = repVt >= readRefV;
          const label = group.length === 1
            ? `C${group[0].idx}`
            : group.length === 8
              ? 'C0–C7'
              : group.map((g) => `C${g.idx}`).join(',');
          const cy = pad.top + plotH - 5;
          items.push(
            <g
              key={repVt.toFixed(3)}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectCell && onSelectCell(group[0].idx)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={hasSelected ? 6.5 : 5}
                fill={hasSelected ? '#000000' : isProg ? '#2563eb' : '#64748b'}
                stroke="#ffffff"
                strokeWidth="1.6"
              />
              <text
                x={cx}
                y={cy - 10}
                fill={hasSelected ? '#000000' : '#334155'}
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="800"
                textAnchor="middle"
              >
                {label}
              </text>
            </g>
          );
        });
        return items;
      })()}

      <text x={pad.left - 8} y={pad.top + plotH / 2} fill="#475569" fontSize="9.5" fontFamily="monospace" textAnchor="middle" transform={`rotate(-90 ${pad.left - 24} ${pad.top + plotH / 2})`}>
        Density
      </text>
      <text x={W / 2} y={H - 5} fill="#000000" fontSize="10" fontFamily="monospace" fontWeight="700" textAnchor="middle">
        Cell Threshold Voltage Vt (V) · Click C0–C7 dots to inspect
      </text>
    </svg>
  );
}

// Sub-component: True Dual-Axis Stepped ISPP Staircase & Vt Evolution Chart
function PulseVerifyChart({ pulses = [], verifyVt = 1.5, isPreview = false }) {
  const W = 720;
  const H = 220;
  const pad = { top: 24, right: 54, bottom: 38, left: 52 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const n = pulses.length;
  const maxVt = Math.max(2.5, verifyVt + 0.6, ...pulses.map((p) => p.vtV));
  const minPgmV = 12.0;
  const maxPgmV = Math.max(25.0, ...pulses.map((p) => p.voltageV + 1.0));

  const scaleX = (i) => pad.left + ((i + 0.5) / Math.max(1, n)) * plotW;
  const scaleLeftX = (i) => pad.left + (i / Math.max(1, n)) * plotW;
  const scaleVtY = (vt) => pad.top + plotH - (vt / maxVt) * plotH;
  const scaleVpgmY = (vp) => pad.top + plotH - ((vp - minPgmV) / (maxPgmV - minPgmV)) * plotH;

  // True Square-Stepped ISPP Staircase Path
  let stairPath = '';
  pulses.forEach((p, idx) => {
    const xStart = scaleLeftX(idx);
    const xEnd = scaleLeftX(idx + 1);
    const yV = scaleVpgmY(p.voltageV);
    const yBase = pad.top + plotH;
    if (idx === 0) {
      stairPath += `M ${xStart.toFixed(1)} ${yBase.toFixed(1)} L ${xStart.toFixed(1)} ${yV.toFixed(1)} L ${xEnd.toFixed(1)} ${yV.toFixed(1)}`;
    } else {
      stairPath += ` L ${xStart.toFixed(1)} ${yV.toFixed(1)} L ${xEnd.toFixed(1)} ${yV.toFixed(1)}`;
    }
  });
  if (n > 0) stairPath += ` L ${scaleLeftX(n).toFixed(1)} ${(pad.top + plotH).toFixed(1)}`;

  const vtPath = pulses
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${scaleX(idx).toFixed(1)} ${scaleVtY(p.vtV).toFixed(1)}`)
    .join(' ');

  const vtTicks = [0, 0.5, 1.0, 1.5, 2.0, 2.5];
  const pgmTicks = [14, 18, 22, 24];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {/* Horizontal Vt Grid Lines & Left Y-Axis */}
      {vtTicks.filter((t) => t <= maxVt).map((t) => (
        <g key={t}>
          <line x1={pad.left} x2={W - pad.right} y1={scaleVtY(t)} y2={scaleVtY(t)} stroke="#e2e8f0" strokeDasharray="2,3" />
          <text x={pad.left - 8} y={scaleVtY(t) + 3} fill="#1d4ed8" fontSize="9.5" fontFamily="monospace" fontWeight="700" textAnchor="end">
            {t.toFixed(1)}V
          </text>
        </g>
      ))}

      {/* Right Y-Axis Vpgm Ticks */}
      {pgmTicks.filter((v) => v <= maxPgmV).map((v) => (
        <text key={v} x={W - pad.right + 8} y={scaleVpgmY(v) + 3} fill="#b45309" fontSize="9.5" fontFamily="monospace" fontWeight="700">
          {v}V
        </text>
      ))}

      {/* Axes Borders */}
      <line x1={pad.left} x2={W - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="#64748b" strokeWidth="1.2" />
      <line x1={pad.left} x2={pad.left} y1={pad.top} y2={pad.top + plotH} stroke="#1d4ed8" strokeWidth="1.5" />
      <line x1={W - pad.right} x2={W - pad.right} y1={pad.top} y2={pad.top + plotH} stroke="#d97706" strokeWidth="1.5" />

      {/* Verify Target Threshold Line */}
      <line
        x1={pad.left}
        x2={W - pad.right}
        y1={scaleVtY(verifyVt)}
        y2={scaleVtY(verifyVt)}
        stroke="#059669"
        strokeWidth="1.6"
        strokeDasharray="5,3"
      />
      <text x={pad.left + 8} y={scaleVtY(verifyVt) - 5} fill="#047857" fontSize="9.5" fontFamily="monospace" fontWeight="800">
        Verify Target Vverify = {verifyVt.toFixed(2)} V
      </text>

      {/* Stepped ISPP Program Voltage Staircase Waveform */}
      {stairPath && (
        <path
          d={stairPath}
          fill="rgba(245, 158, 11, 0.10)"
          stroke="#d97706"
          strokeWidth="2"
        />
      )}

      {/* Threshold Voltage Trajectory */}
      {n === 1 ? (
        <line
          x1={pad.left}
          y1={scaleVtY(0.45)}
          x2={scaleX(0)}
          y2={scaleVtY(pulses[0].vtV)}
          stroke="#2563eb"
          strokeWidth="2.5"
        />
      ) : (
        <path
          d={vtPath}
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.6"
          strokeDasharray={isPreview ? '5,3' : 'none'}
        />
      )}

      {/* Pulse Data Points */}
      {pulses.map((p, idx) => (
        <g key={p.index}>
          <circle
            cx={scaleX(idx)}
            cy={scaleVtY(p.vtV)}
            r={p.verified ? 5.2 : 3.2}
            fill={p.verified ? '#16a34a' : '#2563eb'}
            stroke="#ffffff"
            strokeWidth="1.4"
          />
          {(n <= 10 || idx === 0 || idx === n - 1 || p.verified || idx % Math.ceil(n / 6) === 0) && (
            <text x={scaleX(idx)} y={H - 22} fill="#334155" fontSize="9" fontFamily="monospace" textAnchor="middle">
              #{p.index}
            </text>
          )}
        </g>
      ))}

      {/* Axis Legend Titles */}
      <text x={pad.left} y={13} fill="#1d4ed8" fontSize="9.5" fontFamily="monospace" fontWeight="800">
        Vt (Left Axis)
      </text>
      <text x={W - pad.right} y={13} fill="#b45309" fontSize="9.5" fontFamily="monospace" fontWeight="800" textAnchor="end">
        ISPP Vpgm Staircase (Right Axis)
      </text>
      <text x={W / 2} y={H - 6} fill="#000000" fontSize="10" fontFamily="monospace" fontWeight="700" textAnchor="middle">
        Sequential Program Pulses ({pulses[0]?.voltageV.toFixed(1)}V ➔ {pulses.at(-1)?.voltageV.toFixed(1)}V)
      </text>
    </svg>
  );
}

// Sub-component: Fowler–Nordheim Tunneling Operating Curve J_FN vs E_ox
function FnOperatingCurveChart({ pulses = [] }) {
  const W = 720;
  const H = 135;
  const pad = { top: 20, right: 28, bottom: 28, left: 52 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const minF = 0.8; // GV/m
  const maxF = 2.1; // GV/m
  const minLog = -6;
  const maxLog = 8;

  const samples = Array.from({ length: 64 }, (_, i) => {
    const fGvm = minF + (i / 63) * (maxF - minF);
    const j = fnCurrentDensity(fGvm * 1e9, 3.1);
    const logJ = Math.max(minLog, Math.min(maxLog, Math.log10(Math.max(j, 1e-12))));
    return { fGvm, logJ };
  });

  const scaleX = (f) => pad.left + ((Math.max(minF, Math.min(maxF, f)) - minF) / (maxF - minF)) * plotW;
  const scaleY = (lj) => pad.top + plotH - ((Math.max(minLog, Math.min(maxLog, lj)) - minLog) / (maxLog - minLog)) * plotH;

  const curvePath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${scaleX(s.fGvm).toFixed(1)} ${scaleY(s.logJ).toFixed(1)}`)
    .join(' ');

  return (
    <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
        <span style={{ fontSize: '11px', fontWeight: 800, color: '#000000', fontFamily: 'var(--font-mono)' }}>
          FOWLER–NORDHEIM OPERATING REGIME · J_FN vs E_ox (ΦB = 3.10 eV)
        </span>
        <span style={{ fontSize: '10px', color: '#475569', fontFamily: 'var(--font-mono)' }}>
          Dots = Actual Applied Pulse Fields
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <line x1={pad.left} x2={W - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="#64748b" strokeWidth="1" />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={pad.top + plotH} stroke="#64748b" strokeWidth="1" />
        <path d={curvePath} fill="none" stroke="#0284c7" strokeWidth="2.2" />

        {pulses.map((p) => {
          const fGvm = p.fieldVm / 1e9;
          const lj = Math.log10(Math.max(p.currentDensity, 1e-12));
          if (fGvm < minF || fGvm > maxF) return null;
          return (
            <circle
              key={p.index}
              cx={scaleX(fGvm)}
              cy={scaleY(Math.max(minLog, lj))}
              r={p.verified ? 4.8 : 2.6}
              fill={p.verified ? '#16a34a' : '#f59e0b'}
              stroke="#ffffff"
              strokeWidth="1"
            />
          );
        })}

        <text x={pad.left} y={H - 8} fill="#334155" fontSize="9.5" fontFamily="monospace">0.8 GV/m</text>
        <text x={scaleX(1.4)} y={H - 8} fill="#334155" fontSize="9.5" fontFamily="monospace" textAnchor="middle">1.4 GV/m</text>
        <text x={W - pad.right} y={H - 8} fill="#334155" fontSize="9.5" fontFamily="monospace" textAnchor="end">2.1 GV/m</text>
        <text x={pad.left - 8} y={pad.top + 10} fill="#334155" fontSize="9" fontFamily="monospace" textAnchor="end">10⁸</text>
        <text x={pad.left - 8} y={pad.top + plotH} fill="#334155" fontSize="9" fontFamily="monospace" textAnchor="end">10⁻⁶</text>
      </svg>
    </div>
  );
}
