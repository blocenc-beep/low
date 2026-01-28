import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight, Sparkles } from "lucide-react";
import { RobotFace } from "@/components/RobotFace";

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [robotClicks, setRobotClicks] = useState(0);
  const navigate = useNavigate();

  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value;
    if (value.includes("@gmail.com")) {
      value = value.replace("@gmail.com", "");
    }
    value = value.replace(/@.*$/, "").replace(/\s/g, "");
    setEmailPrefix(value);
  };

  const handleRobotClick = () => {
    setRobotClicks(prev => prev + 1);
    const messages = [
      "Welcome to the galaxy! 🌌",
      "Ready for liftoff? 🚀",
      "To infinity and beyond! ✨",
      "Trading across the cosmos! 💫",
      "Stellar profits await! 🌟",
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
    <div className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden bg-[#0a0a12]">
      {/* Galaxy Background */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Deep space gradient */}
        <div 
          className="absolute inset-0"
          style={{
            background: "radial-gradient(ellipse at 50% 0%, #1a1a3e 0%, #0a0a12 50%, #050508 100%)",
          }}
        />
        
        {/* Nebula clouds */}
        <div 
          className="absolute top-0 left-1/4 w-[600px] h-[600px] rounded-full opacity-30"
          style={{
            background: "radial-gradient(circle, rgba(139,92,246,0.3) 0%, transparent 70%)",
            filter: "blur(60px)",
          }}
        />
        <div 
          className="absolute bottom-0 right-1/4 w-[500px] h-[500px] rounded-full opacity-20"
          style={{
            background: "radial-gradient(circle, rgba(59,130,246,0.4) 0%, transparent 70%)",
            filter: "blur(80px)",
          }}
        />
        <div 
          className="absolute top-1/2 left-0 w-[400px] h-[400px] rounded-full opacity-15"
          style={{
            background: "radial-gradient(circle, rgba(236,72,153,0.3) 0%, transparent 70%)",
            filter: "blur(50px)",
          }}
        />

        {/* Stars */}
        {[...Array(50)].map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-white"
            style={{
              width: Math.random() * 2 + 1,
              height: Math.random() * 2 + 1,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              opacity: Math.random() * 0.7 + 0.3,
            }}
          />
        ))}
      </div>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Robot Face */}
        <div className="mb-8">
          <RobotFace size={110} onClick={handleRobotClick} />
        </div>

        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Sparkles className="w-5 h-5 text-violet-400" />
            <h1 className="text-3xl font-bold bg-gradient-to-r from-violet-300 via-blue-300 to-purple-300 bg-clip-text text-transparent">
              Nexus Trade
            </h1>
            <Sparkles className="w-5 h-5 text-blue-400" />
          </div>
          <p className="text-sm text-slate-400">
            Trade across the galaxy
          </p>
        </div>

        {/* Login Card */}
        <div 
          className="w-full rounded-2xl p-6"
          style={{
            background: "linear-gradient(145deg, rgba(30,30,50,0.8) 0%, rgba(15,15,25,0.9) 100%)",
            border: "1px solid rgba(139,92,246,0.2)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.4), 0 0 60px rgba(139,92,246,0.1)",
            backdropFilter: "blur(20px)",
          }}
        >
          <form onSubmit={handleLogin} className="space-y-5">
            {/* Email Input */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                Email
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  placeholder="username"
                  className="w-full h-12 pl-4 pr-28 rounded-xl text-white text-base placeholder:text-slate-500 outline-none transition-all"
                  style={{
                    background: "rgba(15,15,30,0.8)",
                    border: "1px solid rgba(139,92,246,0.2)",
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = "rgba(139,92,246,0.5)";
                    e.target.style.boxShadow = "0 0 20px rgba(139,92,246,0.15)";
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = "rgba(139,92,246,0.2)";
                    e.target.style.boxShadow = "none";
                  }}
                  required
                  autoComplete="username"
                  spellCheck={false}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-slate-500 select-none pointer-events-none">
                  @gmail.com
                </span>
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-11 pr-4 h-12 rounded-xl text-white text-base placeholder:text-slate-500 outline-none transition-all"
                  style={{
                    background: "rgba(15,15,30,0.8)",
                    border: "1px solid rgba(139,92,246,0.2)",
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = "rgba(139,92,246,0.5)";
                    e.target.style.boxShadow = "0 0 20px rgba(139,92,246,0.15)";
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = "rgba(139,92,246,0.2)";
                    e.target.style.boxShadow = "none";
                  }}
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Submit Button */}
            <Button 
              type="submit" 
              className="w-full h-12 rounded-xl font-semibold text-base transition-all duration-300"
              style={{
                background: "linear-gradient(135deg, #7c3aed 0%, #3b82f6 50%, #8b5cf6 100%)",
                boxShadow: "0 4px 20px rgba(124,58,237,0.4)",
              }}
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Launching...
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  Enter the Galaxy
                  <ArrowRight className="w-5 h-5" />
                </div>
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-violet-500/30 to-transparent" />
            <span className="text-xs text-slate-500">or</span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-violet-500/30 to-transparent" />
          </div>

          {/* Info */}
          <p className="text-xs text-slate-500 text-center">
            New travelers will be automatically registered
          </p>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-xs text-slate-600">
            By continuing, you agree to our{" "}
            <span className="text-violet-400/70 cursor-pointer hover:text-violet-400 transition-colors">Terms</span>
            {" "}&{" "}
            <span className="text-violet-400/70 cursor-pointer hover:text-violet-400 transition-colors">Privacy</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
