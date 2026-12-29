import React from 'react';

export function TitleEmblem() {
  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 420 120"
        className="w-[290px] sm:w-[370px] drop-shadow-[0_6px_0_rgba(24,14,4,0.65)]"
        role="img"
        aria-label="Bandar Dash"
      >
        {/* Subtle wooden canopy plaque ribbon behind lettering */}
        <path
          d="M28 28 Q210 10 392 28 L402 64 Q396 92 372 95 Q210 112 48 95 Q24 92 18 64 Z"
          fill="#2d1a0d"
          stroke="#f59e0b"
          strokeWidth="4"
        />
        <path
          d="M36 34 Q210 18 384 34 L392 64 Q387 86 368 89 Q210 104 52 89 Q33 86 28 64 Z"
          fill="#3f2411"
          stroke="#92400e"
          strokeWidth="1.5"
        />

        {/* Left golden banana crescent accent */}
        <g transform="translate(48, 62) rotate(-24)">
          <path
            d="M-10 -14 C6 -6 14 6 12 18 C2 16 -8 6 -12 -6 Z"
            fill="#facc15"
            stroke="#261308"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M-5 -7 C2 -1 6 5 7 12"
            fill="none"
            stroke="#fef9c3"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>

        {/* Right golden banana crescent accent */}
        <g transform="translate(372, 62) scale(-1, 1) rotate(-24)">
          <path
            d="M-10 -14 C6 -6 14 6 12 18 C2 16 -8 6 -12 -6 Z"
            fill="#facc15"
            stroke="#261308"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M-5 -7 C2 -1 6 5 7 12"
            fill="none"
            stroke="#fef9c3"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>

        {/* Main display title lettering */}
        <text
          x="210"
          y="74"
          textAnchor="middle"
          fill="#fef3c7"
          stroke="#1f1106"
          strokeWidth="7"
          paintOrder="stroke fill"
          style={{
            fontFamily: '"Bricolage Grotesque", system-ui, sans-serif',
            fontSize: '46px',
            fontWeight: 800,
            letterSpacing: '-0.03em',
          }}
        >
          Bandar Dash
        </text>
      </svg>
    </div>
  );
}
