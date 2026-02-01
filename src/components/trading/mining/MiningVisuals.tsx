import { useState, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

// Animated particles for mining effect
export const MiningParticles = ({ isActive = true, intensity = 1 }: { isActive?: boolean; intensity?: number }) => {
  const particleCount = Math.floor(20 * intensity);
  
  if (!isActive) return null;

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {Array.from({ length: particleCount }).map((_, i) => (
        <div
          key={i}
          className="absolute w-1 h-1 rounded-full animate-mining-particle"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            background: `hsl(${40 + Math.random() * 20}, 100%, ${50 + Math.random() * 20}%)`,
            animationDelay: `${Math.random() * 3}s`,
            animationDuration: `${2 + Math.random() * 2}s`,
          }}
        />
      ))}
    </div>
  );
};

// Animated hash rate counter
export const AnimatedHashRate = ({ value, className }: { value: number; className?: string }) => {
  const [displayValue, setDisplayValue] = useState(value);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    
    // Add slight randomness to simulate real mining fluctuation
    intervalRef.current = setInterval(() => {
      const fluctuation = (Math.random() - 0.5) * 0.02 * value; // ±1% fluctuation
      setDisplayValue(Math.max(0, value + fluctuation));
    }, 100);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [value]);

  const formatHash = (h: number) => {
    if (h >= 1000000) return `${(h / 1000000).toFixed(2)} MH/s`;
    if (h >= 1000) return `${(h / 1000).toFixed(2)} KH/s`;
    return `${h.toFixed(0)} H/s`;
  };

  return (
    <span className={cn("font-mono tabular-nums", className)}>
      {formatHash(displayValue)}
    </span>
  );
};

// Mining progress ring
export const MiningProgressRing = ({ 
  progress, 
  size = 120, 
  strokeWidth = 8,
  isActive = true 
}: { 
  progress: number; 
  size?: number; 
  strokeWidth?: number;
  isActive?: boolean;
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (progress / 100) * circumference;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="transform -rotate-90" width={size} height={size}>
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          fill="none"
          className="text-muted/20"
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#gradient)"
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
        {/* Gradient definition */}
        <defs>
          <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="hsl(var(--primary))" />
            <stop offset="100%" stopColor="#22c55e" />
          </linearGradient>
        </defs>
      </svg>
      
      {/* Center content */}
      <div className="absolute inset-0 flex items-center justify-center flex-col">
        <span className="text-2xl font-bold text-foreground">{progress.toFixed(1)}%</span>
        {isActive && (
          <span className="text-xs text-emerald-400 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Mining
          </span>
        )}
      </div>
    </div>
  );
};

// GPU-style mining card
export const MiningGPUCard = ({ 
  hashRate, 
  temperature = 65,
  isActive = true,
  label = "GPU 0"
}: { 
  hashRate: number; 
  temperature?: number;
  isActive?: boolean;
  label?: string;
}) => {
  return (
    <div className={cn(
      "relative bg-gradient-to-br from-zinc-900 to-zinc-800 rounded-xl p-4 border",
      isActive ? "border-emerald-500/30" : "border-zinc-700"
    )}>
      {/* LED indicator */}
      <div className={cn(
        "absolute top-3 right-3 w-2 h-2 rounded-full",
        isActive ? "bg-emerald-400 animate-pulse shadow-lg shadow-emerald-400/50" : "bg-zinc-600"
      )} />
      
      <div className="text-xs text-zinc-400 mb-2">{label}</div>
      
      <div className="flex items-end justify-between mb-3">
        <AnimatedHashRate 
          value={hashRate} 
          className={cn(
            "text-lg font-bold",
            isActive ? "text-emerald-400" : "text-zinc-500"
          )}
        />
      </div>
      
      {/* Temperature bar */}
      <div className="h-1 bg-zinc-700 rounded-full overflow-hidden">
        <div 
          className={cn(
            "h-full transition-all duration-500",
            temperature < 60 ? "bg-emerald-400" :
            temperature < 75 ? "bg-amber-400" : "bg-red-400"
          )}
          style={{ width: `${Math.min(100, temperature)}%` }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-zinc-500 mt-1">
        <span>Temp</span>
        <span>{temperature}°C</span>
      </div>
    </div>
  );
};

// Live earnings ticker
export const EarningsTicker = ({ 
  earnings, 
  rate 
}: { 
  earnings: number; 
  rate: number; // $ per second
}) => {
  const [displayEarnings, setDisplayEarnings] = useState(earnings);

  useEffect(() => {
    const interval = setInterval(() => {
      setDisplayEarnings(prev => prev + rate);
    }, 1000);

    return () => clearInterval(interval);
  }, [rate]);

  useEffect(() => {
    setDisplayEarnings(earnings);
  }, [earnings]);

  return (
    <div className="text-center">
      <div className="text-3xl font-bold text-emerald-400 font-mono tabular-nums">
        ${displayEarnings.toFixed(4)}
      </div>
      <div className="text-xs text-muted-foreground mt-1">
        +${(rate * 60).toFixed(4)}/min
      </div>
    </div>
  );
};

// Queue position with countdown animation
export const QueuePositionIndicator = ({ 
  position, 
  total,
  estimatedTime 
}: { 
  position: number; 
  total: number;
  estimatedTime?: string;
}) => {
  const progressPercent = total > 0 ? ((total - position + 1) / total) * 100 : 0;

  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-muted-foreground">Your Queue Position</span>
        <span className="text-xs text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full">
          {total} in queue
        </span>
      </div>
      
      <div className="flex items-center gap-4">
        <div className="text-4xl font-bold text-foreground">#{position}</div>
        <div className="flex-1">
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {estimatedTime && (
            <div className="text-xs text-muted-foreground mt-1">
              Est. payout: {estimatedTime}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Mining console log effect
export const MiningConsole = ({ logs }: { logs: string[] }) => {
  const consoleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (consoleRef.current) {
      consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div 
      ref={consoleRef}
      className="bg-black/80 rounded-lg p-3 font-mono text-[10px] h-32 overflow-y-auto border border-zinc-800"
    >
      {logs.map((log, i) => (
        <div key={i} className={cn(
          "mb-0.5",
          log.includes('ERROR') ? 'text-red-400' :
          log.includes('SUCCESS') ? 'text-emerald-400' :
          log.includes('BLOCK') ? 'text-amber-400' :
          'text-zinc-400'
        )}>
          [{new Date().toLocaleTimeString()}] {log}
        </div>
      ))}
      <div className="text-zinc-600 animate-pulse">
        Mining in progress...█
      </div>
    </div>
  );
};
