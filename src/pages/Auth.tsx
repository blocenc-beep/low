import { useState, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight, Sparkles } from "lucide-react";
import { AnimatedRobot } from "@/components/AnimatedRobot";

// Generate stars once outside component to prevent re-renders
const generateStars = (count: number) => {
  return [...Array(count)].map((_, i) => ({
    id: i,
    width: Math.random() * 3 + 0.5,
    left: Math.random() * 100,
    top: Math.random() * 100,
    delay: Math.random() * 5,
    duration: Math.random() * 3 + 2,
    opacity: Math.random() * 0.8 + 0.2,
  }));
};

const generateShootingStars = () => {
  return [...Array(5)].map((_, i) => ({
    id: i,
    startX: Math.random() * 60 + 5,
    startY: Math.random() * 40,
    delay: i * 3 + Math.random() * 2,
  }));
};

const stars = generateStars(150);
const shootingStars = generateShootingStars();

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  // Full email with @gmail.com suffix
  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Remove any @ or domain the user might type
    const value = e.target.value.replace(/@.*$/, "").replace(/\s/g, "");
    setEmailPrefix(value);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailPrefix) {
      toast.error("Please enter your email");
      return;
    }
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message.includes("Invalid login credentials")) {
          const { error: signUpError } = await supabase.auth.signUp({
            email,
            password,
            options: {
              emailRedirectTo: `${window.location.origin}/`,
            },
          });

          if (signUpError) {
            toast.error(signUpError.message);
          } else {
            toast.success("Account created! Logging you in...");
            navigate("/");
          }
        } else {
          toast.error(error.message);
        }
      } else if (data.user) {
        toast.success("Logged in successfully!");
        navigate("/");
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050510] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Enhanced Galaxy Background */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Deep space gradient with purple/blue hues */}
        <div className="absolute inset-0 bg-gradient-to-b from-purple-950/60 via-indigo-950/40 via-50% to-[#050510]" />
        
        {/* Milky way band - diagonal glow */}
        <div 
          className="absolute inset-0 opacity-30"
          style={{
            background: "linear-gradient(135deg, transparent 20%, rgba(139, 92, 246, 0.15) 35%, rgba(99, 102, 241, 0.2) 50%, rgba(139, 92, 246, 0.15) 65%, transparent 80%)",
          }}
        />
        
        {/* Central galaxy glow */}
        <div 
          className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[400px] opacity-40"
          style={{
            background: "radial-gradient(ellipse, rgba(139, 92, 246, 0.3) 0%, rgba(99, 102, 241, 0.15) 40%, transparent 70%)",
            filter: "blur(40px)",
          }}
        />
        
        {/* Static Stars */}
        {stars.map((star) => (
          <div
            key={star.id}
            className="absolute rounded-full"
            style={{
              width: star.width + "px",
              height: star.width + "px",
              left: star.left + "%",
              top: star.top + "%",
              opacity: star.opacity,
              background: star.width > 2 
                ? "radial-gradient(circle, white 0%, rgba(200, 200, 255, 0.8) 50%, transparent 100%)"
                : "white",
              boxShadow: star.width > 2 ? "0 0 6px 2px rgba(255, 255, 255, 0.3)" : "none",
              animation: `twinkle ${star.duration}s ease-in-out ${star.delay}s infinite`,
            }}
          />
        ))}

        {/* Shooting Stars */}
        {shootingStars.map((star) => (
          <div
            key={star.id}
            className="absolute w-1 h-1 bg-white rounded-full"
            style={{
              left: star.startX + "%",
              top: star.startY + "%",
              boxShadow: "0 0 8px 3px rgba(255,255,255,0.7), -20px 0 20px rgba(139, 92, 246, 0.5)",
              animation: `shootingStar 4s linear ${star.delay}s infinite`,
            }}
          />
        ))}
        
        {/* Nebula clouds - Purple/Blue themed */}
        <div className="absolute -top-40 -left-40 w-[600px] h-[600px] bg-purple-600/20 rounded-full blur-[150px] animate-pulse" style={{ animationDuration: "8s" }} />
        <div className="absolute top-1/3 -right-40 w-[500px] h-[500px] bg-indigo-500/15 rounded-full blur-[120px] animate-pulse" style={{ animationDuration: "10s" }} />
        <div className="absolute -bottom-40 left-1/4 w-[550px] h-[550px] bg-violet-500/15 rounded-full blur-[130px] animate-pulse" style={{ animationDuration: "12s" }} />
        <div className="absolute bottom-1/4 right-1/3 w-[350px] h-[350px] bg-fuchsia-500/10 rounded-full blur-[100px] animate-pulse" style={{ animationDuration: "9s" }} />
        <div className="absolute top-1/2 left-1/3 w-[300px] h-[300px] bg-cyan-500/10 rounded-full blur-[80px] animate-pulse" style={{ animationDuration: "11s" }} />
        
        {/* Star clusters */}
        <div className="absolute top-16 right-16 w-40 h-40">
          {[...Array(12)].map((_, i) => (
            <div
              key={i}
              className="absolute w-1 h-1 bg-white rounded-full"
              style={{
                left: 50 + Math.cos(i * 0.5) * (20 + i * 2) + "%",
                top: 50 + Math.sin(i * 0.5) * (20 + i * 2) + "%",
                opacity: 0.9 - i * 0.05,
                animation: `twinkle ${1 + i * 0.15}s ease-in-out infinite`,
              }}
            />
          ))}
        </div>
        
        <div className="absolute bottom-24 left-12 w-32 h-32">
          {[...Array(8)].map((_, i) => (
            <div
              key={i}
              className="absolute w-0.5 h-0.5 bg-purple-200 rounded-full"
              style={{
                left: 40 + Math.cos(i * 0.8) * 25 + "%",
                top: 40 + Math.sin(i * 0.8) * 25 + "%",
                opacity: 0.8,
                animation: `twinkle ${1.5 + i * 0.2}s ease-in-out ${i * 0.1}s infinite`,
              }}
            />
          ))}
        </div>
      </div>

      {/* CSS Keyframes */}
      <style>{`
        @keyframes twinkle {
          0%, 100% { opacity: 0.3; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.3); }
        }
        @keyframes shootingStar {
          0% { transform: translate(0, 0) rotate(45deg); opacity: 1; }
          70% { opacity: 1; }
          100% { transform: translate(350px, 350px) rotate(45deg); opacity: 0; }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0px) rotate(-2deg); }
          50% { transform: translateY(-12px) rotate(2deg); }
        }
        @keyframes glow {
          0%, 100% { filter: drop-shadow(0 0 20px rgba(251, 191, 36, 0.4)); }
          50% { filter: drop-shadow(0 0 35px rgba(251, 191, 36, 0.7)); }
        }
        @keyframes pulse-ring {
          0% { transform: scale(0.8); opacity: 0.8; }
          50% { transform: scale(1.1); opacity: 0.4; }
          100% { transform: scale(0.8); opacity: 0.8; }
        }
      `}</style>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Animated Robot with enhanced glow */}
        <div 
          className="mb-6 relative"
          style={{ animation: "float 4s ease-in-out infinite, glow 3s ease-in-out infinite" }}
        >
          {/* Multiple glow rings */}
          <div className="absolute inset-0 bg-amber-400/30 rounded-full blur-3xl scale-150" style={{ animation: "pulse-ring 4s ease-in-out infinite" }} />
          <div className="absolute inset-0 bg-yellow-300/20 rounded-full blur-2xl scale-125" style={{ animation: "pulse-ring 3s ease-in-out 0.5s infinite" }} />
          <AnimatedRobot size={130} />
        </div>

        {/* Header */}
        <div className="text-center mb-6 animate-fade-in">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Nexus Trade
            </h1>
            <Sparkles className="w-5 h-5 text-amber-400" />
          </div>
          <p className="text-sm text-white/50">
            Your gateway to smart trading
          </p>
        </div>

        {/* Login Card - Enhanced Glassmorphism */}
        <div className="w-full bg-white/[0.04] backdrop-blur-2xl border border-white/10 rounded-2xl p-6 shadow-2xl animate-scale-in">
          <form onSubmit={handleLogin} className="space-y-5">
            {/* Email Input with real-time @gmail.com */}
            <div className="space-y-2">
              <label className="text-[11px] font-medium text-white/50 uppercase tracking-widest">
                Email Address
              </label>
              <div 
                className={`relative bg-white/[0.04] border rounded-xl transition-all duration-300 ${
                  inputFocused ? "border-amber-500/50 ring-2 ring-amber-500/20" : "border-white/10"
                }`}
              >
                <div className="flex items-center h-14 px-4">
                  <span className="text-lg text-white font-medium">
                    {emailPrefix || <span className="text-white/25">username</span>}
                  </span>
                  <span className={`text-lg font-medium transition-colors ${emailPrefix ? "text-amber-400" : "text-white/30"}`}>
                    @gmail.com
                  </span>
                </div>
                <input
                  ref={inputRef}
                  type="text"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                  required
                  autoComplete="username"
                />
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-2">
              <label className="text-[11px] font-medium text-white/50 uppercase tracking-widest">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-12 pr-4 h-14 bg-white/[0.04] border border-white/10 rounded-xl text-white text-lg placeholder:text-white/25 focus:border-amber-500/50 focus:ring-2 focus:ring-amber-500/20 transition-all outline-none"
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Submit Button - Amber/Gold gradient */}
            <Button 
              type="submit" 
              className="w-full h-14 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 hover:from-amber-400 hover:via-yellow-400 hover:to-amber-400 text-black font-bold rounded-xl mt-3 shadow-lg shadow-amber-500/30 transition-all duration-300 text-base"
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  Signing in...
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  Continue
                  <ArrowRight className="w-5 h-5" />
                </div>
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-4 my-5">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
            <span className="text-[10px] text-white/30 uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          </div>

          {/* Info */}
          <p className="text-xs text-white/40 text-center">
            New users will be automatically registered
          </p>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-[10px] text-white/25">
            By continuing, you agree to our{" "}
            <span className="text-amber-400/60 cursor-pointer hover:text-amber-400 transition-colors">Terms of Service</span>
            {" "}and{" "}
            <span className="text-amber-400/60 cursor-pointer hover:text-amber-400 transition-colors">Privacy Policy</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
