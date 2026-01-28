import { useState } from "react";

interface RobotHeadProps {
  size?: number;
  onClick?: () => void;
}

export const RobotHead = ({ size = 120, onClick }: RobotHeadProps) => {
  const [isExcited, setIsExcited] = useState(false);
  const [eyePosition, setEyePosition] = useState({ x: 0, y: 0 });

  const handleClick = () => {
    setIsExcited(true);
    setTimeout(() => setIsExcited(false), 600);
    onClick?.();
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const x = ((e.clientX - centerX) / rect.width) * 4;
    const y = ((e.clientY - centerY) / rect.height) * 4;
    setEyePosition({ x: Math.max(-3, Math.min(3, x)), y: Math.max(-3, Math.min(3, y)) });
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setEyePosition({ x: 0, y: 0 })}
      className="cursor-pointer select-none"
      style={{
        filter: "drop-shadow(0 0 25px rgba(251, 191, 36, 0.6))",
        transform: isExcited ? "scale(1.15) rotate(-8deg)" : "scale(1)",
        transition: "transform 0.2s ease-out",
      }}
    >
      {/* Antenna */}
      <g className={isExcited ? "animate-bounce" : ""} style={{ transformOrigin: "50px 12px" }}>
        <line x1="50" y1="22" x2="50" y2="8" stroke="#888" strokeWidth="3" strokeLinecap="round" />
        <circle cx="50" cy="6" r="5" fill="#FBBF24">
          <animate attributeName="opacity" values="1;0.4;1" dur="1.2s" repeatCount="indefinite" />
        </circle>
        {isExcited && (
          <>
            <circle cx="38" cy="4" r="3" fill="#FBBF24" opacity="0.9">
              <animate attributeName="cy" values="4;-8;4" dur="0.3s" repeatCount="2" />
              <animate attributeName="opacity" values="0.9;0.3;0.9" dur="0.3s" repeatCount="2" />
            </circle>
            <circle cx="62" cy="4" r="3" fill="#FBBF24" opacity="0.9">
              <animate attributeName="cy" values="4;-8;4" dur="0.3s" repeatCount="2" />
              <animate attributeName="opacity" values="0.9;0.3;0.9" dur="0.3s" repeatCount="2" />
            </circle>
          </>
        )}
      </g>

      {/* Head - Main shape */}
      <rect x="15" y="22" width="70" height="60" rx="18" fill="url(#robotHeadGradient)" stroke="#555" strokeWidth="2" />
      
      {/* Ear panels */}
      <rect x="8" y="38" width="10" height="20" rx="3" fill="#666" stroke="#555" strokeWidth="1" />
      <rect x="82" y="38" width="10" height="20" rx="3" fill="#666" stroke="#555" strokeWidth="1" />
      
      {/* Face plate */}
      <rect x="22" y="30" width="56" height="44" rx="12" fill="#1a1a1a" />

      {/* Eyes */}
      <g>
        {/* Left eye socket */}
        <ellipse cx="38" cy="48" rx="12" ry="14" fill="#2a2a2a" />
        {/* Left eye */}
        <ellipse
          cx={38 + eyePosition.x}
          cy={48 + eyePosition.y}
          rx={isExcited ? 9 : 7}
          ry={isExcited ? 11 : 9}
          fill="#4ADE80"
        >
          <animate attributeName="ry" values={isExcited ? "11;14;11" : "9;9;9"} dur="0.3s" />
        </ellipse>
        {/* Left pupil */}
        <circle cx={38 + eyePosition.x * 1.3} cy={48 + eyePosition.y * 1.3} r="3.5" fill="#166534" />
        {/* Left eye shine */}
        <circle cx={35 + eyePosition.x} cy={44 + eyePosition.y} r="2.5" fill="white" opacity="0.85" />

        {/* Right eye socket */}
        <ellipse cx="62" cy="48" rx="12" ry="14" fill="#2a2a2a" />
        {/* Right eye */}
        <ellipse
          cx={62 + eyePosition.x}
          cy={48 + eyePosition.y}
          rx={isExcited ? 9 : 7}
          ry={isExcited ? 11 : 9}
          fill="#4ADE80"
        >
          <animate attributeName="ry" values={isExcited ? "11;14;11" : "9;9;9"} dur="0.3s" />
        </ellipse>
        {/* Right pupil */}
        <circle cx={62 + eyePosition.x * 1.3} cy={48 + eyePosition.y * 1.3} r="3.5" fill="#166534" />
        {/* Right eye shine */}
        <circle cx={59 + eyePosition.x} cy={44 + eyePosition.y} r="2.5" fill="white" opacity="0.85" />
      </g>

      {/* Blush marks when excited */}
      {isExcited && (
        <>
          <ellipse cx="28" cy="58" rx="5" ry="3" fill="#F472B6" opacity="0.5" />
          <ellipse cx="72" cy="58" rx="5" ry="3" fill="#F472B6" opacity="0.5" />
        </>
      )}

      {/* Mouth */}
      <path
        d={isExcited ? "M 35 68 Q 50 82 65 68" : "M 38 70 Q 50 76 62 70"}
        stroke="#4ADE80"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      >
        <animate
          attributeName="d"
          values={isExcited 
            ? "M 35 68 Q 50 82 65 68;M 35 66 Q 50 85 65 66;M 35 68 Q 50 82 65 68"
            : "M 38 70 Q 50 76 62 70;M 38 70 Q 50 76 62 70"
          }
          dur="0.3s"
        />
      </path>

      {/* Excited sparkles */}
      {isExcited && (
        <g>
          <circle cx="12" cy="25" r="3" fill="#FBBF24">
            <animate attributeName="opacity" values="1;0" dur="0.5s" />
            <animate attributeName="cy" values="25;10" dur="0.5s" />
          </circle>
          <circle cx="88" cy="28" r="2.5" fill="#4ADE80">
            <animate attributeName="opacity" values="1;0" dur="0.4s" />
            <animate attributeName="cy" values="28;12" dur="0.4s" />
          </circle>
          <circle cx="20" cy="18" r="2" fill="#F472B6">
            <animate attributeName="opacity" values="1;0" dur="0.45s" />
            <animate attributeName="cx" values="20;8" dur="0.45s" />
          </circle>
          <circle cx="80" cy="20" r="2.5" fill="#60A5FA">
            <animate attributeName="opacity" values="1;0" dur="0.5s" />
            <animate attributeName="cx" values="80;95" dur="0.5s" />
          </circle>
        </g>
      )}

      {/* Gradients */}
      <defs>
        <linearGradient id="robotHeadGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#9CA3AF" />
          <stop offset="40%" stopColor="#6B7280" />
          <stop offset="100%" stopColor="#4B5563" />
        </linearGradient>
      </defs>
    </svg>
  );
};
