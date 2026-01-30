import { useEffect, useState } from "react";

interface CreditScoreMeterProps {
  score: number; // 300-850
}

export const CreditScoreMeter = ({ score }: CreditScoreMeterProps) => {
  const [animatedScore, setAnimatedScore] = useState(300);
  
  useEffect(() => {
    const timer = setTimeout(() => setAnimatedScore(score), 100);
    return () => clearTimeout(timer);
  }, [score]);

  const getScoreLabel = (s: number) => {
    if (s >= 750) return { label: "EXCELLENT", color: "text-emerald-400" };
    if (s >= 670) return { label: "GOOD", color: "text-green-400" };
    if (s >= 580) return { label: "FAIR", color: "text-yellow-400" };
    return { label: "POOR", color: "text-red-400" };
  };

  const { label, color } = getScoreLabel(animatedScore);
  
  // Calculate rotation: 300 = -90deg, 850 = 90deg
  const rotation = ((animatedScore - 300) / 550) * 180 - 90;

  return (
    <div className="relative w-full max-w-[280px] mx-auto">
      {/* Gauge Background */}
      <svg viewBox="0 0 200 120" className="w-full">
        {/* Track */}
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke="currentColor"
          strokeWidth="16"
          strokeLinecap="round"
          className="text-muted/30"
        />
        
        {/* Colored segments */}
        <defs>
          <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="35%" stopColor="#f59e0b" />
            <stop offset="65%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke="url(#gaugeGradient)"
          strokeWidth="16"
          strokeLinecap="round"
          className="opacity-80"
        />
        
        {/* Needle */}
        <g 
          className="transition-transform duration-1000 ease-out"
          style={{ 
            transform: `rotate(${rotation}deg)`,
            transformOrigin: '100px 100px'
          }}
        >
          <line
            x1="100"
            y1="100"
            x2="100"
            y2="35"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            className="text-foreground"
          />
          <circle cx="100" cy="100" r="8" fill="currentColor" className="text-foreground" />
        </g>
      </svg>
      
      {/* Score Display */}
      <div className="absolute inset-0 flex flex-col items-center justify-end pb-2">
        <span className="text-4xl font-bold tabular-nums">{animatedScore}</span>
        <span className={`text-sm font-semibold ${color}`}>{label}</span>
      </div>
      
      {/* Scale Labels */}
      <div className="flex justify-between px-2 -mt-1 text-[10px] text-muted-foreground">
        <span>300</span>
        <span>500</span>
        <span>700</span>
        <span>850</span>
      </div>
    </div>
  );
};
