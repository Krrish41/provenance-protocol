import { useId } from 'react';
import { useLight } from '../hooks/useLight';
import { useLoaded } from '../hooks/useLoaded';
import { RELIEF_LIGHT } from './light';
import { arcPath, edgePath, enamel, fingerprint, RING_INSIDE, RING_OUTSIDE, TEETH, VIEW } from './shape';

const LETTERS = (RING_INSIDE + RING_OUTSIDE) / 2;
/** The light of the seal, mixed with black or white. */
const mix = (percent, other) => `color-mix(in srgb, var(--light) ${percent}%, ${other})`;

/**
 * The seal as a picture. It is there at once, and it stays on devices that cannot draw the real one. If there is a `photo`
 * of the finished seal, it shows that one, otherwise a drawing. The metal of the drawing has the colour `light`, or else the
 * strongest one of the picture. With `hasHaze` the air around it shines as well.
 */
const SealFlat = ({ photo, hash, picture, address, light, hasLetters = true, hasHaze = false, className, style }) => {
  const id = useId();
  const half = VIEW / 2;
  const hasPhoto = useLoaded(photo);
  const color = useLight(picture, light ?? (address ? RELIEF_LIGHT : undefined));
  const box = { viewBox: `${-half} ${-half} ${VIEW} ${VIEW}`, 'aria-hidden': true, className: `overflow-visible ${className}`, style: { ...color, ...style } };

  if (photo) {
    return (
      <svg {...box}>
        {hasHaze && (
          <>
            <radialGradient id={`${id}haze`}>
              <stop offset="0.45" stopColor="var(--light)" stopOpacity="0.13" />
              <stop offset="0.7" stopColor="var(--light)" stopOpacity="0.04" />
              <stop offset="1" stopColor="var(--light)" stopOpacity="0" />
            </radialGradient>
            <circle r="2.6" fill={`url(#${id}haze)`} />
          </>
        )}
        <image
          key={photo}
          href={photo}
          x={-half}
          y={-half}
          width={VIEW}
          height={VIEW}
          className={`transition-opacity duration-300 ${hasPhoto ? '' : 'opacity-0'}`}
        />
      </svg>
    );
  }
  return (
    <svg {...box}>
      <defs>
        <linearGradient id={`${id}metal`} x1="0.1" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor={mix(70, 'white')} />
          <stop offset="0.3" stopColor={mix(52, 'black')} />
          <stop offset="0.62" stopColor={mix(28, 'black')} />
          <stop offset="1" stopColor={mix(60, 'black')} />
        </linearGradient>
        <linearGradient id={`${id}glass`} x1="0.2" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.24" />
          <stop offset="0.38" stopColor="#fff" stopOpacity="0.02" />
          <stop offset="1" stopColor="var(--light)" stopOpacity="0.1" />
        </linearGradient>
        {hasHaze && (
          <radialGradient id={`${id}haze`}>
            <stop offset="0.45" stopColor="var(--light)" stopOpacity="0.3" />
            <stop offset="0.7" stopColor="var(--light)" stopOpacity="0.08" />
            <stop offset="1" stopColor="var(--light)" stopOpacity="0" />
          </radialGradient>
        )}
        <clipPath id={`${id}disc`}><circle r="1.005" /></clipPath>
      </defs>
      {hasHaze && <circle r="2.6" fill={`url(#${id}haze)`} />}
      <path d={edgePath(hash)} fill={`url(#${id}metal)`} />
      <circle r={RING_OUTSIDE} fill={`url(#${id}metal)`} stroke={mix(15, 'black')} strokeWidth="0.006" />
      {hash && hasLetters && [...hash.slice(2)].map((digit, i) => (
        <text
          key={i}
          transform={`rotate(${((i + 0.5) / TEETH) * 360}) translate(0 ${-LETTERS})`}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="0.15"
          fontWeight="700"
          fill={mix(25, 'white')}
          className="font-mono"
        >
          {digit}
        </text>
      ))}
      <circle r={RING_INSIDE} fill="#071214" />
      {address && fingerprint(address).map((segment, i) => (
        <path key={i} d={arcPath(segment)} fill={segment.isOn ? `rgb(${enamel(segment.brightness)})` : '#0d2022'} />
      ))}
      {address && <circle r={34 / 600} fill="#66fcf1" />}
      {picture && <image href={picture} x="-1.005" y="-1.005" width="2.01" height="2.01" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}disc)`} />}
      <circle r="1.005" fill={`url(#${id}glass)`} stroke="#fff" strokeOpacity="0.35" strokeWidth="0.012" />
    </svg>
  );
};

export default SealFlat;
