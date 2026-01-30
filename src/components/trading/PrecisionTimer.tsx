import { useState, useEffect, useCallback, memo } from "react";

interface PrecisionTimerProps {
  targetTime: number; // End timestamp in milliseconds
  format: 'ad' | 'cooldown'; // SS:MMM or MM:SS:MMM
  onComplete: () => void;
}

/**
 * High-precision timer using requestAnimationFrame
 * - 'ad' format: SS:MMM (15 seconds countdown)
 * - 'cooldown' format: MM:SS:MMM (15 minutes countdown)
 */
const PrecisionTimerComponent = ({ targetTime, format, onComplete }: PrecisionTimerProps) => {
  const [remaining, setRemaining] = useState(() => Math.max(0, targetTime - Date.now()));
  
  const stableOnComplete = useCallback(onComplete, []);
  
  useEffect(() => {
    let animationFrameId: number;
    let completed = false;
    
    const tick = () => {
      const now = Date.now();
      const diff = targetTime - now;
      
      if (diff <= 0) {
        setRemaining(0);
        if (!completed) {
          completed = true;
          stableOnComplete();
        }
        return;
      }
      
      setRemaining(diff);
      animationFrameId = requestAnimationFrame(tick);
    };
    
    tick();
    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [targetTime, stableOnComplete]);
  
  if (format === 'ad') {
    // SS:MMM format (e.g., 14:523)
    const seconds = Math.floor(remaining / 1000);
    const ms = remaining % 1000;
    return (
      <span className="font-mono font-bold tabular-nums">
        {seconds.toString().padStart(2, '0')}:{ms.toString().padStart(3, '0')}
      </span>
    );
  } else {
    // MM:SS:MMM format (e.g., 14:59:123)
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    const ms = remaining % 1000;
    return (
      <span className="font-mono font-bold tabular-nums">
        {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}:{ms.toString().padStart(3, '0')}
      </span>
    );
  }
};

export const PrecisionTimer = memo(PrecisionTimerComponent);
