import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight, Loader2, Rocket, Zap, Shield } from "lucide-react";

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const navigate = useNavigate();

  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  // Track mouse for parallax effect
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth - 0.5) * 20,
        y: (e.clientY / window.innerHeight - 0.5) * 20,
      });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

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
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#030014] relative overflow-hidden">
      {/* Deep Space Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {/* Base gradient */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0a0118] via-[#030014] to-[#0a0020]" />
        
        {/* Animated nebula clouds */}
        <div 
          className="absolute inset-0 opacity-60"
          style={{
            transform: `translate(${mousePosition.x * 0.5}px, ${mousePosition.y * 0.5}px)`,
            transition: 'transform 0.3s ease-out',
          }}
        >
          <div className="absolute top-0 left-1/4 w-[600px] h-[600px] bg-purple-600/20 rounded-full blur-[120px] animate-pulse" style={{ animationDuration: '4s' }} />
          <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-blue-500/15 rounded-full blur-[100px] animate-pulse" style={{ animationDuration: '5s', animationDelay: '1s' }} />
          <div className="absolute top-1/2 left-1/2 w-[400px] h-[400px] bg-pink-500/10 rounded-full blur-[80px] animate-pulse" style={{ animationDuration: '6s', animationDelay: '2s' }} />
          <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-cyan-500/10 rounded-full blur-[60px] animate-pulse" style={{ animationDuration: '7s' }} />
        </div>

        {/* Stars Layer 1 - Small stars */}
        <div className="absolute inset-0 animate-twinkle">
          {[...Array(50)].map((_, i) => (
            <div
              key={`star-1-${i}`}
              className="absolute w-[2px] h-[2px] bg-white rounded-full"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                opacity: 0.3 + Math.random() * 0.7,
                animationDelay: `${Math.random() * 3}s`,
              }}
            />
          ))}
        </div>

        {/* Stars Layer 2 - Medium stars with glow */}
        <div className="absolute inset-0 animate-twinkle-delay">
          {[...Array(30)].map((_, i) => (
            <div
              key={`star-2-${i}`}
              className="absolute w-[3px] h-[3px] bg-white rounded-full shadow-[0_0_6px_2px_rgba(255,255,255,0.5)]"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                opacity: 0.5 + Math.random() * 0.5,
              }}
            />
          ))}
        </div>

        {/* Colored stars */}
        <div className="absolute inset-0">
          {[...Array(15)].map((_, i) => (
            <div
              key={`color-star-${i}`}
              className="absolute w-[4px] h-[4px] rounded-full animate-pulse"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                backgroundColor: ['#a855f7', '#3b82f6', '#ec4899', '#06b6d4'][i % 4],
                boxShadow: `0 0 10px 3px ${['rgba(168,85,247,0.5)', 'rgba(59,130,246,0.5)', 'rgba(236,72,153,0.5)', 'rgba(6,182,212,0.5)'][i % 4]}`,
                animationDuration: `${2 + Math.random() * 2}s`,
              }}
            />
          ))}
        </div>

        {/* Shooting stars */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute top-[20%] left-0 w-32 h-[2px] bg-gradient-to-r from-transparent via-white to-transparent animate-shooting-star opacity-80" />
          <div className="absolute top-[40%] left-0 w-24 h-[1px] bg-gradient-to-r from-transparent via-purple-400 to-transparent animate-shooting-star" style={{ animationDelay: '3s', animationDuration: '4s' }} />
          <div className="absolute top-[60%] left-0 w-20 h-[1px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-shooting-star" style={{ animationDelay: '5s', animationDuration: '3.5s' }} />
        </div>

        {/* Floating particles */}
        <div className="absolute inset-0">
          {[...Array(20)].map((_, i) => (
            <div
              key={`particle-${i}`}
              className="absolute w-1 h-1 bg-white/30 rounded-full animate-float"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDuration: `${8 + Math.random() * 8}s`,
                animationDelay: `${Math.random() * 5}s`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div 
        className="relative z-10 w-full max-w-md flex flex-col items-center"
        style={{
          transform: `translate(${mousePosition.x * 0.1}px, ${mousePosition.y * 0.1}px)`,
          transition: 'transform 0.3s ease-out',
        }}
      >
        {/* Animated Logo */}
        <div className="mb-10 text-center">
          <div className="relative w-32 h-32 mx-auto mb-8">
            {/* Outer rotating ring */}
            <div className="absolute inset-0 rounded-full border border-purple-500/30 animate-spin" style={{ animationDuration: '20s' }} />
            <div className="absolute inset-2 rounded-full border border-blue-500/20 animate-spin" style={{ animationDuration: '15s', animationDirection: 'reverse' }} />
            
            {/* Glowing orbs */}
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 bg-purple-500 rounded-full blur-sm animate-pulse" />
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3 h-3 bg-blue-500 rounded-full blur-sm animate-pulse" style={{ animationDelay: '0.5s' }} />
            <div className="absolute top-1/2 -left-2 -translate-y-1/2 w-3 h-3 bg-pink-500 rounded-full blur-sm animate-pulse" style={{ animationDelay: '1s' }} />
            <div className="absolute top-1/2 -right-2 -translate-y-1/2 w-3 h-3 bg-cyan-500 rounded-full blur-sm animate-pulse" style={{ animationDelay: '1.5s' }} />
            
            {/* Main logo */}
            <div className="absolute inset-6 rounded-2xl bg-gradient-to-br from-purple-900/80 via-violet-900/80 to-blue-900/80 backdrop-blur-xl border border-white/10 flex items-center justify-center overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-t from-purple-500/20 via-transparent to-blue-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-violet-500 via-purple-500 to-blue-500 flex items-center justify-center shadow-2xl shadow-purple-500/50 animate-float">
                <span className="text-white font-black text-3xl tracking-tight">N</span>
              </div>
            </div>
          </div>
          
          {/* Animated Title */}
          <h1 className="text-4xl md:text-5xl font-black mb-4 tracking-tight">
            <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-cyan-400 bg-clip-text text-transparent animate-gradient bg-[length:200%_auto]">
              NEXUS
            </span>
          </h1>
          
          {/* Tagline with icons */}
          <div className="flex items-center justify-center gap-3 text-sm md:text-base">
            <Rocket className="w-4 h-4 text-purple-400 animate-bounce" style={{ animationDuration: '2s' }} />
            <p className="bg-gradient-to-r from-purple-300/90 via-white to-cyan-300/90 bg-clip-text text-transparent font-medium">
              Trade the Future
            </p>
            <Zap className="w-4 h-4 text-cyan-400 animate-bounce" style={{ animationDuration: '2s', animationDelay: '0.5s' }} />
          </div>
        </div>

        {/* Login Card */}
        <div className="w-full rounded-3xl p-8 bg-gradient-to-b from-white/10 to-white/5 backdrop-blur-2xl border border-white/10 shadow-2xl shadow-purple-500/10 relative overflow-hidden">
          {/* Card glow effects */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-px bg-gradient-to-r from-transparent via-purple-500/50 to-transparent" />
          <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-40 h-40 bg-purple-500/20 rounded-full blur-3xl" />
          
          <form onSubmit={handleLogin} className="space-y-5 relative z-10">
            {/* Email Input */}
            <div className="space-y-2">
              <label className="text-sm font-semibold text-purple-200/90 flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-purple-400 rounded-full" />
                Email
              </label>
              <div className="relative group">
                <div className={`absolute -inset-0.5 bg-gradient-to-r from-purple-500 to-blue-500 rounded-xl opacity-0 blur transition-opacity duration-300 ${focusedField === 'email' ? 'opacity-50' : 'group-hover:opacity-30'}`} />
                <input
                  type="text"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  placeholder="username"
                  className="relative w-full h-14 px-5 pr-32 rounded-xl bg-white/5 text-white placeholder:text-white/30 outline-none transition-all duration-300 border border-white/10 hover:border-white/20 focus:border-purple-500/50 focus:bg-white/10"
                  required
                  autoComplete="username"
                  spellCheck={false}
                />
                <span className="absolute right-5 top-1/2 -translate-y-1/2 text-sm text-purple-300/50 font-medium">
                  @gmail.com
                </span>
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-2">
              <label className="text-sm font-semibold text-purple-200/90 flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-blue-400 rounded-full" />
                Password
              </label>
              <div className="relative group">
                <div className={`absolute -inset-0.5 bg-gradient-to-r from-blue-500 to-cyan-500 rounded-xl opacity-0 blur transition-opacity duration-300 ${focusedField === 'password' ? 'opacity-50' : 'group-hover:opacity-30'}`} />
                <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30 z-10" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={handlePasswordChange}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  className="relative w-full h-14 pl-14 pr-5 rounded-xl bg-white/5 text-white placeholder:text-white/30 outline-none transition-all duration-300 border border-white/10 hover:border-white/20 focus:border-blue-500/50 focus:bg-white/10"
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Submit Button */}
            <Button 
              type="submit" 
              className="w-full h-14 font-bold text-lg text-white bg-gradient-to-r from-purple-600 via-violet-600 to-blue-600 hover:from-purple-500 hover:via-violet-500 hover:to-blue-500 border-0 shadow-xl shadow-purple-500/30 hover:shadow-2xl hover:shadow-purple-500/40 transition-all duration-300 rounded-xl mt-4 relative overflow-hidden group"
              disabled={loading}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
              {loading ? (
                <div className="flex items-center gap-3">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Launching...</span>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <Rocket className="w-5 h-5" />
                  <span>Launch</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </div>
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-4 my-6">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
            <Shield className="w-4 h-4 text-white/30" />
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          </div>

          {/* Info */}
          <p className="text-sm text-white/40 text-center">
            New to Nexus? <span className="text-purple-400/80">We'll create your account instantly</span>
          </p>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center">
          <p className="text-xs text-white/30">
            By continuing, you agree to our{" "}
            <span className="text-purple-400/60 cursor-pointer hover:text-purple-300 transition-colors">Terms</span>
            {" & "}
            <span className="text-purple-400/60 cursor-pointer hover:text-purple-300 transition-colors">Privacy</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
