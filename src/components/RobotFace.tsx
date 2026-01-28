import { useState } from "react";

interface RobotFaceProps {
  size?: number;
  onClick?: () => void;
}

export const RobotFace = ({ 
  size = 100, 
  onClick, 
}: RobotFaceProps) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="cursor-pointer select-none flex justify-center items-center"
      style={{
        padding: 20,
      }}
    >
      {/* Robot Face - Simple Square */}
      <div 
        className="relative flex flex-col justify-center items-center transition-transform duration-300 ease-out"
        style={{
          width: size,
          height: size,
          backgroundColor: '#FFD700',
          borderRadius: size * 0.2,
          boxShadow: 'inset -5px -5px 0px rgba(0,0,0,0.1)',
          transform: isHovered ? 'translateY(-5px)' : 'translateY(0)',
        }}
      >
        {/* Eyes Container */}
        <div 
          className="flex"
          style={{ 
            gap: size * 0.2,
            marginBottom: size * 0.15,
          }}
        >
          {/* Left Eye - Simple Square */}
          <div 
            style={{
              width: size * 0.15,
              height: size * 0.15,
              backgroundColor: '#222',
              borderRadius: size * 0.04,
            }}
          />
          
          {/* Right Eye - Simple Square */}
          <div 
            style={{
              width: size * 0.15,
              height: size * 0.15,
              backgroundColor: '#222',
              borderRadius: size * 0.04,
            }}
          />
        </div>

        {/* Mouth - Small Square */}
        <div 
          style={{
            width: size * 0.08,
            height: size * 0.08,
            backgroundColor: '#222',
            borderRadius: size * 0.02,
          }}
        />
      </div>
    </div>
  );
};
