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
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#0a0a0f] relative overflow-hidden">
      {/* Galaxy Background - CSS Only, No Heavy Load */}
      <div className="fixed inset-0 pointer-events-none">
        {/* Deep space base */}
        <div 
          className="absolute inset-0"
          style={{
            background: "radial-gradient(ellipse at 50% 50%, #1a1a2e 0%, #0a0a0f 70%)",
          }}
        />
        
        {/* Nebula glow - top */}
        <div 
          className="absolute -top-1/4 -left-1/4 w-full h-full opacity-40"
          style={{
            background: "radial-gradient(ellipse at 30% 20%, rgba(139, 92, 246, 0.3) 0%, transparent 50%)",
          }}
        />
        
        {/* Nebula glow - bottom right */}
        <div 
          className="absolute -bottom-1/4 -right-1/4 w-full h-full opacity-30"
          style={{
            background: "radial-gradient(ellipse at 70% 80%, rgba(59, 130, 246, 0.25) 0%, transparent 50%)",
          }}
        />
        
        {/* Subtle star dust effect */}
        <div 
          className="absolute inset-0 opacity-50"
          style={{
            backgroundImage: `radial-gradient(1px 1px at 20px 30px, rgba(255,255,255,0.3), transparent),
                              radial-gradient(1px 1px at 40px 70px, rgba(255,255,255,0.2), transparent),
                              radial-gradient(1px 1px at 50px 160px, rgba(255,255,255,0.3), transparent),
                              radial-gradient(1px 1px at 90px 40px, rgba(255,255,255,0.2), transparent),
                              radial-gradient(1px 1px at 130px 80px, rgba(255,255,255,0.25), transparent),
                              radial-gradient(1px 1px at 160px 120px, rgba(255,255,255,0.2), transparent),
                              radial-gradient(1.5px 1.5px at 200px 200px, rgba(139,92,246,0.4), transparent),
                              radial-gradient(1px 1px at 220px 50px, rgba(255,255,255,0.2), transparent),
                              radial-gradient(1px 1px at 280px 130px, rgba(255,255,255,0.25), transparent),
                              radial-gradient(1.5px 1.5px at 320px 180px, rgba(59,130,246,0.3), transparent)`,
            backgroundSize: "350px 350px",
          }}
        />
      </div>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center animate-fade-in">
        {/* Logo / Brand */}
        <div className="mb-8 text-center">
          <div className="relative w-20 h-20 mx-auto mb-5">
            {/* Outer glow ring */}
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 blur-xl" />
            {/* Main logo container */}
            <div className="relative w-full h-full rounded-2xl bg-gradient-to-br from-violet-600/20 to-blue-600/20 border border-white/10 backdrop-blur-sm flex items-center justify-center">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center shadow-lg shadow-violet-500/30">
                <span className="text-white font-bold text-xl">N</span>
              </div>
            </div>
            {/* Sparkle accent */}
            <Sparkles className="absolute -top-1 -right-1 w-4 h-4 text-violet-400" />
          </div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-white via-violet-200 to-white bg-clip-text text-transparent">
            Welcome to Nexus
          </h1>
          <p className="text-sm text-violet-200/60 mt-2">
            Enter the trading universe
          </p>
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
