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
    if (s >= 750) return { label: "EXCELLENT", color: "text-emerald-400", bg: "bg-emerald-400" };
    if (s >= 670) return { label: "GOOD", color: "text-green-400", bg: "bg-green-400" };
    if (s >= 580) return { label: "FAIR", color: "text-yellow-400", bg: "bg-yellow-400" };
    return { label: "POOR", color: "text-red-400", bg: "bg-red-400" };
  };

  const { label, color, bg } = getScoreLabel(animatedScore);
  
  // Progress percentage (300-850 range)
  const progress = ((animatedScore - 300) / 550) * 100;

  return (
    <div className="space-y-2">
      {/* Score Display */}
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold tabular-nums">{animatedScore}</span>
        <span className={`text-xs font-semibold ${color}`}>{label}</span>
      </div>
      
      {/* Progress Bar */}
      <div className="relative h-2 rounded-full bg-muted/30 overflow-hidden">
        <div 
          className="absolute inset-y-0 left-0 rounded-full transition-all duration-1000 ease-out"
          style={{ 
            width: `${progress}%`,
            background: 'linear-gradient(90deg, #ef4444 0%, #f59e0b 35%, #22c55e 65%, #10b981 100%)'
          }}
        />
        <div 
          className={`absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-background ${bg} transition-all duration-1000 ease-out`}
          style={{ left: `calc(${progress}% - 6px)` }}
        />
      </div>
      
      {/* Scale */}
      <div className="flex justify-between text-[9px] text-muted-foreground">
        <span>300</span>
        <span>500</span>
        <span>700</span>
        <span>850</span>
      </div>
    </div>
  );
};