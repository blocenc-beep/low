import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight } from "lucide-react";
import cuteRobotYellow from "@/assets/yellow-robot.png";

// Generate stars for deep space
const generateStars = (count: number) => {
  return [...Array(count)].map((_, i) => ({
    id: i,
    size: Math.random() * 2 + 0.5,
    left: Math.random() * 100,
    top: Math.random() * 100,
    delay: Math.random() * 4,
    duration: Math.random() * 2 + 1.5,
    brightness: Math.random(),
  }));
};

const stars = generateStars(200);
const bigStars = generateStars(30).map(s => ({ ...s, size: s.size * 2 + 1 }));

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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
      {/* True Black Galaxy Background */}
      <div className="absolute inset-0">
        {/* Base black */}
        <div className="absolute inset-0 bg-black" />
        
        {/* Subtle deep space gradients */}
        <div 
          className="absolute inset-0 opacity-40"
          style={{
            background: "radial-gradient(ellipse 80% 50% at 50% 20%, rgba(20, 20, 40, 0.8) 0%, transparent 50%)",
          }}
        />
        
        {/* Distant galaxy glow - very subtle */}
        <div 
          className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-1/2 opacity-20"
          style={{
            background: "radial-gradient(ellipse 100% 80% at 50% 0%, rgba(60, 40, 80, 0.5) 0%, transparent 60%)",
          }}
        />

        {/* Small twinkling stars */}
        {stars.map((star) => (
          <div
            key={`star-${star.id}`}
            className="absolute rounded-full bg-white"
            style={{
              width: star.size + "px",
              height: star.size + "px",
              left: star.left + "%",
              top: star.top + "%",
              opacity: star.brightness * 0.7 + 0.1,
              animation: `starTwinkle ${star.duration}s ease-in-out ${star.delay}s infinite`,
            }}
          />
        ))}

        {/* Bigger brighter stars with glow */}
        {bigStars.map((star) => (
          <div
            key={`big-${star.id}`}
            className="absolute rounded-full"
            style={{
              width: star.size + "px",
              height: star.size + "px",
              left: star.left + "%",
              top: star.top + "%",
              background: "radial-gradient(circle, white 0%, rgba(180, 180, 255, 0.6) 40%, transparent 70%)",
              boxShadow: `0 0 ${star.size * 2}px ${star.size / 2}px rgba(200, 200, 255, 0.3)`,
              animation: `starGlow ${star.duration + 1}s ease-in-out ${star.delay}s infinite`,
            }}
          />
        ))}

        {/* Shooting stars */}
        {[0, 1, 2].map((i) => (
          <div
            key={`shoot-${i}`}
            className="absolute w-0.5 h-0.5 bg-white rounded-full"
            style={{
              left: `${15 + i * 25}%`,
              top: `${5 + i * 10}%`,
              boxShadow: "0 0 4px 2px rgba(255,255,255,0.8), -30px 0 15px rgba(255,255,255,0.4)",
              animation: `shootingStarFast 5s linear ${i * 4 + 2}s infinite`,
            }}
          />
        ))}

        {/* Very subtle nebula hints */}
        <div 
          className="absolute top-1/4 -left-20 w-80 h-80 rounded-full opacity-10"
          style={{
            background: "radial-gradient(circle, rgba(80, 40, 120, 0.4) 0%, transparent 70%)",
            filter: "blur(60px)",
          }}
        />
        <div 
          className="absolute bottom-1/4 -right-20 w-96 h-96 rounded-full opacity-10"
          style={{
            background: "radial-gradient(circle, rgba(40, 60, 100, 0.4) 0%, transparent 70%)",
            filter: "blur(80px)",
          }}
        />
      </div>

      {/* Keyframes */}
      <style>{`
        @keyframes starTwinkle {
          0%, 100% { opacity: 0.2; }
          50% { opacity: 0.9; }
        }
        @keyframes starGlow {
          0%, 100% { opacity: 0.4; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.2); }
        }
        @keyframes shootingStarFast {
          0% { transform: translate(0, 0) rotate(45deg); opacity: 0; }
          5% { opacity: 1; }
          30% { opacity: 1; }
          50% { transform: translate(250px, 250px) rotate(45deg); opacity: 0; }
          100% { transform: translate(250px, 250px) rotate(45deg); opacity: 0; }
        }
        @keyframes robotFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        @keyframes robotGlow {
          0%, 100% { filter: drop-shadow(0 0 15px rgba(251, 191, 36, 0.4)); }
          50% { filter: drop-shadow(0 0 30px rgba(251, 191, 36, 0.7)); }
        }
      `}</style>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Cute Yellow Robot */}
        <div 
          className="mb-5 relative"
          style={{ 
            animation: "robotFloat 3s ease-in-out infinite, robotGlow 2.5s ease-in-out infinite",
          }}
        >
          {/* Glow effect behind robot */}
          <div 
            className="absolute inset-0 rounded-full blur-2xl opacity-50"
            style={{
              background: "radial-gradient(circle, rgba(251, 191, 36, 0.5) 0%, transparent 70%)",
              transform: "scale(1.5)",
            }}
          />
          <img 
            src={cuteRobotYellow} 
            alt="Cute Robot" 
            className="w-28 h-28 object-contain relative z-10"
          />
        </div>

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
            {/* Email Input - Clean real-time suffix */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium text-white/40 uppercase tracking-widest">
                Email
              </label>
              <div 
                className={`relative bg-white/[0.03] border rounded-xl overflow-hidden transition-all duration-200 ${
                  emailFocused ? "border-amber-500/40 ring-1 ring-amber-500/20" : "border-white/[0.08]"
                }`}
                onClick={() => inputRef.current?.focus()}
              >
                <div className="flex items-center h-12 px-4 cursor-text">
                  {/* User's input - visible */}
                  <span className={`text-base font-medium transition-colors ${emailPrefix ? "text-white" : "text-white/20"}`}>
                    {emailPrefix || "username"}
                  </span>
                  {/* Gmail suffix - subtle and always visible */}
                  <span className="text-base font-medium text-white/20">
                    @gmail.com
                  </span>
                </div>
                {/* Hidden input for actual typing */}
                <input
                  ref={inputRef}
                  type="text"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                  required
                  autoComplete="username"
                />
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
