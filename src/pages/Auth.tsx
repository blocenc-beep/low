import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, ArrowRight } from "lucide-react";
import { AnimatedRobot } from "@/components/AnimatedRobot";

// Generate stars once outside component to prevent re-renders
const generateStars = (count: number) => {
  return [...Array(count)].map((_, i) => ({
    id: i,
    width: Math.random() * 2.5 + 0.5,
    left: Math.random() * 100,
    top: Math.random() * 100,
    delay: Math.random() * 5,
    duration: Math.random() * 3 + 2,
    opacity: Math.random() * 0.7 + 0.3,
  }));
};

const generateShootingStars = () => {
  return [...Array(3)].map((_, i) => ({
    id: i,
    startX: Math.random() * 50 + 10,
    startY: Math.random() * 30,
    delay: i * 4 + Math.random() * 2,
  }));
};

const stars = generateStars(120);
const shootingStars = generateShootingStars();

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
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
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Enhanced Galaxy Background */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Deep space gradient */}
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-950/50 via-purple-950/30 via-50% to-black" />
        
        {/* Milky way band */}
        <div 
          className="absolute inset-0 opacity-20"
          style={{
            background: "linear-gradient(135deg, transparent 30%, rgba(147, 51, 234, 0.15) 45%, rgba(99, 102, 241, 0.1) 50%, rgba(147, 51, 234, 0.15) 55%, transparent 70%)",
          }}
        />
        
        {/* Static Stars */}
        {stars.map((star) => (
          <div
            key={star.id}
            className="absolute rounded-full bg-white"
            style={{
              width: star.width + "px",
              height: star.width + "px",
              left: star.left + "%",
              top: star.top + "%",
              opacity: star.opacity,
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
              boxShadow: "0 0 6px 2px rgba(255,255,255,0.6)",
              animation: `shootingStar 3s linear ${star.delay}s infinite`,
            }}
          />
        ))}
        
        {/* Nebula clouds */}
        <div className="absolute -top-20 -left-20 w-[500px] h-[500px] bg-purple-600/25 rounded-full blur-[120px] animate-pulse" style={{ animationDuration: "8s" }} />
        <div className="absolute top-1/4 -right-20 w-[400px] h-[400px] bg-blue-600/20 rounded-full blur-[100px] animate-pulse" style={{ animationDuration: "10s" }} />
        <div className="absolute -bottom-20 left-1/4 w-[450px] h-[450px] bg-indigo-500/15 rounded-full blur-[110px] animate-pulse" style={{ animationDuration: "12s" }} />
        <div className="absolute bottom-1/3 right-1/4 w-[300px] h-[300px] bg-pink-500/10 rounded-full blur-[80px] animate-pulse" style={{ animationDuration: "9s" }} />
        
        {/* Star cluster */}
        <div className="absolute top-20 right-20 w-32 h-32">
          {[...Array(8)].map((_, i) => (
            <div
              key={i}
              className="absolute w-1 h-1 bg-white rounded-full"
              style={{
                left: 40 + Math.cos(i * 0.8) * 30 + "%",
                top: 40 + Math.sin(i * 0.8) * 30 + "%",
                opacity: 0.8,
                animation: `twinkle ${1 + i * 0.2}s ease-in-out infinite`,
              }}
            />
          ))}
        </div>
      </div>

      {/* CSS Keyframes */}
      <style>{`
        @keyframes twinkle {
          0%, 100% { opacity: 0.3; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.2); }
        }
        @keyframes shootingStar {
          0% { transform: translate(0, 0) rotate(45deg); opacity: 1; }
          70% { opacity: 1; }
          100% { transform: translate(300px, 300px) rotate(45deg); opacity: 0; }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
      `}</style>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Animated Robot */}
        <div 
          className="mb-4 relative"
          style={{ animation: "float 3s ease-in-out infinite" }}
        >
          {/* Glow effect behind robot */}
          <div className="absolute inset-0 bg-amber-400/20 rounded-full blur-3xl scale-110" />
          <AnimatedRobot size={110} />
        </div>

        {/* Header */}
        <div className="text-center mb-6 animate-fade-in">
          <h1 className="text-2xl font-bold text-white mb-1 tracking-tight">
            Nexus Trade
          </h1>
          <p className="text-sm text-white/60">
            Your gateway to smart trading
          </p>
        </div>

        {/* Login Card - Glassmorphism */}
        <div className="w-full bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-5 shadow-2xl animate-scale-in">
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Email Input with @gmail.com suffix */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium text-white/50 uppercase tracking-widest">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                <Input
                  type="text"
                  placeholder="username"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  className="pl-10 pr-24 h-11 bg-white/5 border-white/10 rounded-xl text-white placeholder:text-white/30 focus:border-amber-500/50 focus:ring-amber-500/20"
                  required
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-white/50 pointer-events-none">
                  @gmail.com
                </span>
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium text-white/50 uppercase tracking-widest">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 h-11 bg-white/5 border-white/10 rounded-xl text-white placeholder:text-white/30 focus:border-amber-500/50 focus:ring-amber-500/20"
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Submit Button - Amber gradient */}
            <Button 
              type="submit" 
              className="w-full h-11 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-bold rounded-xl mt-2 shadow-lg shadow-amber-500/25 transition-all duration-300"
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  Signing in...
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </div>
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-[10px] text-white/40 uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          {/* Info */}
          <p className="text-[11px] text-white/40 text-center">
            New users will be automatically registered
          </p>
        </div>

        {/* Footer */}
        <div className="mt-5 text-center">
          <p className="text-[10px] text-white/30">
            By continuing, you agree to our{" "}
            <span className="text-amber-400/70 cursor-pointer hover:text-amber-400 transition-colors">Terms of Service</span>
            {" "}and{" "}
            <span className="text-amber-400/70 cursor-pointer hover:text-amber-400 transition-colors">Privacy Policy</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
