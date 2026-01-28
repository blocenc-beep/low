import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight } from "lucide-react";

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

const stars = generateStars(80);
const bigStars = generateStars(15).map(s => ({ ...s, size: s.size * 2 + 1 }));

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [robotClicks, setRobotClicks] = useState(0);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value;
    
    // Handle paste - if user pastes full email with @gmail.com, extract prefix
    if (value.includes("@gmail.com")) {
      value = value.replace("@gmail.com", "");
    }
    // Remove any @ and everything after (for other domains)
    value = value.replace(/@.*$/, "").replace(/\s/g, "");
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
      {/* Black Galaxy Background */}
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-black" />
        
        <div 
          className="absolute inset-0 opacity-30"
          style={{
            background: "radial-gradient(ellipse 80% 50% at 50% 20%, rgba(30, 20, 50, 0.8) 0%, transparent 50%)",
          }}
        />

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

        <div 
          className="absolute top-1/4 -left-20 w-60 h-60 rounded-full opacity-10 blur-3xl"
          style={{ background: "rgba(80, 40, 120, 0.5)" }}
        />
        <div 
          className="absolute bottom-1/4 -right-20 w-72 h-72 rounded-full opacity-10 blur-3xl"
          style={{ background: "rgba(40, 60, 100, 0.5)" }}
        />
      </div>

      {/* Keyframes */}
      <style>{`
        @keyframes robotFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
      `}</style>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Robot (emoji) - Clickable */}
        <button 
          onClick={handleRobotClick}
          className="mb-5 relative cursor-pointer focus:outline-none active:scale-90 transition-transform"
          style={{ animation: "robotFloat 3s ease-in-out infinite" }}
          aria-label="Click the robot"
        >
          <div className="text-7xl select-none">🤖</div>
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
            {/* Email Input - Clickable text with subtle suffix */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium text-white/40 uppercase tracking-widest">
                Email
              </label>
              <div className="relative bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden focus-within:border-amber-500/40 focus-within:ring-1 focus-within:ring-amber-500/20 transition-all">
                <div
                  className="flex items-center h-12 px-4"
                  onClick={() => emailInputRef.current?.focus()}
                  role="presentation"
                >
                  {/* Real input - fully functional */}
                  <input
                    type="text"
                    value={emailPrefix}
                    onChange={handleEmailChange}
                    placeholder="username"
                    ref={emailInputRef}
                    className="h-full bg-transparent text-white text-base placeholder:text-white/20 focus:outline-none min-w-0"
                    style={{ width: `${Math.max(10, (emailPrefix?.length ?? 0) + 1)}ch` }}
                    required
                    autoComplete="username"
                    spellCheck={false}
                  />
                  {/* Gmail suffix - always visible */}
                  <span className="text-base text-white/40 select-none pointer-events-none whitespace-nowrap">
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
