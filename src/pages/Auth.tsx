import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight, Loader2, TrendingUp, TrendingDown, Zap, Shield, Activity } from "lucide-react";

// Live ticker data
const tickerData = [
  { symbol: "BTC", price: 97542.80, change: 2.34 },
  { symbol: "TON", price: 6.85, change: 3.12 },
];

const LiveTicker = () => {
  const [prices, setPrices] = useState(tickerData);

  useEffect(() => {
    const interval = setInterval(() => {
      setPrices(prev => prev.map(item => ({
        ...item,
        price: item.price * (1 + (Math.random() - 0.5) * 0.002),
        change: item.change + (Math.random() - 0.5) * 0.1
      })));
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="absolute top-0 left-0 right-0 overflow-hidden bg-background/80 backdrop-blur-md border-b border-border">
      <div className="flex animate-scroll-left">
        {[...prices, ...prices].map((item, idx) => (
          <div key={idx} className="flex items-center gap-2 px-6 py-2 border-r border-border">
            <span className="text-xs font-bold text-foreground">{item.symbol}</span>
            <span className="text-xs font-mono text-primary">${item.price.toFixed(2)}</span>
            <span className={`text-xs flex items-center gap-0.5 ${item.change >= 0 ? 'text-success' : 'text-danger'}`}>
              {item.change >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {Math.abs(item.change).toFixed(2)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const FloatingChart = ({ delay = 0, left = "10%" }: { delay?: number; left?: string }) => {
  const [points, setPoints] = useState<number[]>([50, 45, 55, 48, 60, 52, 58, 65, 55, 70]);

  useEffect(() => {
    const interval = setInterval(() => {
      setPoints(prev => {
        const newPoints = [...prev.slice(1), prev[prev.length - 1] + (Math.random() - 0.5) * 15];
        return newPoints.map(p => Math.max(20, Math.min(80, p)));
      });
    }, 800);
    return () => clearInterval(interval);
  }, []);

  const pathD = `M ${points.map((p, i) => `${i * 11},${100 - p}`).join(' L ')}`;

  return (
    <div 
      className="absolute opacity-10 animate-float-slow"
      style={{ left, top: `${20 + delay * 10}%`, animationDelay: `${delay}s` }}
    >
      <svg width="100" height="100" viewBox="0 0 100 100" className="stroke-primary">
        <path d={pathD} fill="none" strokeWidth="2" strokeLinecap="round" />
        <path d={`${pathD} L 99,100 L 0,100 Z`} fill="url(#chartGradientDark)" opacity="0.3" stroke="none" />
        <defs>
          <linearGradient id="chartGradientDark" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--primary))" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
};

const DataStream = () => {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {[...Array(8)].map((_, i) => (
        <div
          key={i}
          className="absolute w-px bg-gradient-to-b from-transparent via-muted-foreground/20 to-transparent animate-data-stream"
          style={{
            left: `${10 + i * 12}%`,
            height: '150px',
            animationDelay: `${i * 0.5}s`,
            animationDuration: `${2 + Math.random()}s`
          }}
        />
      ))}
    </div>
  );
};

const HolographicCard = ({ children }: { children: React.ReactNode }) => {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMousePos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100
    });
  };

  return (
    <div 
      className="relative group"
      onMouseMove={handleMouseMove}
    >
      {/* Subtle border glow effect */}
      <div 
        className="absolute -inset-[1px] rounded-2xl opacity-50 blur-sm transition-opacity group-hover:opacity-75"
        style={{
          background: `
            linear-gradient(
              ${mousePos.x}deg,
              hsl(var(--primary) / 0.3) 0%,
              hsl(var(--muted) / 0.2) 50%,
              hsl(var(--primary) / 0.3) 100%
            )
          `
        }}
      />
      
      {/* Scanning line effect */}
      <div className="absolute inset-0 rounded-2xl overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-transparent to-transparent animate-scan" />
      </div>

      {/* Main card */}
      <div className="relative rounded-2xl bg-card/95 backdrop-blur-xl border border-border overflow-hidden">
        {/* Corner accents */}
        <div className="absolute top-0 left-0 w-8 h-8 border-l-2 border-t-2 border-primary/30 rounded-tl-2xl" />
        <div className="absolute top-0 right-0 w-8 h-8 border-r-2 border-t-2 border-primary/30 rounded-tr-2xl" />
        <div className="absolute bottom-0 left-0 w-8 h-8 border-l-2 border-b-2 border-primary/30 rounded-bl-2xl" />
        <div className="absolute bottom-0 right-0 w-8 h-8 border-r-2 border-b-2 border-primary/30 rounded-br-2xl" />
        
        {children}
      </div>
    </div>
  );
};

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
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background relative overflow-hidden">
      {/* Live Ticker */}
      <LiveTicker />

      {/* Grid Background */}
      <div 
        className="fixed inset-0 opacity-[0.03]"
        style={{
          backgroundImage: `
            linear-gradient(hsl(var(--muted-foreground)) 1px, transparent 1px),
            linear-gradient(90deg, hsl(var(--muted-foreground)) 1px, transparent 1px)
          `,
          backgroundSize: '50px 50px'
        }}
      />

      {/* Floating Charts */}
      <FloatingChart delay={0} left="5%" />
      <FloatingChart delay={1} left="85%" />
      <FloatingChart delay={2} left="70%" />

      {/* Data Streams */}
      <DataStream />

      {/* Radial Glow */}
      <div className="fixed inset-0 bg-gradient-radial from-muted/30 via-transparent to-transparent" />

      {/* Content */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center mt-12">
        {/* Terminal Header */}
        <div className="w-full mb-6 flex items-center justify-center gap-3">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-danger/80" />
            <div className="w-3 h-3 rounded-full bg-warning/80" />
            <div className="w-3 h-3 rounded-full bg-success/80" />
          </div>
          <div className="flex-1 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
          <span className="text-xs text-muted-foreground font-mono">NEXUS_TERMINAL_v3.0</span>
          <div className="flex-1 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
        </div>

        {/* Logo Section */}
        <div className="mb-8 text-center">
          <div className="relative w-20 h-20 mx-auto mb-6">
            {/* Rotating ring */}
            <div className="absolute inset-0 rounded-full border-2 border-dashed border-border animate-spin-slow" />
            <div className="absolute inset-2 rounded-full border border-primary/50 animate-pulse" />
            
            {/* Core */}
            <div className="absolute inset-4 rounded-xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center shadow-lg shadow-primary/30">
              <Activity className="w-8 h-8 text-primary-foreground" />
            </div>

            {/* Orbiting dots */}
            <div className="absolute inset-0 animate-spin-slow" style={{ animationDuration: '8s' }}>
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-primary" />
            </div>
            <div className="absolute inset-0 animate-spin-slow" style={{ animationDuration: '12s', animationDirection: 'reverse' }}>
              <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-muted-foreground" />
            </div>
          </div>
          
          {/* Title */}
          <h1 className="text-4xl font-black mb-3 relative">
            <span className="bg-gradient-to-r from-foreground via-primary to-foreground bg-clip-text text-transparent animate-gradient bg-[length:200%_auto]">
              NEXUS
            </span>
            <span className="absolute inset-0 bg-gradient-to-r from-foreground via-primary to-foreground bg-clip-text text-transparent opacity-50 animate-glitch">
              NEXUS
            </span>
          </h1>
          
          {/* Typewriter tagline */}
          <div className="flex items-center justify-center gap-2">
            <Zap className="w-4 h-4 text-primary animate-pulse" />
            <p className="text-sm font-mono text-muted-foreground tracking-wider">
              <span className="animate-typewriter">INITIALIZE_TRADING_PROTOCOL</span>
              <span className="animate-blink">_</span>
            </p>
            <Zap className="w-4 h-4 text-primary animate-pulse" />
          </div>
        </div>

        {/* Login Card */}
        <HolographicCard>
          <div className="p-6">
            {/* Status bar */}
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-border">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-success animate-pulse" />
                <span className="text-xs font-mono text-muted-foreground">SYSTEM_ONLINE</span>
              </div>
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-mono text-muted-foreground">ENCRYPTED</span>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              {/* Email Input */}
              <div className="space-y-2">
                <label className="text-xs font-mono text-muted-foreground flex items-center gap-2">
                  <span className="text-primary">&gt;</span> USER_ID
                </label>
                <div className="relative group">
                  <div className={`absolute -inset-0.5 rounded-lg bg-gradient-to-r from-primary/50 to-primary/30 opacity-0 blur transition-opacity ${focusedField === 'email' ? 'opacity-50' : 'group-hover:opacity-30'}`} />
                  <input
                    type="text"
                    value={emailPrefix}
                    onChange={handleEmailChange}
                    onFocus={() => setFocusedField('email')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="username"
                    className="relative w-full h-12 px-4 pr-28 rounded-lg bg-secondary/50 text-foreground placeholder:text-muted-foreground/50 outline-none border border-border focus:border-primary/60 font-mono transition-all"
                    required
                    autoComplete="username"
                    spellCheck={false}
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-mono">
                    @gmail.com
                  </span>
                </div>
              </div>

              {/* Password Input */}
              <div className="space-y-2">
                <label className="text-xs font-mono text-muted-foreground flex items-center gap-2">
                  <span className="text-primary">&gt;</span> ACCESS_KEY
                </label>
                <div className="relative group">
                  <div className={`absolute -inset-0.5 rounded-lg bg-gradient-to-r from-primary/50 to-primary/30 opacity-0 blur transition-opacity ${focusedField === 'password' ? 'opacity-50' : 'group-hover:opacity-30'}`} />
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={handlePasswordChange}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    className="relative w-full h-12 pl-11 pr-4 rounded-lg bg-secondary/50 text-foreground placeholder:text-muted-foreground/50 outline-none border border-border focus:border-primary/60 font-mono transition-all"
                    required
                    minLength={6}
                  />
                </div>
              </div>

              {/* Submit Button */}
              <Button 
                type="submit" 
                className="relative w-full h-12 font-bold text-primary-foreground bg-primary hover:bg-primary/90 border-0 shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300 rounded-lg mt-4 overflow-hidden group"
                disabled={loading}
              >
                {/* Scan line effect on button */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                
                {loading ? (
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="font-mono">AUTHENTICATING...</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="font-mono tracking-wider">INITIALIZE</span>
                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </div>
                )}
              </Button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
              <span className="text-xs font-mono text-muted-foreground">PROTOCOL</span>
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
            </div>

            {/* Info */}
            <p className="text-xs font-mono text-muted-foreground text-center">
              [NEW_USERS_AUTO_REGISTERED]
            </p>
          </div>
        </HolographicCard>

        {/* Footer Stats */}
        <div className="mt-6 flex items-center gap-6 text-xs font-mono text-muted-foreground">
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            <span>24H VOL: $2.4B</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span>USERS: 142K</span>
          </div>
        </div>

        {/* Terms */}
        <div className="mt-4 text-center">
          <p className="text-xs text-muted-foreground/50 font-mono">
            BY_PROCEEDING_YOU_ACCEPT_{" "}
            <a href="#" className="text-primary/70 hover:text-primary underline">TERMS</a>
            {" & "}
            <a href="#" className="text-primary/70 hover:text-primary underline">PRIVACY</a>
          </p>
        </div>
      </div>

      {/* CSS Animations */}
      <style>{`
        @keyframes scroll-left {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .animate-scroll-left {
          animation: scroll-left 15s linear infinite;
        }
        @keyframes float-slow {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-20px); }
        }
        .animate-float-slow {
          animation: float-slow 6s ease-in-out infinite;
        }
        @keyframes data-stream {
          0% { transform: translateY(-100%); opacity: 0; }
          50% { opacity: 1; }
          100% { transform: translateY(100vh); opacity: 0; }
        }
        .animate-data-stream {
          animation: data-stream 3s linear infinite;
        }
        @keyframes scan {
          0% { transform: translateY(-100%); }
          100% { transform: translateY(100%); }
        }
        .animate-scan {
          animation: scan 3s linear infinite;
        }
        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spin-slow 20s linear infinite;
        }
        @keyframes gradient {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        .animate-gradient {
          animation: gradient 3s ease infinite;
        }
        @keyframes glitch {
          0%, 100% { clip-path: inset(0 0 0 0); transform: translateX(0); }
          20% { clip-path: inset(20% 0 60% 0); transform: translateX(-2px); }
          40% { clip-path: inset(40% 0 40% 0); transform: translateX(2px); }
          60% { clip-path: inset(60% 0 20% 0); transform: translateX(-1px); }
          80% { clip-path: inset(80% 0 0 0); transform: translateX(1px); }
        }
        .animate-glitch {
          animation: glitch 3s ease-in-out infinite;
        }
        @keyframes typewriter {
          from { width: 0; }
          to { width: 100%; }
        }
        .animate-typewriter {
          display: inline-block;
          overflow: hidden;
          white-space: nowrap;
          animation: typewriter 2s steps(30) forwards;
        }
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0; }
        }
        .animate-blink {
          animation: blink 1s step-end infinite;
        }
        .bg-gradient-radial {
          background: radial-gradient(circle at center, var(--tw-gradient-stops));
        }
      `}</style>
    </div>
  );
};

export default Auth;
