import "./cube-loader.css";

interface CubeLoaderProps {
  size?: number;
  className?: string;
}

export const CubeLoader = ({ size = 45, className = "" }: CubeLoaderProps) => {
  return (
    <div 
      className={`cube-loader-container ${className}`}
      style={{ "--uib-size": `${size}px` } as React.CSSProperties}
    >
      <div className="cube cube--green"><div className="cube__inner"></div></div>
      <div className="cube cube--red"><div className="cube__inner"></div></div>
      <div className="cube cube--green"><div className="cube__inner"></div></div>
    </div>
  );
};
