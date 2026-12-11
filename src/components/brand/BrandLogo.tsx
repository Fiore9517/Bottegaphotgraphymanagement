import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'dark' | 'light';
  showSubtitle?: boolean;
  layout?: 'seal-only' | 'horizontal' | 'stacked';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'dark',
  showSubtitle = true,
  layout,
  className = ''
}) => {
  const isLight = variant === 'light';
  const resolvedLayout = layout || (size === 'sm' ? 'horizontal' : 'stacked');

  const sealDimensions = {
    sm: 'w-11 h-11',
    md: 'w-20 h-20',
    lg: 'w-28 h-28',
    xl: 'w-32 h-32'
  }[size];

  const wordmarkClasses = {
    sm: 'text-xs tracking-[0.26em]',
    md: 'text-sm tracking-[0.28em]',
    lg: 'text-base tracking-[0.3em]',
    xl: 'text-lg tracking-[0.32em]'
  }[size];

  const primaryColor = isLight ? '#f5efe7' : '#3d3733';
  const subtleColor = isLight ? 'rgba(245, 239, 231, 0.72)' : '#6e645e';
  const arcId = `bottega-official-arc-${size}-${variant}`;

  // Matches the official circular seal: clean open circular typography
  // ("BOTTEGALIBER • HANDMADE • PRODUCT •") around the botanical olive sprig.
  const CircularSealSvg = (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${sealDimensions} shrink-0 select-none`}
      aria-label="Bottega Liber Handmade Product"
    >
      <defs>
        <path
          id={arcId}
          d="M 100,100 m 0,68 a 68,68 0 1,1 0,-136 a 68,68 0 1,1 0,136"
        />
      </defs>

      <text
        fill={primaryColor}
        fontSize="12.2"
        letterSpacing="4.1"
        fontFamily="'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif"
      >
        <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle">
          <tspan fontWeight="700">BOTTEGA</tspan>
          <tspan fontWeight="300">LIBER</tspan>
          <tspan fontWeight="500"> · HANDMADE · PRODUCT</tspan>
        </textPath>
      </text>

      {/* Center botanical olive twig matching official seal */}
      <g
        transform="translate(52, 82) scale(0.68)"
        stroke={subtleColor}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Horizontal stem */}
        <path d="M 140 28 C 102 27, 54 28, 18 28" />
        {/* Olive fruit on left tip */}
        <path d="M 18 28 C 11 22, 3 23, 0 28 C 3 33, 11 34, 18 28 Z" fill="none" />

        {/* Upper leaves */}
        <path d="M 32 27 C 28 15, 38 9, 44 15 C 46 20, 40 27, 36 27" fill="none" />
        <path d="M 55 27 C 51 14, 62 8, 68 14 C 70 19, 64 27, 59 27" fill="none" />
        <path d="M 79 27 C 75 14, 86 8, 92 14 C 94 19, 88 27, 83 27" fill="none" />
        <path d="M 102 27 C 98 15, 109 9, 114 15 C 116 20, 110 27, 106 27" fill="none" />

        {/* Lower leaves */}
        <path d="M 40 28 C 36 40, 46 46, 52 40 C 54 35, 48 28, 44 28" fill="none" />
        <path d="M 64 28 C 60 41, 71 47, 77 41 C 79 36, 73 28, 68 28" fill="none" />
        <path d="M 88 28 C 84 40, 95 46, 101 40 C 103 35, 97 28, 92 28" fill="none" />
        <path d="M 110 28 C 107 39, 117 44, 122 39 C 124 34, 118 28, 114 28" fill="none" />
      </g>
    </svg>
  );

  if (resolvedLayout === 'seal-only') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{CircularSealSvg}</div>;
  }

  if (resolvedLayout === 'horizontal') {
    return (
      <div className={`inline-flex items-center gap-3 select-none ${className}`}>
        {CircularSealSvg}
        <div className="flex flex-col text-left">
          <div className={`font-serif uppercase flex items-center whitespace-nowrap ${wordmarkClasses} ${isLight ? 'text-white' : 'text-[#2b231e]'}`}>
            <span className="font-bold">BOTTEGA</span>
            <span className="font-light ml-0.5">LIBER</span>
          </div>
          {showSubtitle && (
            <span className={`text-[9px] uppercase tracking-[0.22em] font-sans font-medium whitespace-nowrap ${isLight ? 'text-[#e5d8cb]/80' : 'text-[#8c7b6d]'}`}>
              Handmade Product · Made in Puglia
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center justify-center gap-1.5 select-none ${className}`}>
      {CircularSealSvg}
      <div className={`font-serif uppercase flex items-center whitespace-nowrap ${wordmarkClasses} ${isLight ? 'text-white' : 'text-[#2b231e]'}`}>
        <span className="mr-1.5 opacity-50">•</span>
        <span className="font-bold">BOTTEGA</span>
        <span className="font-light ml-0.5">LIBER</span>
        <span className="ml-1.5 opacity-50">•</span>
      </div>
      {showSubtitle && (
        <span className={`text-[10px] uppercase tracking-[0.24em] font-sans font-medium -mt-0.5 whitespace-nowrap ${isLight ? 'text-[#e5d8cb]/80' : 'text-[#8c7b6d]'}`}>
          Handmade Product · Legatoria d&apos;Arte
        </span>
      )}
    </div>
  );
};
