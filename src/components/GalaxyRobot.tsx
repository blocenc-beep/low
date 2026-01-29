import { useState, useEffect } from "react";

interface GalaxyRobotProps {
  size?: number;
  onClick?: () => void;
  mood?: 'neutral' | 'happy' | 'excited' | 'thinking' | 'surprised' | 'love';
  isTyping?: boolean;
}

export const GalaxyRobot = ({ 
  size = 120, 
  onClick,
  mood = 'neutral',
  isTyping = false,
}: GalaxyRobotProps) => {
  const [isHovered, setIsHovered] = useState(false);
  const [blink, setBlink] = useState(false);
  const [pulsePhase, setPulsePhase] = useState(0);

  // Blinking effect
  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 150);
    }, 3000 + Math.random() * 2000);
    return () => clearInterval(blinkInterval);
  }, []);

  // Pulse animation for glow
  useEffect(() => {
    const pulseInterval = setInterval(() => {
      setPulsePhase(prev => (prev + 1) % 360);
    }, 50);
    return () => clearInterval(pulseInterval);
  }, []);

  const getEyeStyle = () => {
    if (blink) return { scaleY: 0.1 };
    switch (mood) {
      case 'happy': return { scaleY: 0.7, borderRadius: '50%' };
      case 'excited': return { scaleY: 1.2, scale: 1.1 };
      case 'thinking': return { scaleY: 0.6, translateY: -2 };
      case 'surprised': return { scaleY: 1.4, scale: 1.2 };
      case 'love': return { scaleY: 0.8, borderRadius: '50%' };
      default: return { scaleY: 1 };
    }
  };

  const getMouthStyle = () => {
    switch (mood) {
      case 'happy': return { width: size * 0.25, height: size * 0.08, borderRadius: '0 0 50% 50%' };
      case 'excited': return { width: size * 0.3, height: size * 0.12, borderRadius: '0 0 50% 50%' };
      case 'thinking': return { width: size * 0.15, height: size * 0.06, borderRadius: '50%', translateX: 5 };
      case 'surprised': return { width: size * 0.12, height: size * 0.15, borderRadius: '50%' };
      case 'love': return { width: size * 0.2, height: size * 0.06, borderRadius: '0 0 50% 50%' };
      default: return { width: size * 0.08, height: size * 0.06, borderRadius: size * 0.02 };
    }
  };

  const eyeStyle = getEyeStyle();
  const mouthStyle = getMouthStyle();
  const glowIntensity = Math.sin(pulsePhase * Math.PI / 180) * 0.3 + 0.7;

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="cursor-pointer select-none relative"
      style={{ padding: 24 }}
    >
      {/* Outer glow ring */}
      <div
        className="absolute inset-0 rounded-full"
        style={{
          background: `radial-gradient(circle, rgba(139,92,246,${0.3 * glowIntensity}) 0%, rgba(59,130,246,${0.2 * glowIntensity}) 40%, transparent 70%)`,
          filter: 'blur(20px)',
          transform: `scale(${isHovered ? 1.2 : 1})`,
          transition: 'transform 0.3s ease-out',
        }}
      />

      {/* Orbiting particles */}
      {[...Array(6)].map((_, i) => (
        <div
          key={i}
          className="absolute"
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: i % 2 === 0 ? '#a78bfa' : '#60a5fa',
            left: '50%',
            top: '50%',
            transform: `rotate(${(pulsePhase * 2 + i * 60) % 360}deg) translateX(${size * 0.65}px)`,
            opacity: 0.7,
            boxShadow: `0 0 10px ${i % 2 === 0 ? '#a78bfa' : '#60a5fa'}`,
          }}
        />
      ))}

      {/* Robot Body */}
      <div 
        className="relative flex flex-col justify-center items-center transition-all duration-300 ease-out"
        style={{
          width: size,
          height: size,
          transform: isHovered ? 'translateY(-8px) scale(1.05)' : 'translateY(0) scale(1)',
        }}
      >
        {/* Robot head background with galaxy gradient */}
        <div
          className="absolute inset-0 rounded-3xl"
          style={{
            background: `
              linear-gradient(135deg, 
                rgba(139,92,246,0.9) 0%, 
                rgba(99,102,241,0.85) 25%,
                rgba(59,130,246,0.9) 50%,
                rgba(139,92,246,0.85) 75%,
                rgba(236,72,153,0.9) 100%
              )
            `,
            backgroundSize: '400% 400%',
            animation: 'galaxy-gradient 8s ease infinite',
            boxShadow: `
              0 10px 40px rgba(139,92,246,0.4),
              0 0 60px rgba(99,102,241,${0.3 * glowIntensity}),
              inset 0 2px 0 rgba(255,255,255,0.3),
              inset 0 -2px 0 rgba(0,0,0,0.2)
            `,
          }}
        />

        {/* Helmet visor effect */}
        <div
          className="absolute rounded-2xl"
          style={{
            top: size * 0.15,
            left: size * 0.12,
            right: size * 0.12,
            bottom: size * 0.35,
            background: 'linear-gradient(180deg, rgba(15,23,42,0.95) 0%, rgba(30,41,59,0.9) 100%)',
            borderRadius: size * 0.15,
            boxShadow: `
              inset 0 2px 10px rgba(0,0,0,0.5),
              inset 0 -1px 0 rgba(255,255,255,0.1),
              0 4px 15px rgba(0,0,0,0.3)
            `,
            border: '2px solid rgba(139,92,246,0.3)',
          }}
        />

        {/* Eyes Container */}
        <div 
          className="relative flex items-center justify-center z-10"
          style={{ 
            gap: size * 0.15,
            marginTop: -size * 0.08,
          }}
        >
          {/* Left Eye */}
          <div 
            className="relative transition-all duration-200"
            style={{
              width: size * 0.18,
              height: size * 0.18,
              backgroundColor: mood === 'love' ? '#ec4899' : '#60a5fa',
              borderRadius: mood === 'love' ? '50% 50% 50% 0' : '50%',
              transform: `
                scaleY(${eyeStyle.scaleY || 1}) 
                scale(${(eyeStyle as any).scale || 1})
                translateY(${(eyeStyle as any).translateY || 0}px)
                ${mood === 'love' ? 'rotate(-45deg)' : ''}
              `,
              boxShadow: `
                0 0 20px ${mood === 'love' ? '#ec4899' : '#60a5fa'},
                0 0 40px ${mood === 'love' ? 'rgba(236,72,153,0.5)' : 'rgba(96,165,250,0.5)'},
                inset 0 -2px 4px rgba(0,0,0,0.3)
              `,
            }}
          >
            {/* Eye highlight */}
            <div
              className="absolute"
              style={{
                width: size * 0.06,
                height: size * 0.06,
                backgroundColor: '#fff',
                borderRadius: '50%',
                top: '20%',
                left: '25%',
                opacity: 0.8,
              }}
            />
            {/* Pupil */}
            {!blink && mood !== 'love' && (
              <div
                className="absolute"
                style={{
                  width: size * 0.08,
                  height: size * 0.08,
                  backgroundColor: '#1e293b',
                  borderRadius: '50%',
                  top: '35%',
                  left: '35%',
                }}
              />
            )}
          </div>
          
          {/* Right Eye */}
          <div 
            className="relative transition-all duration-200"
            style={{
              width: size * 0.18,
              height: size * 0.18,
              backgroundColor: mood === 'love' ? '#ec4899' : '#a78bfa',
              borderRadius: mood === 'love' ? '50% 50% 0 50%' : '50%',
              transform: `
                scaleY(${eyeStyle.scaleY || 1}) 
                scale(${(eyeStyle as any).scale || 1})
                translateY(${(eyeStyle as any).translateY || 0}px)
                ${mood === 'love' ? 'rotate(45deg)' : ''}
              `,
              boxShadow: `
                0 0 20px ${mood === 'love' ? '#ec4899' : '#a78bfa'},
                0 0 40px ${mood === 'love' ? 'rgba(236,72,153,0.5)' : 'rgba(167,139,250,0.5)'},
                inset 0 -2px 4px rgba(0,0,0,0.3)
              `,
            }}
          >
            {/* Eye highlight */}
            <div
              className="absolute"
              style={{
                width: size * 0.06,
                height: size * 0.06,
                backgroundColor: '#fff',
                borderRadius: '50%',
                top: '20%',
                left: '25%',
                opacity: 0.8,
              }}
            />
            {/* Pupil */}
            {!blink && mood !== 'love' && (
              <div
                className="absolute"
                style={{
                  width: size * 0.08,
                  height: size * 0.08,
                  backgroundColor: '#1e293b',
                  borderRadius: '50%',
                  top: '35%',
                  left: '35%',
                }}
              />
            )}
          </div>
        </div>

        {/* Blush marks for love/happy mood */}
        {(mood === 'love' || mood === 'happy' || mood === 'excited') && (
          <>
            <div
              className="absolute"
              style={{
                width: size * 0.12,
                height: size * 0.06,
                background: 'rgba(236,72,153,0.4)',
                borderRadius: '50%',
                left: size * 0.08,
                top: size * 0.45,
                filter: 'blur(3px)',
              }}
            />
            <div
              className="absolute"
              style={{
                width: size * 0.12,
                height: size * 0.06,
                background: 'rgba(236,72,153,0.4)',
                borderRadius: '50%',
                right: size * 0.08,
                top: size * 0.45,
                filter: 'blur(3px)',
              }}
            />
          </>
        )}

        {/* Mouth */}
        <div 
          className="relative z-10 transition-all duration-200"
          style={{
            width: mouthStyle.width,
            height: mouthStyle.height,
            backgroundColor: '#1e293b',
            borderRadius: mouthStyle.borderRadius,
            marginTop: size * 0.08,
            transform: `translateX(${(mouthStyle as any).translateX || 0}px)`,
            boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.5)',
          }}
        >
          {/* Mouth highlight for happy states */}
          {(mood === 'happy' || mood === 'excited' || mood === 'love') && (
            <div
              className="absolute"
              style={{
                bottom: 2,
                left: '20%',
                right: '20%',
                height: 2,
                background: 'rgba(255,255,255,0.2)',
                borderRadius: 2,
              }}
            />
          )}
        </div>

        {/* Antenna */}
        <div
          className="absolute"
          style={{
            width: 4,
            height: size * 0.15,
            background: 'linear-gradient(180deg, #a78bfa 0%, #7c3aed 100%)',
            top: -size * 0.12,
            left: '50%',
            transform: 'translateX(-50%)',
            borderRadius: 2,
          }}
        >
          <div
            className="absolute -top-2 left-1/2 -translate-x-1/2"
            style={{
              width: 12,
              height: 12,
              borderRadius: '50%',
              background: mood === 'love' ? '#ec4899' : '#60a5fa',
              boxShadow: `0 0 15px ${mood === 'love' ? '#ec4899' : '#60a5fa'}, 0 0 30px ${mood === 'love' ? 'rgba(236,72,153,0.5)' : 'rgba(96,165,250,0.5)'}`,
              animation: 'antenna-pulse 1.5s ease-in-out infinite',
            }}
          />
        </div>

        {/* Side lights */}
        <div
          className="absolute"
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: isTyping ? '#22c55e' : '#60a5fa',
            left: -4,
            top: '50%',
            transform: 'translateY(-50%)',
            boxShadow: `0 0 10px ${isTyping ? '#22c55e' : '#60a5fa'}`,
            animation: isTyping ? 'typing-blink 0.3s ease-in-out infinite' : 'none',
          }}
        />
        <div
          className="absolute"
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: isTyping ? '#22c55e' : '#a78bfa',
            right: -4,
            top: '50%',
            transform: 'translateY(-50%)',
            boxShadow: `0 0 10px ${isTyping ? '#22c55e' : '#a78bfa'}`,
            animation: isTyping ? 'typing-blink 0.3s ease-in-out infinite 0.15s' : 'none',
          }}
        />
      </div>

      {/* Sparkle effects on hover */}
      {isHovered && (
        <>
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="absolute"
              style={{
                width: 4,
                height: 4,
                background: '#fff',
                borderRadius: '50%',
                left: `${30 + Math.random() * 40}%`,
                top: `${20 + Math.random() * 60}%`,
                animation: `sparkle 0.6s ease-out forwards`,
                animationDelay: `${i * 0.1}s`,
              }}
            />
          ))}
        </>
      )}

      <style>{`
        @keyframes galaxy-gradient {
          0%, 100% { background-position: 0% 50%; }
          25% { background-position: 100% 50%; }
          50% { background-position: 100% 100%; }
          75% { background-position: 0% 100%; }
        }
        
        @keyframes antenna-pulse {
          0%, 100% { transform: translateX(-50%) scale(1); opacity: 1; }
          50% { transform: translateX(-50%) scale(1.3); opacity: 0.8; }
        }
        
        @keyframes typing-blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
        
        @keyframes sparkle {
          0% { transform: scale(0) rotate(0deg); opacity: 1; }
          100% { transform: scale(2) rotate(180deg); opacity: 0; }
        }
      `}</style>
    </div>
  );
};
