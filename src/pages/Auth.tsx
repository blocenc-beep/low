import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight } from "lucide-react";
import yellowRobot from "@/assets/yellow-robot.png";

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [robotClicks, setRobotClicks] = useState(0);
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
    <div className="min-h-screen bg-gradient-to-b from-gray-900 via-black to-gray-900 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-yellow-500/10 rounded-full blur-3xl" />
      </div>

      {/* Keyframes */}
      <style>{`
        @keyframes robotFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }
        @keyframes glow {
          0%, 100% { box-shadow: 0 0 20px rgba(251, 191, 36, 0.3); }
          50% { box-shadow: 0 0 40px rgba(251, 191, 36, 0.5); }
        }
      `}</style>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Yellow Robot - Clickable */}
        <button 
          onClick={handleRobotClick}
          className="mb-6 relative cursor-pointer focus:outline-none active:scale-90 transition-transform"
          style={{ animation: "robotFloat 3s ease-in-out infinite" }}
          aria-label="Click the robot"
        >
          <img 
            src={yellowRobot} 
            alt="Trading Robot" 
            className="w-24 h-24 object-contain drop-shadow-[0_0_15px_rgba(251,191,36,0.5)]" 
          />
        </button>

        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-white tracking-tight mb-1">
            Nexus Trade
          </h1>
          <p className="text-sm text-white/50">
            Your gateway to smart trading
          </p>
        </div>

        {/* Login Card */}
        <div 
          className="w-full bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6"
          style={{ animation: "glow 3s ease-in-out infinite" }}
        >
          <form onSubmit={handleLogin} className="space-y-5">
            {/* Email Input */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-white/60 uppercase tracking-wider">
                Email
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  placeholder="username"
                  className="w-full h-12 pl-4 pr-28 bg-white/5 border border-white/10 rounded-xl text-white text-base placeholder:text-white/30 focus:border-amber-500/50 focus:ring-2 focus:ring-amber-500/20 transition-all outline-none"
                  required
                  autoComplete="username"
                  spellCheck={false}
                />
                {/* Gmail suffix - positioned absolutely on the right */}
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base text-white/40 select-none pointer-events-none">
                  @gmail.com
                </span>
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-white/60 uppercase tracking-wider">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-11 pr-4 h-12 bg-white/5 border border-white/10 rounded-xl text-white text-base placeholder:text-white/30 focus:border-amber-500/50 focus:ring-2 focus:ring-amber-500/20 transition-all outline-none"
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Submit Button */}
            <Button 
              type="submit" 
              className="w-full h-12 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black font-bold rounded-xl shadow-lg shadow-amber-500/25 hover:shadow-amber-500/40 transition-all duration-300 text-base"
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
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-xs text-white/40 uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          {/* Info */}
          <p className="text-xs text-white/40 text-center">
            New users will be automatically registered
          </p>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-xs text-white/30">
            By continuing, you agree to our{" "}
            <span className="text-amber-500/70 cursor-pointer hover:text-amber-500 transition-colors">Terms</span>
            {" "}&{" "}
            <span className="text-amber-500/70 cursor-pointer hover:text-amber-500 transition-colors">Privacy</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
