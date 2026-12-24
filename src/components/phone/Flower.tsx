import React from 'react';
import type { Persona } from '@/data/personas';

/** One drawn flower per persona. Decorative: the persona's name is always beside it. */
const Flower: React.FC<{ persona: Persona }> = ({ persona }) => {
  const { petals, length, width, petal, centre } = persona.flower;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {Array.from({ length: petals }, (_, i) => (
        <ellipse
          key={i}
          cx="50"
          cy={41 - length}
          rx={width}
          ry={length}
          fill={petal}
          stroke="#fff"
          strokeWidth="1.5"
          transform={`rotate(${(360 / petals) * i} 50 50)`}
        />
      ))}
      <circle cx="50" cy="50" r="11" fill={centre} />
    </svg>
  );
};

export default Flower;
