import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight } from "lucide-react";
import cuteRobotYellow from "@/assets/yellow-robot.png";

// Reduced stars for better performance
const generateStars = (count: number) => {
  return [...Array(count)].map((_, i) => ({
    id: i,
    size: Math.random() * 2 + 0.5,
    left: Math.random() * 100,
    top: Math.random() * 100,
    brightness: Math.random(),
  }));
};

// Static stars - no animation for performance
const stars = generateStars(80);
const bigStars = generateStars(15).map(s => ({ ...s, size: s.size * 2 + 1 }));

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [robotClicks, setRobotClicks] = useState(0);
  const navigate = useNavigate();

  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/@.*$/, "").replace(/\s/g, "");
    setEmailPrefix(value);
  };

  const handleRobotClick = () => {
    setRobotClicks(prev => prev + 1);
    const messages = [
      "Hey! I'm your trading buddy! 🤖",
      "Ready to make some profits? 💰",
      "Let's go to the moon! 🚀",
      "Beep boop! Trade smart! 🎯",
      "You're gonna be rich! 💎",
    ];
    toast.success(messages[robotClicks % messages.length]);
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
      {/* Optimized Black Galaxy Background */}
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-black" />
        
        {/* Subtle gradient - static */}
        <div 
          className="absolute inset-0 opacity-30"
          style={{
            background: "radial-gradient(ellipse 80% 50% at 50% 20%, rgba(30, 20, 50, 0.8) 0%, transparent 50%)",
          }}
        />

        {/* Static small stars - no animation */}
        {stars.map((star) => (
          <div
            key={`star-${star.id}`}
            className="absolute rounded-full bg-white"
            style={{
              width: star.size + "px",
              height: star.size + "px",
              left: star.left + "%",
              top: star.top + "%",
              opacity: star.brightness * 0.6 + 0.15,
            }}
          />
        ))}

        {/* Bigger stars with subtle glow - static */}
        {bigStars.map((star) => (
          <div
            key={`big-${star.id}`}
            className="absolute rounded-full bg-white"
            style={{
              width: star.size + "px",
              height: star.size + "px",
              left: star.left + "%",
              top: star.top + "%",
              opacity: star.brightness * 0.5 + 0.3,
              boxShadow: `0 0 ${star.size}px rgba(255, 255, 255, 0.3)`,
            }}
          />
        ))}

        {/* Simple nebula hints - static */}
        <div 
          className="absolute top-1/4 -left-20 w-60 h-60 rounded-full opacity-10 blur-3xl"
          style={{ background: "rgba(80, 40, 120, 0.5)" }}
        />
        <div 
          className="absolute bottom-1/4 -right-20 w-72 h-72 rounded-full opacity-10 blur-3xl"
          style={{ background: "rgba(40, 60, 100, 0.5)" }}
        />
      </div>

      {/* Minimal keyframes - only for robot */}
      <style>{`
        @keyframes robotFloat {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-6px) scale(1.02); }
        }
      `}</style>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Clickable Yellow Robot */}
        <button 
          onClick={handleRobotClick}
          className="mb-5 relative cursor-pointer focus:outline-none active:scale-95 transition-transform"
          style={{ animation: "robotFloat 3s ease-in-out infinite" }}
          aria-label="Click the robot"
        >
          {/* Glow effect */}
          <div 
            className="absolute inset-0 rounded-full blur-xl opacity-40"
            style={{
              background: "radial-gradient(circle, rgba(251, 191, 36, 0.6) 0%, transparent 70%)",
              transform: "scale(1.4)",
            }}
          />
          <img 
            src={cuteRobotYellow} 
            alt="Cute Robot - Click me!" 
            className="w-28 h-28 object-contain relative z-10 hover:drop-shadow-[0_0_20px_rgba(251,191,36,0.6)] transition-all"
          />
        </button>

        {/* Header */}
        <div className="text-center mb-5">
          <h1 className="text-2xl font-bold text-white tracking-tight mb-1">
            Nexus Trade
          </h1>
          <p className="text-xs text-white/40">
            Your gateway to smart trading
          </p>
        </div>

        {/* Login Card */}
        <div className="w-full bg-white/[0.03] backdrop-blur-xl border border-white/[0.06] rounded-2xl p-5 shadow-2xl">
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Email Input - Real visible input with suffix */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium text-white/40 uppercase tracking-widest">
                Email
              </label>
              <div className="relative bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden focus-within:border-amber-500/40 focus-within:ring-1 focus-within:ring-amber-500/20 transition-all">
                <div className="flex items-center h-12">
                  {/* Real input - visible and clickable */}
                  <input
                    type="text"
                    value={emailPrefix}
                    onChange={handleEmailChange}
                    placeholder="username"
                    className="flex-1 h-full pl-4 pr-1 bg-transparent text-white text-base placeholder:text-white/20 focus:outline-none"
                    required
                    autoComplete="username"
                  />
                  {/* Gmail suffix - always visible, non-editable */}
                  <span className="pr-4 text-base text-white/25 select-none pointer-events-none">
                    @gmail.com
                  </span>
                </div>
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium text-white/40 uppercase tracking-widest">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/25" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-11 pr-4 h-12 bg-white/[0.03] border border-white/[0.08] rounded-xl text-white text-base placeholder:text-white/20 focus:border-amber-500/40 focus:ring-1 focus:ring-amber-500/20 transition-all outline-none"
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Submit Button */}
            <Button 
              type="submit" 
              className="w-full h-12 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black font-bold rounded-xl shadow-lg shadow-amber-500/20 transition-all duration-200 text-sm"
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
            <div className="flex-1 h-px bg-white/[0.06]" />
            <span className="text-[9px] text-white/25 uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-white/[0.06]" />
          </div>

          {/* Info */}
          <p className="text-[11px] text-white/30 text-center">
            New users will be automatically registered
          </p>
        </div>

        {/* Footer */}
        <div className="mt-5 text-center">
          <p className="text-[9px] text-white/20">
            By continuing, you agree to our{" "}
            <span className="text-white/30 cursor-pointer hover:text-white/50 transition-colors">Terms</span>
            {" "}&{" "}
            <span className="text-white/30 cursor-pointer hover:text-white/50 transition-colors">Privacy</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
