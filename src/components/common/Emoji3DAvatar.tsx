import React from 'react';
import '@/styles/agents.css';
import { getEmoji3DPreset, type Emoji3DPreset } from '@/lib/personaIdentity';

export interface Emoji3DAvatarProps {
  emoji3dId?: string | null;
  preset?: Emoji3DPreset;
  size?: number;
  speaking?: boolean;
  listening?: boolean;
  thinking?: boolean;
  active?: boolean;
  interactive?: boolean;
  title?: string;
  className?: string;
  onClick?: () => void;
}

/**
 * Tactile sculpted 3D Emoji avatar used by every Agent and every Pacer.
 * Renders a volumetric glossy 3D orb with top-left specular highlight, rim bounce light,
 * crisp 3D emoji centerpiece, and live speaking/listening/thinking communication states.
 */
export const Emoji3DAvatar: React.FC<Emoji3DAvatarProps> = ({
  emoji3dId,
  preset: presetProp,
  size = 48,
  speaking = false,
  listening = false,
  thinking = false,
  active = false,
  interactive = true,
  title,
  className = '',
  onClick,
}) => {
  const preset = presetProp || getEmoji3DPreset(emoji3dId);
  const [highlight, mid, deep] = preset.palette;
  const radius = Math.round(size * 0.34);
  const emojiFontSize = Math.max(13, Math.round(size * 0.52));
  const showEq = speaking && size >= 28;
  const isClickable = typeof onClick === 'function';

  const orbStyle: React.CSSProperties = {
    width: size,
    height: size,
    borderRadius: radius,
    background: `radial-gradient(circle at 28% 22%, ${highlight} 0%, ${mid} 54%, ${deep} 100%)`,
    boxShadow: speaking
      ? `0 ${Math.max(4, Math.round(size * 0.14))}px ${Math.max(12, Math.round(size * 0.38))}px -4px ${mid}99, 0 0 0 2px ${preset.rimColor}cc, inset 0 2px 4px rgba(255,255,255,0.68), inset 0 -4px 8px rgba(0,0,0,0.38)`
      : `0 ${Math.max(3, Math.round(size * 0.12))}px ${Math.max(8, Math.round(size * 0.28))}px -3px rgba(0,0,0,0.34), inset 0 2px 3.5px rgba(255,255,255,0.62), inset 0 -3.5px 7px rgba(0,0,0,0.35)`,
  };

  const stateClass = speaking
    ? 'emoji3d-speaking'
    : listening
      ? 'emoji3d-listening'
      : '';

  const content = (
    <span
      className={`emoji3d-stage relative inline-flex shrink-0 items-center justify-center select-none ${
        interactive ? 'emoji3d-interactive' : ''
      } ${stateClass} ${className}`}
      style={{ width: size, height: size }}
      title={title || preset.label}
      aria-label={title || preset.label}
    >
      {/* Acoustic ripple rings when actively speaking or listening */}
      {(speaking || listening) && (
        <>
          <span
            aria-hidden
            className="emoji3d-pulse-ring pointer-events-none absolute inset-0"
            style={{
              borderRadius: radius,
              border: `2px solid ${speaking ? preset.rimColor : '#34D399'}`,
            }}
          />
          <span
            aria-hidden
            className="emoji3d-pulse-ring-delay pointer-events-none absolute inset-0"
            style={{
              borderRadius: radius,
              border: `1.5px solid ${speaking ? mid : '#10B981'}`,
            }}
          />
        </>
      )}

      {/* Subtle orbital ring while thinking */}
      {thinking && !speaking && !listening && (
        <span
          aria-hidden
          className="emoji3d-orbit-ring pointer-events-none absolute -inset-1 rounded-full"
          style={{
            border: '1.5px solid transparent',
            borderTopColor: preset.rimColor,
            borderRightColor: mid,
          }}
        />
      )}

      {/* Sculpted 3D Glossy Squircle Orb */}
      <span
        className="emoji3d-orb relative flex items-center justify-center overflow-hidden"
        style={orbStyle}
      >
        {/* Top-left studio glass specular reflection */}
        <span
          aria-hidden
          className="pointer-events-none absolute"
          style={{
            top: '7%',
            left: '12%',
            width: '52%',
            height: '30%',
            borderRadius: '999px',
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.06) 100%)',
            transform: 'rotate(-16deg)',
            filter: 'blur(0.4px)',
          }}
        />

        {/* Subtle bottom rim bounce light */}
        <span
          aria-hidden
          className="pointer-events-none absolute"
          style={{
            bottom: '5%',
            right: '14%',
            width: '44%',
            height: '16%',
            borderRadius: '999px',
            background: `radial-gradient(ellipse at center, ${preset.rimColor}75 0%, transparent 72%)`,
          }}
        />

        {/* 3D Emoji Centerpiece with sculpted extrusion shadow */}
        <span
          aria-hidden
          className="relative z-10 leading-none"
          style={{
            fontSize: emojiFontSize,
            filter: 'drop-shadow(0 2px 2.5px rgba(0,0,0,0.34)) drop-shadow(0 -0.5px 0.5px rgba(255,255,255,0.45))',
            transform: speaking ? 'translateY(-1px) scale(1.06)' : 'translateY(0.5px)',
            transition: 'transform 160ms ease',
          }}
        >
          {preset.emoji}
        </span>

        {/* Live mini equalizer strip on the bottom rim while speaking */}
        {showEq && (
          <span
            aria-hidden
            className="absolute bottom-0.5 inset-x-0 z-20 flex items-end justify-center gap-[2px] px-1.5"
            style={{ height: Math.max(7, Math.round(size * 0.2)) }}
          >
            <span
              className="emoji3d-eq-bar w-[2.5px] rounded-full bg-white/95"
              style={{ height: '70%', animationDelay: '0ms' }}
            />
            <span
              className="emoji3d-eq-bar w-[2.5px] rounded-full bg-white"
              style={{ height: '100%', animationDelay: '140ms' }}
            />
            <span
              className="emoji3d-eq-bar w-[2.5px] rounded-full bg-white/95"
              style={{ height: '78%', animationDelay: '260ms' }}
            />
          </span>
        )}
      </span>

      {/* Active connection dot only when explicitly active or listening */}
      {(active || listening) && size >= 28 && (
        <span
          aria-hidden
          className="pointer-events-none absolute -right-0.5 -top-0.5 rounded-full ring-2 ring-white dark:ring-[#121210]"
          style={{
            width: Math.max(7, Math.round(size * 0.2)),
            height: Math.max(7, Math.round(size * 0.2)),
            backgroundColor: listening ? '#10B981' : speaking ? preset.rimColor : '#34D399',
          }}
        />
      )}
    </span>
  );

  if (isClickable) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
        title={title || `Speak with ${preset.label}`}
      >
        {content}
      </button>
    );
  }

  return content;
};

export default Emoji3DAvatar;
