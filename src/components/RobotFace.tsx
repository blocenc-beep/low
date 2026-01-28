import { useState } from "react";

interface RobotFaceProps {
  size?: number;
  onClick?: () => void;
}

export const RobotFace = ({ size = 100, onClick }: RobotFaceProps) => {
  const [isHappy, setIsHappy] = useState(false);
  const [eyePos, setEyePos] = useState({ x: 0, y: 0 });

  const handleClick = () => {
    setIsHappy(true);
    setTimeout(() => setIsHappy(false), 800);
    onClick?.();
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const x = ((e.clientX - centerX) / rect.width) * 6;
    const y = ((e.clientY - centerY) / rect.height) * 6;
    setEyePos({ x: Math.max(-4, Math.min(4, x)), y: Math.max(-4, Math.min(4, y)) });
  };

  return (
    <div
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setEyePos({ x: 0, y: 0 })}
      className="cursor-pointer select-none transition-transform duration-200"
      style={{
        width: size,
        height: size,
        transform: isHappy ? "scale(1.05)" : "scale(1)",
      }}
    >
      {/* Robot Face Container */}
      <div 
        className="relative w-full h-full rounded-3xl flex flex-col items-center justify-center"
        style={{
          background: "linear-gradient(145deg, #3b3b4f 0%, #1a1a2e 50%, #16162a 100%)",
          boxShadow: isHappy 
            ? "0 0 40px rgba(139, 92, 246, 0.6), 0 0 80px rgba(139, 92, 246, 0.3), inset 0 2px 20px rgba(255,255,255,0.1)"
            : "0 0 30px rgba(139, 92, 246, 0.3), inset 0 2px 20px rgba(255,255,255,0.05)",
          border: "2px solid rgba(139, 92, 246, 0.3)",
        }}
      >
        {/* Inner face plate */}
        <div 
          className="absolute inset-3 rounded-2xl"
          style={{
            background: "linear-gradient(180deg, #0f0f1a 0%, #1a1a2e 100%)",
            border: "1px solid rgba(255,255,255,0.05)",
          }}
        />

        {/* Eyes Container */}
        <div className="relative z-10 flex gap-5 mb-3">
          {/* Left Eye */}
          <div 
            className="relative rounded-full flex items-center justify-center"
            style={{
              width: size * 0.22,
              height: size * 0.28,
              background: "radial-gradient(circle at 30% 30%, #2a2a4a, #0a0a15)",
              boxShadow: "inset 0 2px 8px rgba(0,0,0,0.8)",
            }}
          >
            {/* Eyeball */}
            <div 
              className="rounded-full transition-all duration-100"
              style={{
                width: size * 0.14,
                height: size * 0.18,
                background: isHappy 
                  ? "radial-gradient(circle at 40% 30%, #a78bfa, #7c3aed)"
                  : "radial-gradient(circle at 40% 30%, #60a5fa, #3b82f6)",
                transform: `translate(${eyePos.x}px, ${eyePos.y}px)`,
                boxShadow: isHappy 
                  ? "0 0 15px rgba(167, 139, 250, 0.8)"
                  : "0 0 10px rgba(96, 165, 250, 0.6)",
              }}
            >
              {/* Pupil */}
              <div 
                className="absolute rounded-full bg-slate-900"
                style={{
                  width: size * 0.05,
                  height: size * 0.06,
                  top: "35%",
                  left: "35%",
                }}
              />
              {/* Shine */}
              <div 
                className="absolute rounded-full bg-white/80"
                style={{
                  width: size * 0.03,
                  height: size * 0.04,
                  top: "25%",
                  left: "55%",
                }}
              />
            </div>
          </div>

          {/* Right Eye */}
          <div 
            className="relative rounded-full flex items-center justify-center"
            style={{
              width: size * 0.22,
              height: size * 0.28,
              background: "radial-gradient(circle at 30% 30%, #2a2a4a, #0a0a15)",
              boxShadow: "inset 0 2px 8px rgba(0,0,0,0.8)",
            }}
          >
            <div 
              className="rounded-full transition-all duration-100"
              style={{
                width: size * 0.14,
                height: size * 0.18,
                background: isHappy 
                  ? "radial-gradient(circle at 40% 30%, #a78bfa, #7c3aed)"
                  : "radial-gradient(circle at 40% 30%, #60a5fa, #3b82f6)",
                transform: `translate(${eyePos.x}px, ${eyePos.y}px)`,
                boxShadow: isHappy 
                  ? "0 0 15px rgba(167, 139, 250, 0.8)"
                  : "0 0 10px rgba(96, 165, 250, 0.6)",
              }}
            >
              <div 
                className="absolute rounded-full bg-slate-900"
                style={{
                  width: size * 0.05,
                  height: size * 0.06,
                  top: "35%",
                  left: "35%",
                }}
              />
              <div 
                className="absolute rounded-full bg-white/80"
                style={{
                  width: size * 0.03,
                  height: size * 0.04,
                  top: "25%",
                  left: "55%",
                }}
              />
            </div>
          </div>
        </div>

        {/* Mouth */}
        <div 
          className="relative z-10 rounded-full transition-all duration-200"
          style={{
            width: isHappy ? size * 0.35 : size * 0.25,
            height: isHappy ? size * 0.12 : size * 0.06,
            background: isHappy 
              ? "linear-gradient(180deg, #7c3aed 0%, #5b21b6 100%)"
              : "linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%)",
            boxShadow: isHappy 
              ? "0 0 20px rgba(124, 58, 237, 0.6), inset 0 -2px 4px rgba(0,0,0,0.3)"
              : "0 0 10px rgba(59, 130, 246, 0.4), inset 0 -2px 4px rgba(0,0,0,0.3)",
            borderRadius: isHappy ? "0 0 50px 50px" : "50px",
          }}
        />

        {/* Blush when happy */}
        {isHappy && (
          <>
            <div 
              className="absolute rounded-full"
              style={{
                width: size * 0.1,
                height: size * 0.05,
                left: "15%",
                top: "55%",
                background: "rgba(244, 114, 182, 0.4)",
                filter: "blur(4px)",
              }}
            />
            <div 
              className="absolute rounded-full"
              style={{
                width: size * 0.1,
                height: size * 0.05,
                right: "15%",
                top: "55%",
                background: "rgba(244, 114, 182, 0.4)",
                filter: "blur(4px)",
              }}
            />
          </>
        )}
      </div>
    </div>
  );
};
