import React from 'react';
import '@/styles/agents.css';
import type { AgentSkin } from '@/data/agents';
import {
  EMOJI_3D_CATALOG,
  getEmoji3DPreset,
  resolveAgentPersonaIdentity,
  stableHash,
} from '@/lib/personaIdentity';
import { Emoji3DAvatar } from '@/components/common/Emoji3DAvatar';

/**
 * Interactive 3D Emoji avatar for every Agent in the workspace.
 * Preserves full backward compatibility with callers passing `skin`,
 * while resolving each Agent's distinct 3D Emoji identity and live voice states.
 */
const AgentAvatar: React.FC<{
  skin?: AgentSkin;
  agentId?: string;
  agentName?: string;
  emoji3dId?: string | null;
  size?: number;
  active?: boolean;
  speaking?: boolean;
  listening?: boolean;
  thinking?: boolean;
  className?: string;
  onClick?: () => void;
}> = ({
  skin,
  agentId,
  agentName,
  emoji3dId,
  size = 56,
  active = false,
  speaking = false,
  listening = false,
  thinking = false,
  className = '',
  onClick,
}) => {
  const preset = React.useMemo(() => {
    if (emoji3dId) {
      return getEmoji3DPreset(emoji3dId);
    }
    if (agentId) {
      return resolveAgentPersonaIdentity({ id: agentId, name: agentName }).emoji3d;
    }
    if (skin) {
      const propToEmoji: Record<string, string> = {
        halo: 'radiant-star',
        glasses: 'owl-archivist',
        bow: 'muse-palette',
        hat: 'keeper-shield',
        cap: 'coach-bolt',
        headset: 'cyber-bot',
        visor: 'compass-scout',
      };
      const mapped = skin.prop ? propToEmoji[skin.prop] : undefined;
      if (mapped && skin.body[0] === '#C6955C') return getEmoji3DPreset('radiant-star');
      const h = stableHash(`${skin.body[0]}:${skin.body[1]}:${skin.hat}:${skin.prop}`);
      const base = mapped && (h % 2 === 0)
        ? getEmoji3DPreset(mapped)
        : EMOJI_3D_CATALOG[h % EMOJI_3D_CATALOG.length];
      return {
        ...base,
        palette: [skin.body[1] || base.palette[0], skin.body[0] || base.palette[1], base.palette[2]] as [
          string,
          string,
          string,
        ],
      };
    }
    return EMOJI_3D_CATALOG[0];
  }, [emoji3dId, agentId, agentName, skin]);

  return (
    <Emoji3DAvatar
      preset={preset}
      size={size}
      active={active}
      speaking={speaking}
      listening={listening}
      thinking={thinking}
      className={className}
      title={agentName ? `${agentName} · ${preset.label}` : preset.label}
      onClick={onClick}
    />
  );
};

export default AgentAvatar;
