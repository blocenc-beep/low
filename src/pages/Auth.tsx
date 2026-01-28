import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight, Sparkles, Rocket, Star } from "lucide-react";
import { RobotFace } from "@/components/RobotFace";

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [robotClicks, setRobotClicks] = useState(0);
  const [robotMood, setRobotMood] = useState<'happy' | 'excited' | 'thinking' | 'surprised' | 'love' | 'neutral'>('neutral');
  const [isTyping, setIsTyping] = useState(false);
  const [typingText, setTypingText] = useState("");
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [shootingStars, setShootingStars] = useState<number[]>([]);
  const navigate = useNavigate();

  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  // Shooting stars effect
  useEffect(() => {
    const interval = setInterval(() => {
      setShootingStars(prev => [...prev, Date.now()]);
      setTimeout(() => {
        setShootingStars(prev => prev.slice(1));
      }, 1500);
    }, 3000);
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
    setTypingText(value);
    setIsTyping(true);
    
    setTimeout(() => setIsTyping(false), 200);
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    setTypingText(e.target.value);
    setIsTyping(true);
    
    setTimeout(() => setIsTyping(false), 200);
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
    <div className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden bg-[#050510]">
      {/* Premium Galaxy Background */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Deep space gradient */}
        <div 
          className="absolute inset-0"
          style={{
            background: `
              radial-gradient(ellipse at 30% 20%, rgba(124,58,237,0.15) 0%, transparent 50%),
              radial-gradient(ellipse at 70% 80%, rgba(59,130,246,0.15) 0%, transparent 50%),
              radial-gradient(ellipse at 50% 50%, rgba(236,72,153,0.08) 0%, transparent 60%),
              linear-gradient(180deg, #0a0a1a 0%, #050510 50%, #0a0515 100%)
            `,
          }}
        />
        
        {/* Animated nebula clouds */}
        <div 
          className="absolute top-0 left-1/4 w-[700px] h-[700px] rounded-full animate-pulse"
          style={{
            background: "radial-gradient(circle, rgba(139,92,246,0.2) 0%, transparent 60%)",
            filter: "blur(80px)",
            animation: "nebula-float 8s ease-in-out infinite",
          }}
        />
        <div 
          className="absolute bottom-0 right-1/4 w-[600px] h-[600px] rounded-full"
          style={{
            background: "radial-gradient(circle, rgba(59,130,246,0.25) 0%, transparent 60%)",
            filter: "blur(100px)",
            animation: "nebula-float 10s ease-in-out infinite reverse",
          }}
        />
        <div 
          className="absolute top-1/3 right-0 w-[500px] h-[500px] rounded-full"
          style={{
            background: "radial-gradient(circle, rgba(236,72,153,0.2) 0%, transparent 60%)",
            filter: "blur(70px)",
            animation: "nebula-float 12s ease-in-out infinite",
          }}
        />

        {/* Stars with twinkling */}
        {[...Array(80)].map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full"
            style={{
              width: Math.random() * 3 + 1,
              height: Math.random() * 3 + 1,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              background: i % 3 === 0 ? '#fff' : i % 3 === 1 ? '#a78bfa' : '#60a5fa',
              opacity: Math.random() * 0.8 + 0.2,
              animation: `twinkle ${2 + Math.random() * 3}s ease-in-out infinite`,
              animationDelay: `${Math.random() * 2}s`,
            }}
          />
        ))}

        {/* Shooting stars */}
        {shootingStars.map((id) => (
          <div
            key={id}
            className="absolute"
            style={{
              left: `${Math.random() * 80 + 10}%`,
              top: `${Math.random() * 40}%`,
              width: '100px',
              height: '2px',
              background: 'linear-gradient(90deg, transparent, #fff, transparent)',
              transform: 'rotate(-45deg)',
              animation: 'shooting-star 1.5s ease-out forwards',
            }}
          />
        ))}

        {/* Floating particles */}
        {[...Array(20)].map((_, i) => (
          <div
            key={`particle-${i}`}
            className="absolute rounded-full"
            style={{
              width: 4,
              height: 4,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              background: `rgba(${139 + Math.random() * 50}, ${92 + Math.random() * 50}, 246, 0.5)`,
              animation: `float-particle ${5 + Math.random() * 5}s ease-in-out infinite`,
              animationDelay: `${Math.random() * 3}s`,
            }}
          />
        ))}
      </div>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Robot Face with reactions */}
        <div className="mb-6 relative">
          <RobotFace 
            size={120} 
            onClick={handleRobotClick}
            typingText={typingText}
            isTyping={isTyping}
            mood={robotMood}
          />
          
          {/* Floating icons around robot */}
          <div className="absolute -left-4 top-1/2 animate-bounce" style={{ animationDelay: '0.2s' }}>
            <Star className="w-4 h-4 text-yellow-400/60" />
          </div>
          <div className="absolute -right-4 top-1/3 animate-bounce" style={{ animationDelay: '0.5s' }}>
            <Sparkles className="w-4 h-4 text-violet-400/60" />
          </div>
          <div className="absolute left-1/4 -bottom-2 animate-bounce" style={{ animationDelay: '0.8s' }}>
            <Rocket className="w-3 h-3 text-blue-400/60" />
          </div>
        </div>

        {/* Header */}
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-2 mb-2">
            <div className="relative">
              <Sparkles className="w-5 h-5 text-violet-400 animate-pulse" />
              <div className="absolute inset-0 blur-sm bg-violet-400/30 rounded-full" />
            </div>
            <h1 
              className="text-3xl font-bold"
              style={{
                background: "linear-gradient(135deg, #c4b5fd 0%, #818cf8 25%, #60a5fa 50%, #a78bfa 75%, #f472b6 100%)",
                backgroundSize: "200% 200%",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                animation: "gradient-shift 4s ease infinite",
              }}
            >
              Nexus Trade
            </h1>
            <div className="relative">
              <Sparkles className="w-5 h-5 text-blue-400 animate-pulse" style={{ animationDelay: '0.5s' }} />
              <div className="absolute inset-0 blur-sm bg-blue-400/30 rounded-full" />
            </div>
          </div>
          <p className="text-sm text-slate-400 flex items-center justify-center gap-2">
            <span className="inline-block w-8 h-px bg-gradient-to-r from-transparent to-violet-500/50" />
            Trade across the galaxy
            <span className="inline-block w-8 h-px bg-gradient-to-l from-transparent to-blue-500/50" />
          </p>
        </div>

        {/* Login Card */}
        <div 
          className="w-full rounded-3xl p-6 relative overflow-hidden"
          style={{
            background: "linear-gradient(145deg, rgba(20,20,40,0.9) 0%, rgba(10,10,25,0.95) 100%)",
            border: "1px solid rgba(139,92,246,0.2)",
            boxShadow: `
              0 8px 32px rgba(0,0,0,0.5),
              0 0 80px rgba(139,92,246,0.1),
              inset 0 1px 0 rgba(255,255,255,0.05)
            `,
            backdropFilter: "blur(20px)",
          }}
        >
          {/* Card glow effect */}
          <div 
            className="absolute -top-20 -right-20 w-40 h-40 rounded-full opacity-50"
            style={{
              background: "radial-gradient(circle, rgba(139,92,246,0.3) 0%, transparent 70%)",
              filter: "blur(40px)",
            }}
          />
          <div 
            className="absolute -bottom-20 -left-20 w-40 h-40 rounded-full opacity-50"
            style={{
              background: "radial-gradient(circle, rgba(59,130,246,0.3) 0%, transparent 70%)",
              filter: "blur(40px)",
            }}
          />

          <form onSubmit={handleLogin} className="space-y-5 relative z-10">
            {/* Email Input */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-400 uppercase tracking-wider flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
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
                  className="w-full h-12 pl-4 pr-28 rounded-xl text-white text-base placeholder:text-slate-600 outline-none transition-all duration-300"
                  style={{
                    background: focusedField === 'email' 
                      ? "rgba(139,92,246,0.1)" 
                      : "rgba(15,15,35,0.8)",
                    border: focusedField === 'email'
                      ? "1px solid rgba(139,92,246,0.5)"
                      : "1px solid rgba(139,92,246,0.15)",
                    boxShadow: focusedField === 'email'
                      ? "0 0 30px rgba(139,92,246,0.2), inset 0 0 20px rgba(139,92,246,0.05)"
                      : "none",
                  }}
                  required
                  autoComplete="username"
                  spellCheck={false}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-slate-500 select-none pointer-events-none">
                  @gmail.com
                </span>
                
                {/* Input glow on focus */}
                {focusedField === 'email' && (
                  <div className="absolute inset-0 rounded-xl pointer-events-none"
                    style={{
                      background: "linear-gradient(90deg, transparent, rgba(139,92,246,0.1), transparent)",
                      animation: "shimmer 2s infinite",
                    }}
                  />
                )}
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-400 uppercase tracking-wider flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                Password
              </label>
              <div className="relative group">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 transition-colors group-focus-within:text-violet-400" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={handlePasswordChange}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  className="w-full pl-11 pr-4 h-12 rounded-xl text-white text-base placeholder:text-slate-600 outline-none transition-all duration-300"
                  style={{
                    background: focusedField === 'password' 
                      ? "rgba(59,130,246,0.1)" 
                      : "rgba(15,15,35,0.8)",
                    border: focusedField === 'password'
                      ? "1px solid rgba(59,130,246,0.5)"
                      : "1px solid rgba(59,130,246,0.15)",
                    boxShadow: focusedField === 'password'
                      ? "0 0 30px rgba(59,130,246,0.2), inset 0 0 20px rgba(59,130,246,0.05)"
                      : "none",
                  }}
                  required
                  minLength={6}
                />
                
                {focusedField === 'password' && (
                  <div className="absolute inset-0 rounded-xl pointer-events-none"
                    style={{
                      background: "linear-gradient(90deg, transparent, rgba(59,130,246,0.1), transparent)",
                      animation: "shimmer 2s infinite",
                    }}
                  />
                )}
              </div>
            </div>

            {/* Submit Button */}
            <Button 
              type="submit" 
              className="w-full h-13 rounded-xl font-semibold text-base transition-all duration-300 relative overflow-hidden group"
              style={{
                background: "linear-gradient(135deg, #7c3aed 0%, #6366f1 50%, #3b82f6 100%)",
                boxShadow: "0 4px 25px rgba(124,58,237,0.4), 0 0 40px rgba(99,102,241,0.2)",
              }}
              disabled={loading}
            >
              {/* Button shine effect */}
              <div 
                className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                style={{
                  background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.2) 50%, transparent 100%)",
                  transform: "translateX(-100%)",
                  animation: "button-shine 2s infinite",
                }}
              />
              
              {loading ? (
                <div className="flex items-center gap-3 relative z-10">
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Launching...</span>
                  <Rocket className="w-4 h-4 animate-bounce" />
                </div>
              ) : (
                <div className="flex items-center gap-2 relative z-10">
                  <Rocket className="w-5 h-5" />
                  Enter the Galaxy
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </div>
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-violet-500/40 to-transparent" />
            <span className="text-xs text-slate-500 flex items-center gap-2">
              <Star className="w-3 h-3" />
              or
              <Star className="w-3 h-3" />
            </span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-blue-500/40 to-transparent" />
          </div>

          {/* Info */}
          <p className="text-xs text-slate-500 text-center flex items-center justify-center gap-2">
            <Sparkles className="w-3 h-3 text-violet-400/50" />
            New travelers will be automatically registered
            <Sparkles className="w-3 h-3 text-blue-400/50" />
          </p>
        </div>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-xs text-slate-600">
            By continuing, you agree to our{" "}
            <span className="text-violet-400/70 cursor-pointer hover:text-violet-400 transition-colors">Terms</span>
            {" "}&{" "}
            <span className="text-blue-400/70 cursor-pointer hover:text-blue-400 transition-colors">Privacy</span>
          </p>
        </div>

        {/* Tap robot hint */}
        <div className="mt-4 text-center">
          <p className="text-[10px] text-slate-600 animate-pulse">
            👆 Tap the robot for a surprise!
          </p>
        </div>
      </div>

      {/* Custom animations */}
      <style>{`
        @keyframes nebula-float {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(20px, -20px) scale(1.1); }
        }
        
        @keyframes twinkle {
          0%, 100% { opacity: 0.3; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.3); }
        }
        
        @keyframes shooting-star {
          0% { transform: translateX(0) translateY(0) rotate(-45deg); opacity: 1; }
          100% { transform: translateX(200px) translateY(200px) rotate(-45deg); opacity: 0; }
        }
        
        @keyframes float-particle {
          0%, 100% { transform: translateY(0) translateX(0); opacity: 0.5; }
          50% { transform: translateY(-30px) translateX(10px); opacity: 1; }
        }
        
        @keyframes gradient-shift {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        
        @keyframes button-shine {
          0% { transform: translateX(-100%); }
          50%, 100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
};

export default Auth;
