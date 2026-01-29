import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight, Sparkles, Rocket, Star, Zap } from "lucide-react";
import { GalaxyRobot } from "@/components/GalaxyRobot";

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [robotClicks, setRobotClicks] = useState(0);
  const [robotMood, setRobotMood] = useState<'happy' | 'excited' | 'thinking' | 'surprised' | 'love' | 'neutral'>('neutral');
  const [isTyping, setIsTyping] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [shootingStars, setShootingStars] = useState<number[]>([]);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const navigate = useNavigate();

  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  // Track mouse for parallax effect
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePos({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100,
      });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Shooting stars effect
  useEffect(() => {
    const interval = setInterval(() => {
      setShootingStars(prev => [...prev, Date.now()]);
      setTimeout(() => {
        setShootingStars(prev => prev.slice(1));
      }, 2000);
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  // Robot mood based on input
  useEffect(() => {
    if (loading) {
      setRobotMood('thinking');
    } else if (emailPrefix.length > 5 && password.length >= 6) {
      setRobotMood('excited');
    } else if (emailPrefix.length > 0 || password.length > 0) {
      setRobotMood('happy');
    } else {
      setRobotMood('neutral');
    }
  }, [emailPrefix, password, loading]);

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value;
    if (value.includes("@gmail.com")) {
      value = value.replace("@gmail.com", "");
    }
    value = value.replace(/@.*$/, "").replace(/\s/g, "");
    setEmailPrefix(value);
    setIsTyping(true);
    setTimeout(() => setIsTyping(false), 300);
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    setIsTyping(true);
    setTimeout(() => setIsTyping(false), 300);
  };

  const handleRobotClick = () => {
    setRobotClicks(prev => prev + 1);
    setRobotMood('love');
    
    const messages = [
      "Welcome to the galaxy! 🌌",
      "Ready for liftoff? 🚀",
      "To infinity and beyond! ✨",
      "Trading across the cosmos! 💫",
      "Stellar profits await! 🌟",
      "I love you too! 💖",
      "Let's explore together! 🪐",
    ];
    toast.success(messages[robotClicks % messages.length]);
    
    setTimeout(() => setRobotMood('happy'), 1500);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailPrefix) {
      toast.error("Please enter your email");
      setRobotMood('surprised');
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
            setRobotMood('surprised');
          } else {
            toast.success("Account created! Logging you in...");
            setRobotMood('excited');
            navigate("/");
          }
        } else {
          toast.error(error.message);
          setRobotMood('surprised');
        }
      } else if (data.user) {
        toast.success("Welcome back, traveler! 🚀");
        setRobotMood('excited');
        navigate("/");
      }
    } catch (error: any) {
      toast.error(error.message);
      setRobotMood('surprised');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden bg-[#030014]">
      {/* Premium Deep Space Background */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Multi-layer gradient with parallax */}
        <div 
          className="absolute inset-0 transition-transform duration-1000 ease-out"
          style={{
            transform: `translate(${(mousePos.x - 50) * 0.02}%, ${(mousePos.y - 50) * 0.02}%)`,
            background: `
              radial-gradient(ellipse at ${30 + (mousePos.x - 50) * 0.1}% ${20 + (mousePos.y - 50) * 0.1}%, rgba(139,92,246,0.25) 0%, transparent 50%),
              radial-gradient(ellipse at ${70 - (mousePos.x - 50) * 0.1}% ${80 - (mousePos.y - 50) * 0.1}%, rgba(59,130,246,0.2) 0%, transparent 50%),
              radial-gradient(ellipse at 50% 50%, rgba(236,72,153,0.12) 0%, transparent 60%),
              radial-gradient(ellipse at 80% 20%, rgba(34,211,238,0.15) 0%, transparent 40%),
              linear-gradient(180deg, #030014 0%, #0a0020 30%, #0d0025 60%, #030014 100%)
            `,
          }}
        />
        
        {/* Animated nebula clouds with enhanced colors */}
        <div 
          className="absolute w-[900px] h-[900px] rounded-full"
          style={{
            top: '-20%',
            left: '10%',
            background: "radial-gradient(circle, rgba(147,51,234,0.3) 0%, rgba(139,92,246,0.15) 30%, transparent 60%)",
            filter: "blur(100px)",
            animation: "nebula-drift 15s ease-in-out infinite",
            transform: `translate(${(mousePos.x - 50) * 0.05}%, ${(mousePos.y - 50) * 0.05}%)`,
          }}
        />
        <div 
          className="absolute w-[800px] h-[800px] rounded-full"
          style={{
            bottom: '-10%',
            right: '5%',
            background: "radial-gradient(circle, rgba(59,130,246,0.35) 0%, rgba(37,99,235,0.2) 30%, transparent 60%)",
            filter: "blur(120px)",
            animation: "nebula-drift 18s ease-in-out infinite reverse",
            transform: `translate(${(mousePos.x - 50) * -0.03}%, ${(mousePos.y - 50) * -0.03}%)`,
          }}
        />
        <div 
          className="absolute w-[600px] h-[600px] rounded-full"
          style={{
            top: '40%',
            right: '-10%',
            background: "radial-gradient(circle, rgba(236,72,153,0.25) 0%, rgba(219,39,119,0.15) 30%, transparent 60%)",
            filter: "blur(80px)",
            animation: "nebula-drift 12s ease-in-out infinite",
          }}
        />
        <div 
          className="absolute w-[500px] h-[500px] rounded-full"
          style={{
            top: '60%',
            left: '-5%',
            background: "radial-gradient(circle, rgba(34,211,238,0.2) 0%, transparent 50%)",
            filter: "blur(90px)",
            animation: "nebula-drift 20s ease-in-out infinite reverse",
          }}
        />

        {/* Enhanced star field with multiple layers */}
        {[...Array(120)].map((_, i) => {
          const layer = i % 3;
          const baseSize = layer === 0 ? 1 : layer === 1 ? 2 : 3;
          const parallaxMultiplier = (3 - layer) * 0.01;
          return (
            <div
              key={i}
              className="absolute rounded-full"
              style={{
                width: baseSize + Math.random() * 2,
                height: baseSize + Math.random() * 2,
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                background: i % 5 === 0 ? '#fff' : i % 5 === 1 ? '#a78bfa' : i % 5 === 2 ? '#60a5fa' : i % 5 === 3 ? '#f472b6' : '#22d3ee',
                opacity: 0.3 + Math.random() * 0.7,
                animation: `twinkle ${2 + Math.random() * 4}s ease-in-out infinite`,
                animationDelay: `${Math.random() * 3}s`,
                transform: `translate(${(mousePos.x - 50) * parallaxMultiplier}%, ${(mousePos.y - 50) * parallaxMultiplier}%)`,
                boxShadow: layer === 2 ? `0 0 ${4 + Math.random() * 4}px currentColor` : 'none',
              }}
            />
          );
        })}

        {/* Shooting stars with enhanced trail */}
        {shootingStars.map((id) => (
          <div
            key={id}
            className="absolute"
            style={{
              left: `${10 + Math.random() * 70}%`,
              top: `${5 + Math.random() * 30}%`,
              width: '150px',
              height: '3px',
              background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.1) 20%, #fff 50%, rgba(167,139,250,0.8) 80%, transparent 100%)',
              transform: 'rotate(-45deg)',
              animation: 'shooting-star 2s ease-out forwards',
              borderRadius: '4px',
              boxShadow: '0 0 10px rgba(255,255,255,0.5), 0 0 20px rgba(167,139,250,0.3)',
            }}
          />
        ))}

        {/* Floating cosmic particles */}
        {[...Array(30)].map((_, i) => (
          <div
            key={`particle-${i}`}
            className="absolute rounded-full"
            style={{
              width: 3 + Math.random() * 4,
              height: 3 + Math.random() * 4,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              background: `rgba(${139 + Math.random() * 60}, ${92 + Math.random() * 60}, 246, ${0.3 + Math.random() * 0.4})`,
              animation: `float-particle ${8 + Math.random() * 8}s ease-in-out infinite`,
              animationDelay: `${Math.random() * 5}s`,
              boxShadow: `0 0 ${5 + Math.random() * 10}px rgba(139,92,246,0.4)`,
            }}
          />
        ))}

        {/* Grid overlay for cyberpunk feel */}
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(139,92,246,0.5) 1px, transparent 1px),
              linear-gradient(90deg, rgba(139,92,246,0.5) 1px, transparent 1px)
            `,
            backgroundSize: '60px 60px',
          }}
        />
      </div>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Galaxy Robot */}
        <div className="mb-4 relative">
          <GalaxyRobot 
            size={130} 
            onClick={handleRobotClick}
            mood={robotMood}
            isTyping={isTyping}
          />
          
          {/* Floating cosmic icons around robot */}
          <div className="absolute -left-6 top-1/2 -translate-y-1/2">
            <div className="relative animate-float" style={{ animationDelay: '0.2s' }}>
              <Star className="w-5 h-5 text-yellow-400" fill="currentColor" />
              <div className="absolute inset-0 blur-sm bg-yellow-400/50 rounded-full" />
            </div>
          </div>
          <div className="absolute -right-6 top-1/3">
            <div className="relative animate-float" style={{ animationDelay: '0.5s' }}>
              <Sparkles className="w-5 h-5 text-violet-400" />
              <div className="absolute inset-0 blur-sm bg-violet-400/50 rounded-full" />
            </div>
          </div>
          <div className="absolute left-1/4 -bottom-4">
            <div className="relative animate-float" style={{ animationDelay: '0.8s' }}>
              <Rocket className="w-4 h-4 text-cyan-400" />
              <div className="absolute inset-0 blur-sm bg-cyan-400/50 rounded-full" />
            </div>
          </div>
          <div className="absolute right-1/4 -top-2">
            <div className="relative animate-float" style={{ animationDelay: '1.1s' }}>
              <Zap className="w-4 h-4 text-pink-400" />
              <div className="absolute inset-0 blur-sm bg-pink-400/50 rounded-full" />
            </div>
          </div>
        </div>

        {/* Header */}
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-3 mb-3">
            <div className="relative">
              <Sparkles className="w-6 h-6 text-violet-400 animate-pulse" />
              <div className="absolute inset-0 blur-md bg-violet-400/40 rounded-full" />
            </div>
            <h1 
              className="text-4xl font-bold tracking-tight"
              style={{
                background: "linear-gradient(135deg, #e0e7ff 0%, #c4b5fd 20%, #818cf8 40%, #60a5fa 60%, #a78bfa 80%, #f472b6 100%)",
                backgroundSize: "300% 300%",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                animation: "gradient-shift 6s ease infinite",
                textShadow: "0 0 40px rgba(139,92,246,0.3)",
              }}
            >
              Nexus Trade
            </h1>
            <div className="relative">
              <Sparkles className="w-6 h-6 text-cyan-400 animate-pulse" style={{ animationDelay: '0.5s' }} />
              <div className="absolute inset-0 blur-md bg-cyan-400/40 rounded-full" />
            </div>
          </div>
          <p className="text-sm text-slate-400 flex items-center justify-center gap-3">
            <span className="inline-block w-10 h-px bg-gradient-to-r from-transparent via-violet-500/60 to-transparent" />
            <span className="flex items-center gap-2">
              <Star className="w-3 h-3 text-violet-400/60" />
              Trade across the galaxy
              <Star className="w-3 h-3 text-cyan-400/60" />
            </span>
            <span className="inline-block w-10 h-px bg-gradient-to-l from-transparent via-cyan-500/60 to-transparent" />
          </p>
        </div>

        {/* Login Card with glassmorphism */}
        <div 
          className="w-full rounded-3xl p-6 relative overflow-hidden"
          style={{
            background: "linear-gradient(165deg, rgba(15,15,40,0.85) 0%, rgba(10,10,30,0.9) 50%, rgba(15,15,35,0.85) 100%)",
            border: "1px solid rgba(139,92,246,0.25)",
            boxShadow: `
              0 20px 60px rgba(0,0,0,0.6),
              0 0 100px rgba(139,92,246,0.15),
              0 0 40px rgba(59,130,246,0.1),
              inset 0 1px 0 rgba(255,255,255,0.08),
              inset 0 -1px 0 rgba(0,0,0,0.3)
            `,
            backdropFilter: "blur(30px)",
          }}
        >
          {/* Card ambient glow effects */}
          <div 
            className="absolute -top-24 -right-24 w-48 h-48 rounded-full opacity-60 pointer-events-none"
            style={{
              background: "radial-gradient(circle, rgba(139,92,246,0.4) 0%, transparent 70%)",
              filter: "blur(50px)",
            }}
          />
          <div 
            className="absolute -bottom-24 -left-24 w-48 h-48 rounded-full opacity-60 pointer-events-none"
            style={{
              background: "radial-gradient(circle, rgba(59,130,246,0.4) 0%, transparent 70%)",
              filter: "blur(50px)",
            }}
          />
          <div 
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full rounded-3xl opacity-30 pointer-events-none"
            style={{
              background: "radial-gradient(circle, rgba(236,72,153,0.2) 0%, transparent 50%)",
              filter: "blur(60px)",
            }}
          />

          <form onSubmit={handleLogin} className="space-y-5 relative z-10">
            {/* Email Input */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-gradient-to-r from-violet-500 to-purple-500 shadow-lg shadow-violet-500/50" />
                Email Address
              </label>
              <div className="relative group">
                <input
                  type="text"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  placeholder="username"
                  className="w-full h-13 pl-4 pr-28 rounded-xl text-white text-base placeholder:text-slate-600 outline-none transition-all duration-300"
                  style={{
                    background: focusedField === 'email' 
                      ? "rgba(139,92,246,0.12)" 
                      : "rgba(10,10,30,0.7)",
                    border: focusedField === 'email'
                      ? "1px solid rgba(139,92,246,0.6)"
                      : "1px solid rgba(139,92,246,0.2)",
                    boxShadow: focusedField === 'email'
                      ? "0 0 35px rgba(139,92,246,0.25), inset 0 0 25px rgba(139,92,246,0.08), 0 4px 20px rgba(0,0,0,0.3)"
                      : "inset 0 1px 0 rgba(255,255,255,0.03), 0 4px 15px rgba(0,0,0,0.2)",
                  }}
                  required
                  autoComplete="username"
                  spellCheck={false}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-slate-500 select-none pointer-events-none font-medium">
                  @gmail.com
                </span>
                
                {/* Shimmer effect on focus */}
                {focusedField === 'email' && (
                  <div className="absolute inset-0 rounded-xl pointer-events-none overflow-hidden">
                    <div
                      className="absolute inset-0"
                      style={{
                        background: "linear-gradient(90deg, transparent, rgba(139,92,246,0.15), transparent)",
                        animation: "shimmer 2.5s infinite",
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 shadow-lg shadow-blue-500/50" />
                Password
              </label>
              <div className="relative group">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 transition-colors group-focus-within:text-blue-400" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={handlePasswordChange}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  className="w-full pl-11 pr-4 h-13 rounded-xl text-white text-base placeholder:text-slate-600 outline-none transition-all duration-300"
                  style={{
                    background: focusedField === 'password' 
                      ? "rgba(59,130,246,0.12)" 
                      : "rgba(10,10,30,0.7)",
                    border: focusedField === 'password'
                      ? "1px solid rgba(59,130,246,0.6)"
                      : "1px solid rgba(59,130,246,0.2)",
                    boxShadow: focusedField === 'password'
                      ? "0 0 35px rgba(59,130,246,0.25), inset 0 0 25px rgba(59,130,246,0.08), 0 4px 20px rgba(0,0,0,0.3)"
                      : "inset 0 1px 0 rgba(255,255,255,0.03), 0 4px 15px rgba(0,0,0,0.2)",
                  }}
                  required
                  minLength={6}
                />
                
                {focusedField === 'password' && (
                  <div className="absolute inset-0 rounded-xl pointer-events-none overflow-hidden">
                    <div
                      className="absolute inset-0"
                      style={{
                        background: "linear-gradient(90deg, transparent, rgba(59,130,246,0.15), transparent)",
                        animation: "shimmer 2.5s infinite",
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Submit Button with premium styling */}
            <Button 
              type="submit" 
              className="w-full h-14 rounded-xl font-bold text-base transition-all duration-300 relative overflow-hidden group border-0"
              style={{
                background: "linear-gradient(135deg, #7c3aed 0%, #6366f1 30%, #3b82f6 60%, #06b6d4 100%)",
                backgroundSize: "200% 200%",
                animation: "gradient-shift 4s ease infinite",
                boxShadow: "0 6px 30px rgba(124,58,237,0.5), 0 0 50px rgba(99,102,241,0.25), inset 0 1px 0 rgba(255,255,255,0.2)",
              }}
              disabled={loading}
            >
              {/* Animated border glow */}
              <div 
                className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                style={{
                  background: "linear-gradient(135deg, transparent 40%, rgba(255,255,255,0.4) 50%, transparent 60%)",
                  backgroundSize: "200% 200%",
                  animation: "button-shine 2s infinite",
                }}
              />
              
              {loading ? (
                <div className="flex items-center gap-3 relative z-10">
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span className="tracking-wide">Launching...</span>
                  <Rocket className="w-5 h-5 animate-bounce" />
                </div>
              ) : (
                <div className="flex items-center gap-3 relative z-10">
                  <Rocket className="w-5 h-5 group-hover:animate-pulse" />
                  <span className="tracking-wide">Enter the Galaxy</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1.5 transition-transform duration-300" />
                </div>
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-4 my-6">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-violet-500/50 to-transparent" />
            <span className="text-xs text-slate-500 flex items-center gap-2 font-medium">
              <Star className="w-3 h-3 text-violet-400/60" />
              or
              <Star className="w-3 h-3 text-cyan-400/60" />
            </span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent" />
          </div>

          {/* Info */}
          <p className="text-xs text-slate-500 text-center flex items-center justify-center gap-2">
            <Sparkles className="w-3 h-3 text-violet-400/60" />
            <span>New travelers will be automatically registered</span>
            <Sparkles className="w-3 h-3 text-cyan-400/60" />
          </p>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-xs text-slate-600">
            By continuing, you agree to our{" "}
            <span className="text-violet-400/80 cursor-pointer hover:text-violet-400 transition-colors font-medium">Terms</span>
            {" "}&{" "}
            <span className="text-cyan-400/80 cursor-pointer hover:text-cyan-400 transition-colors font-medium">Privacy</span>
          </p>
        </div>

        {/* Tap robot hint */}
        <div className="mt-4 text-center">
          <p className="text-[10px] text-slate-600 animate-pulse flex items-center justify-center gap-2">
            <span>👆</span>
            <span className="bg-gradient-to-r from-violet-400/80 to-cyan-400/80 bg-clip-text text-transparent font-medium">
              Tap the robot for a surprise!
            </span>
          </p>
        </div>
      </div>

      {/* Custom animations */}
      <style>{`
        @keyframes nebula-drift {
          0%, 100% { transform: translate(0, 0) scale(1); opacity: 0.8; }
          25% { transform: translate(30px, -20px) scale(1.05); opacity: 1; }
          50% { transform: translate(20px, 30px) scale(1.1); opacity: 0.9; }
          75% { transform: translate(-20px, 10px) scale(1.02); opacity: 1; }
        }
        
        @keyframes twinkle {
          0%, 100% { opacity: 0.2; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1.2); }
        }
        
        @keyframes shooting-star {
          0% { transform: translateX(0) translateY(0) rotate(-45deg); opacity: 0; }
          10% { opacity: 1; }
          100% { transform: translateX(250px) translateY(250px) rotate(-45deg); opacity: 0; }
        }
        
        @keyframes float-particle {
          0%, 100% { transform: translateY(0) translateX(0); opacity: 0.4; }
          50% { transform: translateY(-40px) translateX(15px); opacity: 0.9; }
        }
        
        @keyframes gradient-shift {
          0%, 100% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
        }
        
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(200%); }
        }
        
        @keyframes button-shine {
          0% { background-position: 200% 50%; }
          100% { background-position: -200% 50%; }
        }
        
        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        
        .animate-float {
          animation: float 3s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
};

export default Auth;
