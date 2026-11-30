import React, { useState, useEffect, useRef } from 'react';

/**
 * Reusable Fullscreen / Maximize wrapper for any 3D visualization viewport.
 * Resizes smoothly using native Fullscreen API or full-viewport fixed modal fallback.
 */
export default function FullscreenViewport({
  children,
  height = '560px',
  style = {},
  className = '',
  buttonTop = '12px',
  buttonRight = '14px',
}) {
  const wrapperRef = useRef(null);
  const [isMaximized, setIsMaximized] = useState(false);

  const toggleMaximize = async () => {
    const el = wrapperRef.current;
    if (!isMaximized) {
      setIsMaximized(true);
      if (el?.requestFullscreen) {
        try {
          await el.requestFullscreen();
        } catch {
          // Fixed CSS fullscreen fallback handles environments where native Fullscreen API is blocked
        }
      }
    } else {
      setIsMaximized(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore exit errors
        }
      }
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isMaximized) {
        // Keep modal fallback only if user didn't exit via native ESC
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
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMaximized]);

  return (
    <div
      ref={wrapperRef}
      className={className}
      style={
        isMaximized
          ? {
              position: 'fixed',
              inset: 0,
              width: '100vw',
              height: '100vh',
              zIndex: 9999,
              background: '#FFFFFF',
              overflow: 'hidden',
            }
          : {
              position: 'relative',
              width: '100%',
              height,
              background: '#FFFFFF',
              overflow: 'hidden',
              ...style,
            }
      }
    >
      {children}

      {/* Crisp Maximize / Exit Fullscreen Button */}
      <button
        onClick={toggleMaximize}
        title={isMaximized ? 'Exit Fullscreen (ESC)' : 'Maximize 3D Viewport to Full Screen'}
        style={{
          position: 'absolute',
          top: buttonTop,
          right: buttonRight,
          zIndex: 60,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '5px 11px',
          borderRadius: '6px',
          background: isMaximized ? '#000000' : 'rgba(255, 255, 255, 0.95)',
          color: isMaximized ? '#FFFFFF' : '#000000',
          border: '1.5px solid #000000',
          fontSize: '10px',
          fontWeight: 700,
          fontFamily: 'var(--font-mono, monospace)',
          cursor: 'pointer',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.10)',
          transition: 'all 0.15s ease',
        }}
      >
        <span>{isMaximized ? '✕ EXIT FULL SCREEN' : '⛶ MAXIMIZE'}</span>
      </button>
    </div>
  );
}
