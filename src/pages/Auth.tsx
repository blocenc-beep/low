import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight, Loader2, Sparkles } from "lucide-react";

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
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

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailPrefix) {
      toast.error("Please enter your email");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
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
            toast.success("Account created! Welcome aboard.");
            navigate("/");
          }
        } else {
          toast.error(error.message);
        }
      } else if (data.user) {
        toast.success("Welcome back!");
        navigate("/");
      }
    } catch (error) {
      const appError = error as { message?: string };
      toast.error(appError.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#050508] relative overflow-hidden">
      {/* Enhanced Galaxy Background */}
      <div className="fixed inset-0 pointer-events-none">
        {/* Deep space base with multiple layers */}
        <div 
          className="absolute inset-0"
          style={{
            background: "radial-gradient(ellipse at 50% 50%, #0f0f1a 0%, #050508 100%)",
          }}
        />
        
        {/* Animated nebula - purple */}
        <div 
          className="absolute inset-0 animate-pulse"
          style={{
            background: "radial-gradient(ellipse at 20% 30%, rgba(147, 51, 234, 0.15) 0%, transparent 50%)",
            animationDuration: "4s",
          }}
        />
        
        {/* Animated nebula - blue */}
        <div 
          className="absolute inset-0 animate-pulse"
          style={{
            background: "radial-gradient(ellipse at 80% 70%, rgba(59, 130, 246, 0.12) 0%, transparent 45%)",
            animationDuration: "5s",
            animationDelay: "1s",
          }}
        />
        
        {/* Animated nebula - pink */}
        <div 
          className="absolute inset-0 animate-pulse"
          style={{
            background: "radial-gradient(ellipse at 60% 20%, rgba(236, 72, 153, 0.08) 0%, transparent 40%)",
            animationDuration: "6s",
            animationDelay: "2s",
          }}
        />

        {/* Twinkling stars layer 1 */}
        <div 
          className="absolute inset-0 animate-twinkle"
          style={{
            backgroundImage: `
              radial-gradient(1px 1px at 10% 20%, rgba(255,255,255,0.8), transparent),
              radial-gradient(1.5px 1.5px at 25% 35%, rgba(255,255,255,0.6), transparent),
              radial-gradient(1px 1px at 40% 15%, rgba(255,255,255,0.7), transparent),
              radial-gradient(2px 2px at 55% 45%, rgba(147,51,234,0.8), transparent),
              radial-gradient(1px 1px at 70% 25%, rgba(255,255,255,0.5), transparent),
              radial-gradient(1.5px 1.5px at 85% 55%, rgba(59,130,246,0.7), transparent),
              radial-gradient(1px 1px at 15% 65%, rgba(255,255,255,0.6), transparent),
              radial-gradient(2px 2px at 30% 80%, rgba(236,72,153,0.6), transparent),
              radial-gradient(1px 1px at 50% 70%, rgba(255,255,255,0.8), transparent),
              radial-gradient(1.5px 1.5px at 65% 85%, rgba(255,255,255,0.5), transparent),
              radial-gradient(1px 1px at 80% 75%, rgba(147,51,234,0.6), transparent),
              radial-gradient(1px 1px at 95% 40%, rgba(255,255,255,0.7), transparent)
            `,
            backgroundSize: "100% 100%",
          }}
        />
        
        {/* Twinkling stars layer 2 - offset animation */}
        <div 
          className="absolute inset-0 animate-twinkle-delay"
          style={{
            backgroundImage: `
              radial-gradient(1px 1px at 5% 10%, rgba(255,255,255,0.6), transparent),
              radial-gradient(1.5px 1.5px at 20% 50%, rgba(59,130,246,0.5), transparent),
              radial-gradient(1px 1px at 35% 30%, rgba(255,255,255,0.7), transparent),
              radial-gradient(1px 1px at 45% 60%, rgba(255,255,255,0.5), transparent),
              radial-gradient(2px 2px at 60% 10%, rgba(147,51,234,0.7), transparent),
              radial-gradient(1px 1px at 75% 50%, rgba(255,255,255,0.6), transparent),
              radial-gradient(1.5px 1.5px at 90% 30%, rgba(236,72,153,0.5), transparent),
              radial-gradient(1px 1px at 12% 85%, rgba(255,255,255,0.8), transparent),
              radial-gradient(1px 1px at 42% 95%, rgba(59,130,246,0.6), transparent),
              radial-gradient(1.5px 1.5px at 72% 90%, rgba(255,255,255,0.5), transparent)
            `,
            backgroundSize: "100% 100%",
          }}
        />

        {/* Shooting star effect */}
        <div className="absolute top-1/4 left-0 w-full h-px overflow-hidden">
          <div 
            className="w-20 h-px bg-gradient-to-r from-transparent via-white to-transparent animate-shooting-star"
            style={{ animationDelay: "2s" }}
          />
        </div>
        <div className="absolute top-1/2 left-0 w-full h-px overflow-hidden">
          <div 
            className="w-16 h-px bg-gradient-to-r from-transparent via-violet-400 to-transparent animate-shooting-star"
            style={{ animationDelay: "5s", animationDuration: "4s" }}
          />
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Logo / Brand */}
        <div className="mb-8 text-center">
          <div className="relative w-24 h-24 mx-auto mb-6">
            {/* Pulsing outer ring */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-violet-500/30 to-blue-500/30 blur-xl animate-pulse" />
            <div className="absolute inset-2 rounded-full bg-gradient-to-br from-violet-500/20 to-pink-500/20 blur-lg animate-pulse" style={{ animationDelay: "0.5s" }} />
            
            {/* Main logo container with rotation */}
            <div className="relative w-full h-full rounded-2xl bg-gradient-to-br from-violet-900/40 to-blue-900/40 border border-white/10 backdrop-blur-xl flex items-center justify-center overflow-hidden">
              {/* Inner glow */}
              <div className="absolute inset-0 bg-gradient-to-t from-violet-500/10 to-transparent" />
              
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 via-purple-500 to-blue-500 flex items-center justify-center shadow-2xl shadow-violet-500/50 animate-float">
                <span className="text-white font-bold text-2xl tracking-tight">N</span>
              </div>
            </div>
            
            {/* Sparkle accents */}
            <Sparkles className="absolute -top-1 -right-1 w-5 h-5 text-violet-400 animate-pulse" />
            <Sparkles className="absolute -bottom-1 -left-1 w-4 h-4 text-blue-400 animate-pulse" style={{ animationDelay: "0.3s" }} />
          </div>
          
          {/* Animated title */}
          <h1 className="text-3xl font-bold mb-3">
            <span className="bg-gradient-to-r from-violet-400 via-purple-300 to-blue-400 bg-clip-text text-transparent animate-gradient bg-[length:200%_auto]">
              Welcome to Nexus
            </span>
          </h1>
          
          {/* Tagline with typing effect style */}
          <div className="flex items-center justify-center gap-2 text-sm">
            <span className="text-violet-300/80">🚀</span>
            <p className="bg-gradient-to-r from-violet-200/80 via-white/90 to-blue-200/80 bg-clip-text text-transparent font-medium">
              Your gateway to infinite possibilities
            </p>
            <span className="text-blue-300/80">✨</span>
          </div>
        </div>

        {/* Login Card - Glassmorphism */}
        <div className="w-full rounded-2xl p-6 bg-white/5 backdrop-blur-xl border border-white/10 shadow-2xl shadow-violet-500/5">
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Email Input */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-violet-100/80">
                Email
              </label>
              <div className="relative group">
                <input
                  type="text"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  placeholder="username"
                  className={`w-full h-12 px-4 pr-28 rounded-xl bg-white/5 text-white placeholder:text-violet-300/40 outline-none transition-all duration-300 border ${
                    focusedField === 'email' 
                      ? 'border-violet-500/50 ring-2 ring-violet-500/20 bg-white/10' 
                      : 'border-white/10 hover:border-white/20'
                  }`}
                  required
                  autoComplete="username"
                  spellCheck={false}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-violet-300/50 select-none pointer-events-none">
                  @gmail.com
                </span>
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-violet-100/80">
                Password
              </label>
              <div className="relative group">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-violet-300/50" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={handlePasswordChange}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  className={`w-full h-12 pl-11 pr-4 rounded-xl bg-white/5 text-white placeholder:text-violet-300/40 outline-none transition-all duration-300 border ${
                    focusedField === 'password' 
                      ? 'border-violet-500/50 ring-2 ring-violet-500/20 bg-white/10' 
                      : 'border-white/10 hover:border-white/20'
                  }`}
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Submit Button */}
            <Button 
              type="submit" 
              className="w-full h-12 font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 border-0 shadow-lg shadow-violet-500/25 hover:shadow-xl hover:shadow-violet-500/30 transition-all duration-300 rounded-xl mt-2"
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span>Launch</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            <span className="text-xs text-violet-300/40">or</span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
          </div>

          {/* Info */}
          <p className="text-xs text-violet-300/50 text-center">
            New explorers will be registered automatically
          </p>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-xs text-violet-300/40">
            By continuing, you agree to our{" "}
            <span className="text-violet-400/70 cursor-pointer hover:text-violet-300 transition-colors">Terms</span>
            {" & "}
            <span className="text-violet-400/70 cursor-pointer hover:text-violet-300 transition-colors">Privacy</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
