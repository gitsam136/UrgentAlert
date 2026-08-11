import React from 'react';

/**
 * Signature visual: concentric rings sweeping outward represent the
 * literal radius expansion (5km -> 10km -> 20km -> city-wide) the
 * matching engine performs when no donor responds. The active ring
 * label shows which radius is currently being searched.
 */
export default function RadarSweep({ radiusKm, label }) {
  const radiusLabel = radiusKm >= 9999 ? 'Entire City' : `${radiusKm} km`;

  return (
    <div className="relative w-40 h-40 mx-auto flex items-center justify-center">
      <span className="absolute w-10 h-10 rounded-full border-2 border-alert/60 animate-radar1" />
      <span className="absolute w-10 h-10 rounded-full border-2 border-alert/40 animate-radar2" />
      <span className="absolute w-10 h-10 rounded-full border-2 border-alert/20 animate-radar3" />
      <div className="relative z-10 w-10 h-10 rounded-full bg-alert flex items-center justify-center animate-pulseDot">
        <span className="w-3 h-3 rounded-full bg-white" />
      </div>
      <div className="absolute -bottom-8 text-center w-full">
        <div className="font-mono text-xs text-mute uppercase tracking-wider">{label || 'Searching'}</div>
        <div className="font-display font-semibold text-ink">{radiusLabel}</div>
      </div>
    </div>
  );
}
