import { useState, useEffect, useRef } from "react";

interface RobotFaceProps {
  size?: number;
  onClick?: () => void;
  typingText?: string;
  isTyping?: boolean;
  mood?: 'happy' | 'excited' | 'thinking' | 'surprised' | 'love' | 'neutral';
}

export const RobotFace = ({ 
  size = 100, 
  onClick, 
  typingText = "",
  isTyping = false,
  mood = 'neutral'
}: RobotFaceProps) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isTouched, setIsTouched] = useState(false);
  const [currentLetter, setCurrentLetter] = useState("");
  const [mouthOpen, setMouthOpen] = useState(false);
  const [eyeBlink, setEyeBlink] = useState(false);
  const [eyePosition, setEyePosition] = useState({ x: 0, y: 0 });
  const [showHearts, setShowHearts] = useState(false);
  const [showSparkles, setShowSparkles] = useState(false);
  const [bounceAnimation, setBounceAnimation] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Typing reaction - mouth moves and shows letter
  useEffect(() => {
    if (typingText && typingText.length > 0) {
      const lastChar = typingText.slice(-1).toUpperCase();
      setCurrentLetter(lastChar);
      setMouthOpen(true);
      setBounceAnimation(true);
      
      const timer = setTimeout(() => {
        setMouthOpen(false);
        setCurrentLetter("");
        setBounceAnimation(false);
      }, 150);
      
      return () => clearTimeout(timer);
    }
  }, [typingText]);

  // Random eye blink
  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setEyeBlink(true);
      setTimeout(() => setEyeBlink(false), 150);
    }, 3000 + Math.random() * 2000);
    
    return () => clearInterval(blinkInterval);
  }, []);

  // Eye follow mouse
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        
        const deltaX = (e.clientX - centerX) / 100;
        const deltaY = (e.clientY - centerY) / 100;
        
        setEyePosition({
          x: Math.max(-3, Math.min(3, deltaX)),
          y: Math.max(-2, Math.min(2, deltaY)),
        });
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Touch reaction
  const handleTouch = () => {
    setIsTouched(true);
    setShowHearts(true);
    setShowSparkles(true);
    
    setTimeout(() => {
      setIsTouched(false);
      setShowHearts(false);
      setShowSparkles(false);
    }, 800);
    
    onClick?.();
  };

  // Get mood-based colors
  const getMoodColor = () => {
    switch (mood) {
      case 'happy': return { primary: '#FFD700', secondary: '#FFA500', glow: 'rgba(255,215,0,0.5)' };
      case 'excited': return { primary: '#FF6B6B', secondary: '#FF8E53', glow: 'rgba(255,107,107,0.5)' };
      case 'thinking': return { primary: '#7C3AED', secondary: '#8B5CF6', glow: 'rgba(124,58,237,0.5)' };
      case 'surprised': return { primary: '#3B82F6', secondary: '#60A5FA', glow: 'rgba(59,130,246,0.5)' };
      case 'love': return { primary: '#EC4899', secondary: '#F472B6', glow: 'rgba(236,72,153,0.5)' };
      default: return { primary: '#FFD700', secondary: '#FFA500', glow: 'rgba(255,215,0,0.4)' };
    }
  };

  const colors = getMoodColor();
  const mouthHeight = mouthOpen ? size * 0.15 : size * 0.08;
  const mouthWidth = mouthOpen ? size * 0.12 : size * 0.08;

  return (
    <div
      ref={containerRef}
      onClick={handleTouch}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="cursor-pointer select-none flex justify-center items-center relative"
      style={{
        width: size + 60,
        height: size + 60,
      }}
    >
      {/* Glow effect */}
      <div 
        className="absolute rounded-full transition-all duration-500"
        style={{
          width: size * 1.3,
          height: size * 1.3,
          background: `radial-gradient(circle, ${colors.glow} 0%, transparent 70%)`,
          filter: 'blur(20px)',
          opacity: isHovered || isTouched ? 1 : 0.6,
          transform: `scale(${isTouched ? 1.4 : 1})`,
        }}
      />

      {/* Floating hearts */}
      {showHearts && (
        <>
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="absolute text-pink-400 animate-bounce"
              style={{
                fontSize: size * 0.15,
                left: `${30 + Math.random() * 40}%`,
                top: `${10 + Math.random() * 30}%`,
                animation: `float-up 0.8s ease-out forwards`,
                animationDelay: `${i * 0.1}s`,
                opacity: 0,
              }}
            >
              ❤️
            </div>
          ))}
        </>
      )}

      {/* Sparkles */}
      {showSparkles && (
        <>
          {[...Array(8)].map((_, i) => (
            <div
              key={i}
              className="absolute"
              style={{
                fontSize: size * 0.12,
                left: `${20 + Math.random() * 60}%`,
                top: `${20 + Math.random() * 60}%`,
                animation: `sparkle 0.6s ease-out forwards`,
                animationDelay: `${i * 0.05}s`,
              }}
            >
              ✨
            </div>
          ))}
        </>
      )}

      {/* Robot Face */}
      <div 
        className="relative flex flex-col justify-center items-center transition-all duration-200"
        style={{
          width: size,
          height: size,
          background: `linear-gradient(145deg, ${colors.primary} 0%, ${colors.secondary} 100%)`,
          borderRadius: size * 0.25,
          boxShadow: `
            inset -4px -4px 8px rgba(0,0,0,0.15),
            inset 4px 4px 8px rgba(255,255,255,0.2),
            0 10px 30px rgba(0,0,0,0.3),
            0 0 40px ${colors.glow}
          `,
          transform: `
            ${isHovered ? "translateY(-8px) scale(1.05)" : "translateY(0) scale(1)"}
            ${isTouched ? "scale(1.15) rotate(5deg)" : ""}
            ${bounceAnimation ? "translateY(-5px)" : ""}
          `,
        }}
      >
        {/* Antenna */}
        <div
          className="absolute transition-all duration-300"
          style={{
            width: size * 0.06,
            height: size * 0.15,
            background: `linear-gradient(to top, ${colors.secondary}, ${colors.primary})`,
            top: -size * 0.12,
            borderRadius: size * 0.03,
          }}
        >
          <div
            className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full animate-pulse"
            style={{
              width: size * 0.1,
              height: size * 0.1,
              background: isTyping ? '#FF4444' : '#44FF44',
              boxShadow: `0 0 10px ${isTyping ? '#FF4444' : '#44FF44'}`,
            }}
          />
        </div>

        {/* Cheek blush */}
        {(isHovered || isTouched) && (
          <>
            <div
              className="absolute rounded-full transition-opacity duration-300"
              style={{
                width: size * 0.15,
                height: size * 0.08,
                background: 'rgba(255,100,100,0.4)',
                left: size * 0.08,
                top: size * 0.5,
                filter: 'blur(4px)',
              }}
            />
            <div
              className="absolute rounded-full transition-opacity duration-300"
              style={{
                width: size * 0.15,
                height: size * 0.08,
                background: 'rgba(255,100,100,0.4)',
                right: size * 0.08,
                top: size * 0.5,
                filter: 'blur(4px)',
              }}
            />
          </>
        )}

        {/* Eyes container */}
        <div 
          className="flex"
          style={{ 
            gap: size * 0.18,
            marginBottom: size * 0.12,
          }}
        >
          {/* Left Eye */}
          <div 
            className="relative transition-all duration-100"
            style={{
              width: size * 0.18,
              height: eyeBlink ? size * 0.03 : size * 0.18,
              backgroundColor: "#1a1a2e",
              borderRadius: eyeBlink ? size * 0.02 : size * 0.05,
              overflow: 'hidden',
            }}
          >
            {/* Eye shine */}
            {!eyeBlink && (
              <>
                <div
                  className="absolute bg-white rounded-full"
                  style={{
                    width: size * 0.06,
                    height: size * 0.06,
                    top: size * 0.03 + eyePosition.y,
                    left: size * 0.08 + eyePosition.x,
                  }}
                />
                <div
                  className="absolute bg-white/50 rounded-full"
                  style={{
                    width: size * 0.03,
                    height: size * 0.03,
                    top: size * 0.08 + eyePosition.y,
                    left: size * 0.04 + eyePosition.x,
                  }}
                />
              </>
            )}
          </div>
          
          {/* Right Eye */}
          <div 
            className="relative transition-all duration-100"
            style={{
              width: size * 0.18,
              height: eyeBlink ? size * 0.03 : size * 0.18,
              backgroundColor: "#1a1a2e",
              borderRadius: eyeBlink ? size * 0.02 : size * 0.05,
              overflow: 'hidden',
            }}
          >
            {!eyeBlink && (
              <>
                <div
                  className="absolute bg-white rounded-full"
                  style={{
                    width: size * 0.06,
                    height: size * 0.06,
                    top: size * 0.03 + eyePosition.y,
                    left: size * 0.08 + eyePosition.x,
                  }}
                />
                <div
                  className="absolute bg-white/50 rounded-full"
                  style={{
                    width: size * 0.03,
                    height: size * 0.03,
                    top: size * 0.08 + eyePosition.y,
                    left: size * 0.04 + eyePosition.x,
                  }}
                />
              </>
            )}
          </div>
        </div>

        {/* Mouth */}
        <div 
          className="relative flex items-center justify-center transition-all duration-100"
          style={{
            width: mouthWidth,
            height: mouthHeight,
            backgroundColor: "#1a1a2e",
            borderRadius: mouthOpen ? size * 0.06 : size * 0.02,
            overflow: 'hidden',
          }}
        >
          {/* Show letter when typing */}
          {mouthOpen && currentLetter && (
            <span 
              className="text-white font-bold animate-pulse"
              style={{ fontSize: size * 0.08 }}
            >
              {currentLetter}
            </span>
          )}
          
          {/* Tongue when open */}
          {mouthOpen && !currentLetter && (
            <div
              className="absolute bottom-0 rounded-t-full"
              style={{
                width: size * 0.06,
                height: size * 0.04,
                background: '#FF6B6B',
              }}
            />
          )}
        </div>

        {/* Expression lines when excited */}
        {isTouched && (
          <>
            <div
              className="absolute"
              style={{
                width: size * 0.08,
                height: 2,
                background: '#1a1a2e',
                top: size * 0.25,
                left: -size * 0.05,
                transform: 'rotate(-20deg)',
              }}
            />
            <div
              className="absolute"
              style={{
                width: size * 0.08,
                height: 2,
                background: '#1a1a2e',
                top: size * 0.25,
                right: -size * 0.05,
                transform: 'rotate(20deg)',
              }}
            />
          </>
        )}
      </div>

      {/* Custom animations */}
      <style>{`
        @keyframes float-up {
          0% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
          100% {
            opacity: 0;
            transform: translateY(-50px) scale(0.5);
          }
        }
        
        @keyframes sparkle {
          0% {
            opacity: 1;
            transform: scale(0) rotate(0deg);
          }
          50% {
            opacity: 1;
            transform: scale(1.2) rotate(180deg);
          }
          100% {
            opacity: 0;
            transform: scale(0) rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
};
