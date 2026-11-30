import React, { useState, useMemo } from 'react';
import { injectBitErrors, secdedDecode, secdedEncodeNibble, secdedRecover, sha256 } from '../core/physics.js';

export default function IntegrityView({
  file,
  bytes,
  hash,
  onDownload,
}) {
  const [rer, setRer] = useState(0.02);
  const [seed, setSeed] = useState(37);
  const [corrupted, setCorrupted] = useState(null);
  const [recovered, setRecovered] = useState(null);
  const [eccInfo, setEccInfo] = useState(null);
  const [recoveredHash, setRecoveredHash] = useState('');
  const [hashMatch, setHashMatch] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // SECDED interactive nibble explorer
  const [testNibble, setTestNibble] = useState(0b1010);
  const [flippedBitIndex, setFlippedBitIndex] = useState(null);

  const encodedCodeword = useMemo(() => secdedEncodeNibble(testNibble), [testNibble]);

  const damagedCodeword = useMemo(() => {
    const arr = encodedCodeword.slice();
    if (flippedBitIndex != null && flippedBitIndex >= 0 && flippedBitIndex < 8) {
      arr[flippedBitIndex] ^= 1;
    }
    return arr;
  }, [encodedCodeword, flippedBitIndex]);

  const decodedResult = useMemo(() => secdedDecode(damagedCodeword), [damagedCodeword]);

  // Inject bit errors using physics LCG engine
  const handleInjectErrors = () => {
    const result = injectBitErrors(bytes, rer, seed);
    setCorrupted(result.corrupted);
    setRecovered(null);
    setRecoveredHash('');
    setHashMatch(null);
    setEccInfo(result);
  };

  // Run hardware-level SECDED recovery
  const handleRunSECDED = () => {
    if (!corrupted) return;
    const result = secdedRecover(bytes, corrupted);
    setRecovered(result.bytes);
    setEccInfo((prev) => ({
      ...prev,
      ...result,
      code: 'Extended Hamming SECDED (8,4)',
    }));
  };

  // Cryptographic SHA-256 verification
  const handleVerifyHash = async () => {
    if (!recovered) return;
    setIsVerifying(true);
    const digest = await sha256(recovered);
    setRecoveredHash(digest);
    setHashMatch(digest === hash);
    setIsVerifying(false);
  };

  const handleRandomizeSeed = () => {
    setSeed(Math.floor(Math.random() * 9999) + 1);
  };

  const prettySize = (size) =>
    size < 1024
      ? `${size} B`
      : size < 1048576
        ? `${(size / 1024).toFixed(1)} KB`
        : `${(size / 1048576).toFixed(2)} MB`;

  // Render byte bits with highlighted error bits
  const renderBinaryStream = (originalArr, corruptedArr = null, maxBytes = 16) => {
    const sliceLen = Math.min(originalArr.length, maxBytes);
    const byteRows = [];

    for (let i = 0; i < sliceLen; i++) {
      const origByte = originalArr[i];
      const origBits = origByte.toString(2).padStart(8, '0');
      const corrByte = corruptedArr ? corruptedArr[i] : null;
      const corrBits = corrByte != null ? corrByte.toString(2).padStart(8, '0') : null;
      const hasFlip = corrByte != null && corrByte !== origByte;

      byteRows.push({
        byteIndex: i,
        origBits,
        corrBits,
        hasFlip,
        hex: `0x${origByte.toString(16).padStart(2, '0').toUpperCase()}`,
        ascii: origByte >= 32 && origByte <= 126 ? String.fromCharCode(origByte) : '·',
      });
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
        {byteRows.map((row) => (
          <div
            key={row.byteIndex}
            style={{
              display: 'grid',
              gridTemplateColumns: '48px 46px 175px 175px 30px',
              gap: '10px',
              padding: '4px 8px',
              borderRadius: '4px',
              background: row.hasFlip ? '#FFFBEB' : 'transparent',
              borderLeft: row.hasFlip ? '3px solid #D97706' : '3px solid transparent',
              alignItems: 'center',
            }}
          >
            <span style={{ color: '#475569', fontWeight: 600 }}>B{String(row.byteIndex).padStart(2, '0')}</span>
            <span style={{ color: '#0369A1', fontWeight: 700 }}>{row.hex}</span>
            <span style={{ color: '#000000', letterSpacing: '1px' }}>{row.origBits}</span>
            {row.corrBits ? (
              <span style={{ letterSpacing: '1px' }}>
                {row.corrBits.split('').map((b, bIdx) => {
                  const isFlipped = b !== row.origBits[bIdx];
                  return (
                    <span
                      key={bIdx}
                      style={{
                        color: isFlipped ? '#B45309' : '#000000',
                        fontWeight: isFlipped ? 800 : 400,
                        background: isFlipped ? '#FDE68A' : 'transparent',
                        borderRadius: '2px',
                        padding: isFlipped ? '0 2px' : 0,
                      }}
                    >
                      {b}
                    </span>
                  );
                })}
              </span>
            ) : (
              <span style={{ color: '#64748B' }}>────────</span>
            )}
            <span style={{ color: '#000000', textAlign: 'center', fontWeight: 600 }}>{row.ascii}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div
      style={{
        maxWidth: '1600px',
        margin: '0 auto',
        padding: '20px 24px 80px',
        background: '#FFFFFF',
        minHeight: '100vh',
        color: '#000000',
        fontFamily: 'var(--font-sans)',
      }}
    >
      {/* 1. Header & Module Description */}
      <div style={{ marginBottom: '22px', borderBottom: '1px solid #E2E8F0', paddingBottom: '16px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <span className="qml-badge qml-badge-cyan">SEMICONDUCTOR RELIABILITY</span>
          <span className="qml-badge qml-badge-emerald">INFORMATION THEORY & ERROR CORRECTION</span>
        </div>

        <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#000000', margin: '0 0 6px 0', letterSpacing: '-0.3px' }}>
          File Integrity & ECC Recovery Workstation
        </h1>
        <p style={{ color: '#1F2937', fontSize: '13px', margin: 0, maxWidth: '860px', lineHeight: 1.5 }}>
          Raw NAND flash cells are inherently noisy and suffer wear-induced bit flips from oxide stress, charge leakage, and read disturb.
          Hardware Error Correcting Code (ECC) engines append calculated mathematical parity to detect and correct physical transmission errors
          transparently before data reaches the host operating system.
        </p>
      </div>

      {/* Main Two-Column Scientific Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.45fr) minmax(380px, 1fr)',
          gap: '24px',
          alignItems: 'start',
        }}
        className="ecc-workstation-grid"
      >
        {/* LEFT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#0369A1' }}>
                  ACTIVE PAYLOAD BYTE BUFFER
                </span>
                <div style={{ fontSize: '17px', fontWeight: 800, color: '#000000', marginTop: '2px' }}>
                  {file?.name || 'sample-memory-note.txt'}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="qml-badge qml-badge-cyan">
                  {prettySize(bytes.length)} · {bytes.length.toLocaleString()} bytes
                </span>
                {file?.kind && <span className="qml-badge">{file.kind.toUpperCase()}</span>}
              </div>
            </div>

            {/* 3. Distinct SHA-256 Hash Triad */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                background: '#F8FAFC',
                border: '1px solid #CBD5E1',
                borderRadius: '8px',
                padding: '14px',
                fontFamily: 'var(--font-mono)',
                fontSize: '11px',
              }}
            >
              {/* Row 1: Original Hash */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#000000', fontWeight: 700 }}>1. ORIGINAL SHA-256 (GROUND TRUTH):</span>
                  <span style={{ fontSize: '10px', color: '#15803D', fontWeight: 700 }}>SOURCE PRISTINE</span>
                </div>
                <code style={{ color: '#0369A1', wordBreak: 'break-all', fontSize: '11px', background: '#FFFFFF', border: '1px solid #E2E8F0', padding: '6px 8px', borderRadius: '4px', fontWeight: 600 }}>
                  {hash || 'Computing hash…'}
                </code>
              </div>

              {/* Row 2: Corrupted Read */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#000000', fontWeight: 700 }}>2. PHYSICAL READ BUFFER (POST-CHANNEL):</span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: corrupted ? '#B45309' : '#475569' }}>
                    {corrupted ? `⚠ ${eccInfo?.flips?.length} BIT FLIPS INJECTED` : 'CLEAN (NO NOISE INJECTED)'}
                  </span>
                </div>
                <code
                  style={{
                    color: corrupted ? '#B45309' : '#475569',
                    wordBreak: 'break-all',
                    fontSize: '11px',
                    background: corrupted ? '#FFFBEB' : '#FFFFFF',
                    border: corrupted ? '1px solid #F59E0B' : '1px solid #E2E8F0',
                    padding: '6px 8px',
                    borderRadius: '4px',
                    fontWeight: 600,
                  }}
                >
                  {corrupted
                    ? `${eccInfo?.flips?.length} stochastic bit errors introduced across ${(corrupted.length * 8).toLocaleString()} bits (Seed ${seed})`
                    : 'Awaiting stochastic noise injection below…'}
                </code>
              </div>

              {/* Row 3: Recovered Hash */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#000000', fontWeight: 700 }}>3. POST-ECC RECONSTRUCTED SHA-256:</span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: hashMatch === true ? '#15803D' : hashMatch === false ? '#DC2626' : '#475569' }}>
                    {hashMatch === true ? '✓ 100% BIT-FOR-BIT MATCH' : hashMatch === false ? '✕ HASH MISMATCH' : 'WAITING FOR RECOVERY'}
                  </span>
                </div>
                <code
                  style={{
                    color: hashMatch === true ? '#15803D' : hashMatch === false ? '#DC2626' : '#475569',
                    wordBreak: 'break-all',
                    fontSize: '11px',
                    background: hashMatch === true ? '#ECFDF5' : '#FFFFFF',
                    border: hashMatch === true ? '1px solid #16A34A' : '1px solid #E2E8F0',
                    padding: '6px 8px',
                    borderRadius: '4px',
                    fontWeight: 600,
                  }}
                >
                  {recoveredHash
                    ? `${recoveredHash}`
                    : recovered
                      ? 'Ready for cryptographic SHA-256 verification (Click Verify below)'
                      : 'Waiting for SECDED engine execution…'}
                </code>
              </div>
            </div>

            {/* 4. Binary Stream Comparison */}
            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: '#000000', fontWeight: 700 }}>
                  RAW DATA STREAM (BYTE 00 TO 15):
                </span>
                <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', color: '#475569' }}>
                  OFFSET · HEX · ORIGINAL · READ · ASCII
                </span>
              </div>
              <div
                style={{
                  background: '#F8FAFC',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  padding: '10px',
                  maxHeight: '220px',
                  overflowY: 'auto',
                }}
              >
                {renderBinaryStream(bytes, corrupted, 16)}
              </div>
            </div>

            {/* 5. Stochastic RBER Controls */}
            <div style={{ marginTop: '18px', background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#0369A1' }}>
                  STOCHASTIC RAW BIT ERROR RATE (RBER)
                </span>
                <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#B45309' }}>
                  {(rer * 100).toFixed(2)} % ({Math.round(bytes.length * 8 * rer)} expected bit flips)
                </span>
              </div>

              <input
                type="range"
                min="0.001"
                max="0.08"
                step="0.001"
                value={rer}
                onChange={(e) => setRer(parseFloat(e.target.value))}
                style={{ width: '100%', accentColor: '#D97706', cursor: 'pointer', marginBottom: '10px' }}
              />

              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
                {[
                  { label: '0.50% (Normal Wear)', val: 0.005 },
                  { label: '2.00% (Endurance Limit)', val: 0.02 },
                  { label: '5.00% (Severe Defect Stress)', val: 0.05 },
                ].map((p) => (
                  <button
                    key={p.val}
                    onClick={() => setRer(p.val)}
                    style={{
                      background: Math.abs(rer - p.val) < 0.0001 ? '#FEF3C7' : '#FFFFFF',
                      border: `1px solid ${Math.abs(rer - p.val) < 0.0001 ? '#D97706' : '#CBD5E1'}`,
                      color: Math.abs(rer - p.val) < 0.0001 ? '#92400E' : '#000000',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      fontSize: '10px',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', fontFamily: 'var(--font-mono)', color: '#000000' }}>
                  <span>Reproducible Seed:</span>
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(parseInt(e.target.value) || 1)}
                    style={{
                      width: '70px',
                      padding: '4px 8px',
                      background: '#FFFFFF',
                      border: '1px solid #CBD5E1',
                      borderRadius: '4px',
                      color: '#000000',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '11px',
                    }}
                  />
                  <button
                    onClick={handleRandomizeSeed}
                    className="qml-btn qml-btn-secondary"
                    style={{ padding: '4px 8px', fontSize: '10px' }}
                    title="Randomize seed"
                  >
                    🎲 New Seed
                  </button>
                </div>

                {/* 6. Prominent Inject Noise Button */}
                <button
                  onClick={handleInjectErrors}
                  style={{
                    background: '#D97706',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '9px 16px',
                    fontSize: '11px',
                    fontWeight: 800,
                    fontFamily: 'var(--font-mono)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 2px 8px rgba(217, 119, 6, 0.25)',
                  }}
                >
                  ⚡ INJECT READ NOISE
                </button>
              </div>
            </div>

            {/* Action Bar */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '18px', flexWrap: 'wrap' }}>
              <button
                onClick={handleRunSECDED}
                disabled={!corrupted}
                className="qml-btn qml-btn-primary"
                style={{ flex: 1.5, minWidth: '180px', fontSize: '11px', fontFamily: 'var(--font-mono)' }}
              >
                🛠 RUN SECDED CORRECTION
              </button>
              <button
                onClick={handleVerifyHash}
                disabled={!recovered || isVerifying}
                style={{
                  flex: 1,
                  background: recovered ? '#15803D' : '#E2E8F0',
                  color: recovered ? '#FFFFFF' : '#64748B',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '10px 14px',
                  fontSize: '11px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)',
                  cursor: recovered ? 'pointer' : 'not-allowed',
                }}
              >
                {isVerifying ? 'VERIFYING…' : '✓ VERIFY SHA-256'}
              </button>
              <button
                onClick={() => onDownload(bytes, file?.name || 'payload.txt')}
                className="qml-btn qml-btn-secondary"
                style={{ fontSize: '11px', fontFamily: 'var(--font-mono)' }}
              >
                DOWNLOAD ORIGINAL
              </button>
            </div>

            {eccInfo?.corrected != null && (
              <div
                style={{
                  marginTop: '16px',
                  padding: '12px 16px',
                  borderRadius: '8px',
                  background: eccInfo.uncorrectable === 0 ? '#ECFDF5' : '#FEF2F2',
                  border: `1px solid ${eccInfo.uncorrectable === 0 ? '#16A34A' : '#EF4444'}`,
                  fontSize: '12px',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                <div style={{ fontWeight: 700, color: eccInfo.uncorrectable === 0 ? '#15803D' : '#DC2626', marginBottom: '4px' }}>
                  SECDED EXECUTION RESULT: {eccInfo.corrected} BIT FLIPS CORRECTED · {eccInfo.uncorrectable} UNCORRECTABLE DOUBLE FAULTS
                </div>
                <div style={{ color: '#000000', fontSize: '11px', lineHeight: 1.4 }}>
                  {eccInfo.uncorrectable === 0
                    ? 'All single-bit errors in codewords were successfully corrected by syndrome inversion. The recovered file matches the original byte-for-byte.'
                    : 'One or more codewords sustained 2 bit flips. The Extended Hamming code detected the double-bit fault and flagged it as uncorrectable, preventing silent corruption.'}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ marginBottom: '14px' }}>
              <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#6D28D9' }}>
                SECDED CODEWORD INSPECTOR
              </span>
              <h2 style={{ fontSize: '17px', fontWeight: 800, color: '#000000', margin: '2px 0 4px 0' }}>
                Extended Hamming (8,4) Interactive Matrix
              </h2>
              <p style={{ fontSize: '12px', color: '#1F2937', lineHeight: 1.4, margin: 0 }}>
                Click any bit in the 8-bit codeword below to flip it. Observe real-time syndrome calculation, parity inversion, and error classification.
              </p>
            </div>

            {/* Input Data Nibble Selector */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: '#334155', fontWeight: 600, marginBottom: '6px' }}>
                INPUT DATA NIBBLE (4 BITS):
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[0b0000, 0b0101, 0b1010, 0b1100, 0b1111].map((val) => (
                  <button
                    key={val}
                    onClick={() => {
                      setTestNibble(val);
                      setFlippedBitIndex(null);
                    }}
                    style={{
                      background: testNibble === val ? '#000000' : '#FFFFFF',
                      color: testNibble === val ? '#FFFFFF' : '#000000',
                      border: `1px solid ${testNibble === val ? '#000000' : '#CBD5E1'}`,
                      borderRadius: '4px',
                      padding: '4px 10px',
                      fontSize: '11px',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {val.toString(2).padStart(4, '0')}
                  </button>
                ))}
              </div>
            </div>

            {/* 8. 8-Bit Codeword Grid */}
            <div style={{ marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: '#334155', fontWeight: 600 }}>
                  8-BIT CODEWORD (CLICK ANY BIT TO FLIP):
                </span>
                {flippedBitIndex != null && (
                  <button
                    onClick={() => setFlippedBitIndex(null)}
                    style={{ background: 'transparent', border: 'none', color: '#D97706', fontWeight: 700, fontSize: '10px', cursor: 'pointer', padding: 0 }}
                  >
                    ↺ Reset bit
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '6px' }}>
                {Array.from(damagedCodeword).map((bit, idx) => {
                  const isData = [2, 4, 5, 6].includes(idx);
                  const isParity = [0, 1, 3].includes(idx);
                  const isFlipped = flippedBitIndex === idx;

                  let roleLabel = 'DATA';
                  if (idx === 0) roleLabel = 'P1';
                  if (idx === 1) roleLabel = 'P2';
                  if (idx === 2) roleLabel = 'D3';
                  if (idx === 3) roleLabel = 'P4';
                  if (idx === 4) roleLabel = 'D2';
                  if (idx === 5) roleLabel = 'D1';
                  if (idx === 6) roleLabel = 'D0';
                  if (idx === 7) roleLabel = 'P_ALL';

                  return (
                    <button
                      key={idx}
                      onClick={() => setFlippedBitIndex(flippedBitIndex === idx ? null : idx)}
                      style={{
                        background: isFlipped ? '#FEF3C7' : isData ? '#EFF6FF' : isParity ? '#F5F3FF' : '#F8FAFC',
                        border: `1.5px solid ${isFlipped ? '#D97706' : isData ? '#3B82F6' : isParity ? '#8B5CF6' : '#CBD5E1'}`,
                        borderRadius: '6px',
                        padding: '8px 2px',
                        textAlign: 'center',
                        cursor: 'pointer',
                        color: '#000000',
                        transition: 'all 0.15s ease',
                      }}
                      title={`Click to flip bit ${idx} (${roleLabel})`}
                    >
                      <div style={{ fontSize: '8px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: isFlipped ? '#B45309' : isData ? '#1D4ED8' : isParity ? '#6D28D9' : '#334155' }}>
                        {roleLabel}
                      </div>
                      <div style={{ fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: isFlipped ? '#B45309' : '#000000', margin: '2px 0' }}>
                        {bit}
                      </div>
                      <div style={{ fontSize: '8px', color: '#475569', fontFamily: 'var(--font-mono)' }}>b{idx}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 9. Decoder Syndrome Status Panel */}
            <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '14px', marginBottom: '16px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ color: '#0369A1', fontWeight: 700 }}>DECODER SYNDROME STATUS:</span>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '10px',
                    fontWeight: 800,
                    background: decodedResult.status === 'clean' ? '#ECFDF5' : decodedResult.status === 'corrected' ? '#FFFBEB' : '#FEF2F2',
                    color: decodedResult.status === 'clean' ? '#15803D' : decodedResult.status === 'corrected' ? '#B45309' : '#DC2626',
                    border: `1px solid ${decodedResult.status === 'clean' ? '#16A34A' : decodedResult.status === 'corrected' ? '#D97706' : '#EF4444'}`,
                  }}
                >
                  {decodedResult.status.toUpperCase()}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', color: '#000000' }}>
                <div>• Syndrome Vector (S4, S2, S1) Index: <strong style={{ color: decodedResult.syndrome > 0 ? '#B45309' : '#0369A1' }}>{decodedResult.syndrome}</strong></div>
                <div>• Overall Parity Sum (P_ALL): <strong style={{ color: decodedResult.overallParity > 0 ? '#B45309' : '#0369A1' }}>{decodedResult.overallParity}</strong></div>
                <div>
                  • Error Location: <strong>
                    {decodedResult.status === 'clean'
                      ? 'None (Codeword matches parity rules)'
                      : decodedResult.syndrome > 0 && decodedResult.overallParity
                        ? `Bit position b${decodedResult.syndrome - 1} inverted and corrected`
                        : !decodedResult.syndrome && decodedResult.overallParity
                          ? 'Overall parity bit b7 inverted and corrected'
                          : 'Double bit fault detected (Uncorrectable)'}
                  </strong>
                </div>
                <div>
                  • Recovered Output Nibble: <strong style={{ color: '#15803D' }}>{decodedResult.value.toString(2).padStart(4, '0')}</strong>{' '}
                  (Input was: {testNibble.toString(2).padStart(4, '0')})
                </div>
              </div>
            </div>

            {/* 10. Industrial Context Explanation Card */}
            <div style={{ fontSize: '11px', color: '#111827', lineHeight: 1.5, background: '#F8FAFC', borderLeft: '4px solid #0369A1', padding: '12px 14px', borderRadius: '0 8px 8px 0' }}>
              <strong style={{ color: '#000000', display: 'block', marginBottom: '2px' }}>
                💡 Industrial Semiconductor Context:
              </strong>
              Extended Hamming SECDED (8,4) is an instructional linear block code capable of 1-bit correction and 2-bit detection.
              In commercial high-density TLC/QLC 3D NAND flash, production UFS 4.0 and PCIe 5.0 SSD controllers employ massive hardware{' '}
              <strong style={{ color: '#0369A1' }}>LDPC (Low-Density Parity-Check)</strong> or{' '}
              <strong style={{ color: '#0369A1' }}>BCH engines</strong> with soft-decision iterative decoders capable of resolving 40 to 120 bit errors per 4 KB sector.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
