import type { CSSProperties } from "react";

type ParticleLayer = "far" | "mid" | "near";

type Particle = {
  left: number;
  top: number;
  size: number;
  color: string;
  duration: number;
  delay: number;
  driftX: number;
  driftY: number;
  layer: ParticleLayer;
};

type Beam = {
  left: number;
  top: number;
  width: number;
  angle: number;
  duration: number;
  delay: number;
};

const palette = ["#BAE6FD", "#A5F3FC", "#DDD6FE", "#BFDBFE", "#F0FDFA", "#C4B5FD"];

function createParticles(
  count: number,
  layer: ParticleLayer,
  seedOffset: number,
  minSize: number,
  maxSize: number
): Particle[] {
  return Array.from({ length: count }, (_, index) => {
    const seed = (index + 1) * (seedOffset + 29);
    const sizeRange = maxSize - minSize + 1;

    return {
      left: 4 + ((seed * 37) % 92),
      top: 7 + ((seed * 53) % 84),
      size: minSize + ((seed * 11) % sizeRange),
      color: palette[(seed + index) % palette.length],
      duration: 6 + ((seed * 7) % 13),
      delay: -1 * ((seed * 5) % 18),
      driftX: -28 + ((seed * 13) % 57),
      driftY: -26 + ((seed * 17) % 53),
      layer
    };
  });
}

const particles: Particle[] = [
  ...createParticles(44, "far", 3, 2, 4),
  ...createParticles(26, "mid", 11, 5, 8),
  ...createParticles(10, "near", 19, 10, 16)
];

const beams: Beam[] = [
  { left: -10, top: 20, width: 70, angle: -17, duration: 13, delay: -2 },
  { left: 18, top: 34, width: 58, angle: -22, duration: 16, delay: -8 },
  { left: 46, top: 18, width: 54, angle: 18, duration: 14, delay: -5 },
  { left: 8, top: 64, width: 66, angle: 14, duration: 18, delay: -11 },
  { left: 56, top: 72, width: 48, angle: -14, duration: 15, delay: -4 },
  { left: 32, top: 50, width: 62, angle: -8, duration: 17, delay: -13 }
];

function particleStyle(particle: Particle) {
  const highOpacity = particle.layer === "near" ? 0.82 : particle.layer === "mid" ? 0.68 : 0.5;
  const lowOpacity = particle.layer === "near" ? 0.34 : particle.layer === "mid" ? 0.24 : 0.16;

  return {
    left: `${particle.left}%`,
    top: `${particle.top}%`,
    width: `${particle.size}px`,
    height: `${particle.size}px`,
    color: particle.color,
    "--particle-x": `${particle.driftX}px`,
    "--particle-y": `${particle.driftY}px`,
    "--particle-x2": `${Math.round(particle.driftX * -0.48)}px`,
    "--particle-y2": `${Math.round(particle.driftY * 0.42)}px`,
    "--particle-duration": `${particle.duration}s`,
    "--particle-delay": `${particle.delay}s`,
    "--particle-low": `${lowOpacity}`,
    "--particle-high": `${highOpacity}`
  } as CSSProperties & Record<string, string>;
}

function beamStyle(beam: Beam) {
  return {
    left: `${beam.left}%`,
    top: `${beam.top}%`,
    "--beam-width": `${beam.width}%`,
    "--beam-angle": `${beam.angle}deg`,
    "--beam-duration": `${beam.duration}s`,
    "--beam-delay": `${beam.delay}s`
  } as CSSProperties & Record<string, string>;
}

export function LightParticles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      <div className="light-particle-core absolute inset-0" />
      <div className="light-particle-node-field absolute inset-0" />
      <div className="absolute inset-0">
        {beams.map((beam, index) => (
          <span
            className="light-data-beam absolute"
            key={`light-data-beam-${index}`}
            style={beamStyle(beam)}
          />
        ))}
      </div>
      <div className="absolute inset-0">
        {particles.map((particle, index) => (
          <span
            className={`light-particle light-particle--${particle.layer} absolute rounded-full`}
            key={`light-particle-${index}`}
            style={particleStyle(particle)}
          />
        ))}
      </div>
    </div>
  );
}
