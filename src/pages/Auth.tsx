import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, ArrowRight } from "lucide-react";
import cuteRobot from "@/assets/cute-robot.png";

const Auth = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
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
      {/* Galaxy Background */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-purple-950/40 via-black to-black" />
        
        {/* Stars */}
        <div className="absolute inset-0">
          {[...Array(80)].map((_, i) => (
            <div
              key={i}
              className="absolute rounded-full bg-white animate-pulse"
              style={{
                width: Math.random() * 3 + 1 + "px",
                height: Math.random() * 3 + 1 + "px",
                left: Math.random() * 100 + "%",
                top: Math.random() * 100 + "%",
                animationDelay: Math.random() * 3 + "s",
                animationDuration: Math.random() * 2 + 2 + "s",
                opacity: Math.random() * 0.8 + 0.2,
              }}
            />
          ))}
        </div>
        
        {/* Nebula glow effects */}
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-600/20 rounded-full blur-[100px]" />
        <div className="absolute top-1/4 right-1/4 w-64 h-64 bg-blue-600/15 rounded-full blur-[80px]" />
        <div className="absolute bottom-1/4 left-1/3 w-72 h-72 bg-indigo-500/10 rounded-full blur-[90px]" />
      </div>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Robot Mascot with glow */}
        <div className="mb-4 animate-fade-in relative">
          {/* Glow effect behind robot */}
          <div className="absolute inset-0 bg-amber-400/30 rounded-full blur-2xl scale-75" />
          <img 
            src={cuteRobot} 
            alt="Nexus Robot" 
            className="w-28 h-28 object-contain relative z-10 drop-shadow-[0_0_25px_rgba(251,191,36,0.4)]"
          />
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
            {/* Email Input */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium text-white/50 uppercase tracking-widest">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                <Input
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-11 bg-white/5 border-white/10 rounded-xl text-white placeholder:text-white/30 focus:border-amber-500/50 focus:ring-amber-500/20"
                  required
                />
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
