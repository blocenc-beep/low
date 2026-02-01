import { useNavigate } from "react-router-dom";
import { LogIn, Sparkles } from "lucide-react";

interface LoginPromptBannerProps {
  variant?: "compact" | "full";
  className?: string;
}

export const LoginPromptBanner = ({ variant = "compact", className = "" }: LoginPromptBannerProps) => {
  const navigate = useNavigate();

  if (variant === "full") {
    return (
      <div className={`mx-4 mt-3 bg-gradient-to-r from-primary/20 via-primary/15 to-primary/10 border border-primary/30 rounded-xl p-4 ${className}`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1">
            <div className="text-sm font-semibold text-foreground">Join Nexus Today</div>
            <div className="text-[10px] text-muted-foreground">Trade, earn rewards & win prizes</div>
          </div>
          <button 
            onClick={() => navigate('/auth')}
            className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2 rounded-full text-xs font-semibold shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all"
          >
            <LogIn className="w-3.5 h-3.5" />
            Login
          </button>
        </div>
      </div>
    );
  }

  // Compact variant - inline button style matching HomePage
  return (
    <button 
      onClick={() => navigate('/auth')}
      className={`bg-primary text-primary-foreground px-4 py-2 rounded-full text-xs font-semibold shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-shadow ${className}`}
    >
      Login
    </button>
  );
};
