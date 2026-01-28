import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, ArrowRight, Check } from "lucide-react";

// Import robot images
import cuteRobotGreen from "@/assets/cute-robot-green.png";
import cuteRobotBlue from "@/assets/cute-robot-blue.png";
import cuteRobotPink from "@/assets/cute-robot-pink.png";
import yellowRobot from "@/assets/yellow-robot.png";

// Robot options
const ROBOTS = [
  { id: "green", src: cuteRobotGreen, name: "Nexo" },
  { id: "blue", src: cuteRobotBlue, name: "Byte" },
  { id: "pink", src: cuteRobotPink, name: "Luna" },
  { id: "yellow", src: yellowRobot, name: "Goldie" },
];

// Generate stars once outside component to prevent re-renders
const generateStars = (count: number) => {
  return [...Array(count)].map((_, i) => ({
    id: i,
    width: Math.random() * 2.5 + 0.5,
    left: Math.random() * 100,
    top: Math.random() * 100,
    delay: Math.random() * 5,
    duration: Math.random() * 3 + 2,
    opacity: Math.random() * 0.7 + 0.3,
  }));
};

const generateShootingStars = () => {
  return [...Array(3)].map((_, i) => ({
    id: i,
    startX: Math.random() * 50 + 10,
    startY: Math.random() * 30,
    delay: i * 4 + Math.random() * 2,
  }));
};

const stars = generateStars(120);
const shootingStars = generateShootingStars();

const Auth = () => {
  const [emailPrefix, setEmailPrefix] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedRobot, setSelectedRobot] = useState("green");
  const navigate = useNavigate();

  // Full email with @gmail.com suffix
  const email = emailPrefix ? `${emailPrefix}@gmail.com` : "";

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Remove any @ or domain the user might type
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

  const currentRobot = ROBOTS.find(r => r.id === selectedRobot) || ROBOTS[0];

  return (
    <div className="min-h-screen bg-[#0a0a0f] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Enhanced Galaxy Background */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Deep space gradient */}
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-950/40 via-purple-950/20 via-50% to-[#0a0a0f]" />
        
        {/* Milky way band */}
        <div 
          className="absolute inset-0 opacity-15"
          style={{
            background: "linear-gradient(135deg, transparent 30%, rgba(34, 197, 94, 0.1) 45%, rgba(16, 185, 129, 0.08) 50%, rgba(34, 197, 94, 0.1) 55%, transparent 70%)",
          }}
        />
        
        {/* Static Stars */}
        {stars.map((star) => (
          <div
            key={star.id}
            className="absolute rounded-full bg-white"
            style={{
              width: star.width + "px",
              height: star.width + "px",
              left: star.left + "%",
              top: star.top + "%",
              opacity: star.opacity,
              animation: `twinkle ${star.duration}s ease-in-out ${star.delay}s infinite`,
            }}
          />
        ))}

        {/* Shooting Stars */}
        {shootingStars.map((star) => (
          <div
            key={star.id}
            className="absolute w-1 h-1 bg-white rounded-full"
            style={{
              left: star.startX + "%",
              top: star.startY + "%",
              boxShadow: "0 0 6px 2px rgba(255,255,255,0.6)",
              animation: `shootingStar 3s linear ${star.delay}s infinite`,
            }}
          />
        ))}
        
        {/* Nebula clouds - Green themed */}
        <div className="absolute -top-20 -left-20 w-[500px] h-[500px] bg-emerald-600/15 rounded-full blur-[120px] animate-pulse" style={{ animationDuration: "8s" }} />
        <div className="absolute top-1/4 -right-20 w-[400px] h-[400px] bg-teal-600/12 rounded-full blur-[100px] animate-pulse" style={{ animationDuration: "10s" }} />
        <div className="absolute -bottom-20 left-1/4 w-[450px] h-[450px] bg-green-500/10 rounded-full blur-[110px] animate-pulse" style={{ animationDuration: "12s" }} />
        
        {/* Star cluster */}
        <div className="absolute top-20 right-20 w-32 h-32">
          {[...Array(8)].map((_, i) => (
            <div
              key={i}
              className="absolute w-1 h-1 bg-white rounded-full"
              style={{
                left: 40 + Math.cos(i * 0.8) * 30 + "%",
                top: 40 + Math.sin(i * 0.8) * 30 + "%",
                opacity: 0.8,
                animation: `twinkle ${1 + i * 0.2}s ease-in-out infinite`,
              }}
            />
          ))}
        </div>
      </div>

      {/* CSS Keyframes */}
      <style>{`
        @keyframes twinkle {
          0%, 100% { opacity: 0.3; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.2); }
        }
        @keyframes shootingStar {
          0% { transform: translate(0, 0) rotate(45deg); opacity: 1; }
          70% { opacity: 1; }
          100% { transform: translate(300px, 300px) rotate(45deg); opacity: 0; }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }
        @keyframes glow {
          0%, 100% { box-shadow: 0 0 20px rgba(34, 197, 94, 0.3); }
          50% { box-shadow: 0 0 40px rgba(34, 197, 94, 0.5); }
        }
      `}</style>

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* Animated Robot */}
        <div 
          className="mb-2 relative"
          style={{ animation: "float 3s ease-in-out infinite" }}
        >
          {/* Glow effect behind robot */}
          <div className="absolute inset-0 bg-emerald-500/20 rounded-full blur-3xl scale-125" />
          <img 
            src={currentRobot.src} 
            alt={currentRobot.name}
            className="w-28 h-28 object-contain relative z-10"
          />
        </div>

        {/* Robot Selector */}
        <div className="flex gap-2 mb-4">
          {ROBOTS.map((robot) => (
            <button
              key={robot.id}
              onClick={() => setSelectedRobot(robot.id)}
              className={`relative w-12 h-12 rounded-xl border-2 transition-all duration-300 overflow-hidden ${
                selectedRobot === robot.id
                  ? "border-primary bg-primary/20 scale-110"
                  : "border-white/10 bg-white/5 hover:border-white/30"
              }`}
            >
              <img 
                src={robot.src} 
                alt={robot.name}
                className="w-full h-full object-contain p-1"
              />
              {selectedRobot === robot.id && (
                <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-primary rounded-full flex items-center justify-center">
                  <Check className="w-2.5 h-2.5 text-primary-foreground" />
                </div>
              )}
            </button>
          ))}
        </div>

        {/* Header */}
        <div className="text-center mb-5 animate-fade-in">
          <h1 className="text-2xl font-bold text-white mb-1 tracking-tight">
            Nexus Trade
          </h1>
          <p className="text-sm text-white/50">
            Your gateway to smart trading
          </p>
        </div>

        {/* Login Card - Glassmorphism */}
        <div className="w-full bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 shadow-2xl animate-scale-in">
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Email Input with @gmail.com suffix */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium text-white/40 uppercase tracking-widest">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                <Input
                  type="text"
                  placeholder="username"
                  value={emailPrefix}
                  onChange={handleEmailChange}
                  className="pl-10 pr-[100px] h-12 bg-white/[0.03] border-white/10 rounded-xl text-white placeholder:text-white/25 focus:border-primary/50 focus:ring-primary/20 transition-all"
                  required
                />
                <div className="absolute right-0 top-0 h-full flex items-center pr-3 pointer-events-none">
                  <span className="text-sm text-white/40 bg-white/5 px-2 py-1 rounded-md">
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
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 h-12 bg-white/[0.03] border-white/10 rounded-xl text-white placeholder:text-white/25 focus:border-primary/50 focus:ring-primary/20 transition-all"
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Submit Button - Green gradient */}
            <Button 
              type="submit" 
              className="w-full h-12 bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-400 hover:to-green-400 text-white font-bold rounded-xl mt-2 shadow-lg shadow-emerald-500/25 transition-all duration-300"
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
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
            <span className="text-[10px] text-white/30 uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          {/* Info */}
          <p className="text-[11px] text-white/35 text-center">
            New users will be automatically registered
          </p>
        </div>

        {/* Footer */}
        <div className="mt-5 text-center">
          <p className="text-[10px] text-white/25">
            By continuing, you agree to our{" "}
            <span className="text-primary/70 cursor-pointer hover:text-primary transition-colors">Terms of Service</span>
            {" "}and{" "}
            <span className="text-primary/70 cursor-pointer hover:text-primary transition-colors">Privacy Policy</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
