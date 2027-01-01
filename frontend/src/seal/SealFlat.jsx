import { useId } from 'react';
import { arcPath, edgePath, enamel, fingerprint, RING_INSIDE, RING_OUTSIDE, TEETH, VIEW } from './shape';

const LETTERS = (RING_INSIDE + RING_OUTSIDE) / 2;

/** The seal as a drawing. It is there at once, and it stays on devices that cannot draw the real one. */
const SealFlat = ({ hash, picture, address, hasLetters = true, className, style }) => {
  const id = useId();
  const half = VIEW / 2;

  return (
    <svg viewBox={`${-half} ${-half} ${VIEW} ${VIEW}`} aria-hidden="true" className={`overflow-visible ${className}`} style={style}>
      <defs>
        <linearGradient id={`${id}metal`} x1="0.1" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#f2f8f6" />
          <stop offset="0.35" stopColor="#8fa39f" />
          <stop offset="0.6" stopColor="#5c716e" />
          <stop offset="1" stopColor="#c4d6d2" />
        </linearGradient>
        <linearGradient id={`${id}glass`} x1="0.2" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
          <stop offset="0.38" stopColor="#fff" stopOpacity="0.02" />
          <stop offset="1" stopColor="#66fcf1" stopOpacity="0.1" />
        </linearGradient>
        <clipPath id={`${id}disc`}><circle r="1.005" /></clipPath>
      </defs>
      <g>
        <path d={edgePath(hash)} fill={`url(#${id}metal)`} />
        <circle r={RING_OUTSIDE} fill={`url(#${id}metal)`} stroke="#0a2324" strokeWidth="0.006" />
        {hash && hasLetters && [...hash.slice(2)].map((digit, i) => (
          <text
            key={i}
            transform={`rotate(${((i + 0.5) / TEETH) * 360}) translate(0 ${-LETTERS})`}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="0.15"
            fontWeight="700"
            fill="#07191a"
            className="font-mono"
          >
            {digit}
          </text>
        ))}
        <circle r={RING_INSIDE} fill="#0b2021" />
        {address && fingerprint(address).map((segment, i) => (
          <path key={i} d={arcPath(segment)} fill={segment.isOn ? `rgb(${enamel(segment.brightness)})` : '#16302f'} />
        ))}
        {address && <circle r={34 / 600} fill="#66fcf1" />}
        {picture && <image href={picture} x="-1.005" y="-1.005" width="2.01" height="2.01" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}disc)`} />}
        <circle r="1.005" fill={`url(#${id}glass)`} stroke="#fff" strokeOpacity="0.35" strokeWidth="0.012" />
      </g>
    </svg>
  );
};

export default SealFlat;
