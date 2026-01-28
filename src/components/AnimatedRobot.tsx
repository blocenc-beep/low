import { useState } from "react";

interface AnimatedRobotProps {
  size?: number;
}

export const AnimatedRobot = ({ size = 120 }: AnimatedRobotProps) => {
  const [isExcited, setIsExcited] = useState(false);
  const [eyePosition, setEyePosition] = useState({ x: 0, y: 0 });

  const handleClick = () => {
    setIsExcited(true);
    setTimeout(() => setIsExcited(false), 600);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const x = ((e.clientX - centerX) / rect.width) * 3;
    const y = ((e.clientY - centerY) / rect.height) * 3;
    setEyePosition({ x: Math.max(-2, Math.min(2, x)), y: Math.max(-2, Math.min(2, y)) });
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setEyePosition({ x: 0, y: 0 })}
      className="cursor-pointer select-none"
      style={{
        filter: "drop-shadow(0 0 20px rgba(251, 191, 36, 0.5))",
        transform: isExcited ? "scale(1.1) rotate(-5deg)" : "scale(1)",
        transition: "transform 0.2s ease-out",
      }}
    >
      {/* Antenna */}
      <g className={isExcited ? "animate-bounce" : ""} style={{ transformOrigin: "60px 15px" }}>
        <line x1="60" y1="25" x2="60" y2="8" stroke="#666" strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy="6" r="5" fill="#FBBF24" className="animate-pulse">
          <animate attributeName="opacity" values="1;0.5;1" dur="1.5s" repeatCount="indefinite" />
        </circle>
        {isExcited && (
          <>
            <circle cx="50" cy="3" r="2" fill="#FBBF24" opacity="0.8">
              <animate attributeName="cy" values="3;-5;3" dur="0.3s" repeatCount="2" />
            </circle>
            <circle cx="70" cy="3" r="2" fill="#FBBF24" opacity="0.8">
              <animate attributeName="cy" values="3;-5;3" dur="0.3s" repeatCount="2" />
            </circle>
          </>
        )}
      </g>

      {/* Head */}
      <rect x="25" y="25" width="70" height="55" rx="15" fill="url(#headGradient)" stroke="#555" strokeWidth="2" />

      {/* Face plate */}
      <rect x="32" y="32" width="56" height="40" rx="10" fill="#1a1a1a" />

      {/* Eyes */}
      <g>
        {/* Left eye socket */}
        <ellipse cx="45" cy="50" rx="10" ry="12" fill="#2a2a2a" />
        {/* Left eye */}
        <ellipse
          cx={45 + eyePosition.x}
          cy={50 + eyePosition.y}
          rx={isExcited ? 8 : 6}
          ry={isExcited ? 10 : 8}
          fill="#4ADE80"
        >
          <animate attributeName="ry" values={isExcited ? "10;12;10" : "8;8;8"} dur="0.3s" />
        </ellipse>
        {/* Left pupil */}
        <circle cx={45 + eyePosition.x * 1.2} cy={50 + eyePosition.y * 1.2} r="3" fill="#166534" />
        {/* Left eye shine */}
        <circle cx={43 + eyePosition.x} cy={47 + eyePosition.y} r="2" fill="white" opacity="0.8" />

        {/* Right eye socket */}
        <ellipse cx="75" cy="50" rx="10" ry="12" fill="#2a2a2a" />
        {/* Right eye */}
        <ellipse
          cx={75 + eyePosition.x}
          cy={50 + eyePosition.y}
          rx={isExcited ? 8 : 6}
          ry={isExcited ? 10 : 8}
          fill="#4ADE80"
        >
          <animate attributeName="ry" values={isExcited ? "10;12;10" : "8;8;8"} dur="0.3s" />
        </ellipse>
        {/* Right pupil */}
        <circle cx={75 + eyePosition.x * 1.2} cy={50 + eyePosition.y * 1.2} r="3" fill="#166534" />
        {/* Right eye shine */}
        <circle cx={73 + eyePosition.x} cy={47 + eyePosition.y} r="2" fill="white" opacity="0.8" />
      </g>

      {/* Mouth */}
      <path
        d={isExcited ? "M 45 65 Q 60 78 75 65" : "M 48 68 Q 60 72 72 68"}
        stroke="#4ADE80"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      >
        <animate
          attributeName="d"
          values={isExcited 
            ? "M 45 65 Q 60 78 75 65;M 45 63 Q 60 80 75 63;M 45 65 Q 60 78 75 65"
            : "M 48 68 Q 60 72 72 68;M 48 68 Q 60 72 72 68"
          }
          dur="0.3s"
        />
      </path>

      {/* Body */}
      <rect x="35" y="82" width="50" height="30" rx="8" fill="url(#bodyGradient)" stroke="#555" strokeWidth="2" />

      {/* Chest light */}
      <circle cx="60" cy="95" r="6" fill={isExcited ? "#FBBF24" : "#666"}>
        <animate 
          attributeName="fill" 
          values={isExcited ? "#FBBF24;#FCD34D;#FBBF24" : "#666;#888;#666"} 
          dur="0.5s" 
          repeatCount="indefinite" 
        />
      </circle>
      <circle cx="60" cy="95" r="3" fill={isExcited ? "#FEF3C7" : "#888"} />

      {/* Arms */}
      <g style={{ 
        transform: isExcited ? "rotate(-15deg)" : "rotate(0deg)", 
        transformOrigin: "30px 90px",
        transition: "transform 0.2s ease-out"
      }}>
        <rect x="15" y="85" width="18" height="8" rx="4" fill="url(#headGradient)" stroke="#555" strokeWidth="1" />
        <circle cx="14" cy="89" r="5" fill="#666" stroke="#555" strokeWidth="1" />
      </g>
      <g style={{ 
        transform: isExcited ? "rotate(15deg)" : "rotate(0deg)", 
        transformOrigin: "90px 90px",
        transition: "transform 0.2s ease-out"
      }}>
        <rect x="87" y="85" width="18" height="8" rx="4" fill="url(#headGradient)" stroke="#555" strokeWidth="1" />
        <circle cx="106" cy="89" r="5" fill="#666" stroke="#555" strokeWidth="1" />
      </g>

      {/* Excited particles */}
      {isExcited && (
        <g>
          <circle cx="20" cy="30" r="3" fill="#FBBF24">
            <animate attributeName="opacity" values="1;0" dur="0.6s" />
            <animate attributeName="cy" values="30;10" dur="0.6s" />
          </circle>
          <circle cx="100" cy="35" r="2" fill="#4ADE80">
            <animate attributeName="opacity" values="1;0" dur="0.5s" />
            <animate attributeName="cy" values="35;15" dur="0.5s" />
          </circle>
          <circle cx="30" cy="20" r="2" fill="#F472B6">
            <animate attributeName="opacity" values="1;0" dur="0.4s" />
            <animate attributeName="cx" values="30;15" dur="0.4s" />
          </circle>
          <circle cx="90" cy="25" r="2.5" fill="#60A5FA">
            <animate attributeName="opacity" values="1;0" dur="0.5s" />
            <animate attributeName="cx" values="90;105" dur="0.5s" />
          </circle>
        </g>
      )}

      {/* Gradients */}
      <defs>
        <linearGradient id="headGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#888" />
          <stop offset="50%" stopColor="#666" />
          <stop offset="100%" stopColor="#555" />
        </linearGradient>
        <linearGradient id="bodyGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#777" />
          <stop offset="100%" stopColor="#444" />
        </linearGradient>
      </defs>
    </svg>
  );
};
