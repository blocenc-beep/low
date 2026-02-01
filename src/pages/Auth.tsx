import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Lock, ArrowRight, Loader2, TrendingUp, TrendingDown, Zap, Shield, Activity } from "lucide-react";

// Live ticker data with real tokens
const tickerData = [
  { symbol: "BTC", price: 97542.80, change: 2.34 },
  { symbol: "ETH", price: 3521.45, change: -1.23 },
  { symbol: "KCS", price: 12.85, change: 4.52 },
  { symbol: "BNB", price: 612.33, change: 0.89 },
  { symbol: "SOL", price: 178.92, change: 5.67 },
  { symbol: "XRP", price: 2.45, change: 3.21 },
  { symbol: "DOGE", price: 0.3842, change: -0.85 },
  { symbol: "ADA", price: 1.12, change: 1.45 },
  { symbol: "AVAX", price: 42.56, change: -2.12 },
  { symbol: "DOT", price: 8.92, change: 2.78 },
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
    <div className="absolute top-0 left-0 right-0 overflow-hidden bg-black/40 backdrop-blur-sm border-b border-emerald-500/20">
      <div className="flex animate-scroll-left">
        {[...prices, ...prices].map((item, idx) => (
          <div key={idx} className="flex items-center gap-2 px-6 py-2 border-r border-white/5">
            <span className="text-xs font-bold text-white/90">{item.symbol}</span>
            <span className="text-xs font-mono text-emerald-400">${item.price.toFixed(2)}</span>
            <span className={`text-xs flex items-center gap-0.5 ${item.change >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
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
      className="absolute opacity-20 animate-float-slow"
      style={{ left, top: `${20 + delay * 10}%`, animationDelay: `${delay}s` }}
    >
      <svg width="100" height="100" viewBox="0 0 100 100" className="stroke-emerald-400">
        <path d={pathD} fill="none" strokeWidth="2" strokeLinecap="round" />
        <path d={`${pathD} L 99,100 L 0,100 Z`} fill="url(#chartGradient)" opacity="0.3" stroke="none" />
        <defs>
          <linearGradient id="chartGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#10b981" />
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
          className="absolute w-px bg-gradient-to-b from-transparent via-emerald-500/30 to-transparent animate-data-stream"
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
      {/* Holographic border effect */}
      <div 
        className="absolute -inset-[1px] rounded-2xl opacity-75 blur-sm transition-opacity group-hover:opacity-100"
        style={{
          background: `
            linear-gradient(
              ${mousePos.x}deg,
              rgba(16, 185, 129, 0.5) 0%,
              rgba(6, 182, 212, 0.5) 25%,
              rgba(139, 92, 246, 0.5) 50%,
              rgba(236, 72, 153, 0.3) 75%,
              rgba(16, 185, 129, 0.5) 100%
            )
          `
        }}
      />
      
      {/* Scanning line effect */}
      <div className="absolute inset-0 rounded-2xl overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-500/10 via-transparent to-transparent animate-scan" />
      </div>

      {/* Main card */}
      <div className="relative rounded-2xl bg-black/80 backdrop-blur-xl border border-emerald-500/20 overflow-hidden">
        {/* Corner accents */}
        <div className="absolute top-0 left-0 w-8 h-8 border-l-2 border-t-2 border-emerald-500/50 rounded-tl-2xl" />
        <div className="absolute top-0 right-0 w-8 h-8 border-r-2 border-t-2 border-emerald-500/50 rounded-tr-2xl" />
        <div className="absolute bottom-0 left-0 w-8 h-8 border-l-2 border-b-2 border-emerald-500/50 rounded-bl-2xl" />
        <div className="absolute bottom-0 right-0 w-8 h-8 border-r-2 border-b-2 border-emerald-500/50 rounded-br-2xl" />
        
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
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#050508] relative overflow-hidden">
      {/* Live Ticker */}
      <LiveTicker />

      {/* Grid Background */}
      <div 
        className="fixed inset-0 opacity-20"
        style={{
          backgroundImage: `
            linear-gradient(rgba(16, 185, 129, 0.1) 1px, transparent 1px),
            linear-gradient(90deg, rgba(16, 185, 129, 0.1) 1px, transparent 1px)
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
      <div className="fixed inset-0 bg-gradient-radial from-emerald-900/20 via-transparent to-transparent" />

      {/* Content */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center mt-12">
        {/* Terminal Header */}
        <div className="w-full mb-6 flex items-center justify-center gap-3">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-red-500/80" />
            <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
            <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
          </div>
          <div className="flex-1 h-px bg-gradient-to-r from-transparent via-emerald-500/50 to-transparent" />
          <span className="text-xs text-emerald-500/70 font-mono">NEXUS_TERMINAL_v3.0</span>
          <div className="flex-1 h-px bg-gradient-to-r from-transparent via-emerald-500/50 to-transparent" />
        </div>

        {/* Logo Section */}
        <div className="mb-8 text-center">
          <div className="relative w-20 h-20 mx-auto mb-6">
            {/* Rotating ring */}
            <div className="absolute inset-0 rounded-full border-2 border-dashed border-emerald-500/30 animate-spin-slow" />
            <div className="absolute inset-2 rounded-full border border-emerald-500/50 animate-pulse" />
            
            {/* Core */}
            <div className="absolute inset-4 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/50">
              <Activity className="w-8 h-8 text-black" />
            </div>

            {/* Orbiting dots */}
            <div className="absolute inset-0 animate-spin-slow" style={{ animationDuration: '8s' }}>
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-emerald-400" />
            </div>
            <div className="absolute inset-0 animate-spin-slow" style={{ animationDuration: '12s', animationDirection: 'reverse' }}>
              <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-cyan-400" />
            </div>
          </div>
          
          {/* Title with glitch effect */}
          <h1 className="text-4xl font-black mb-3 relative">
            <span className="bg-gradient-to-r from-emerald-400 via-cyan-400 to-emerald-400 bg-clip-text text-transparent animate-gradient bg-[length:200%_auto]">
              NEXUS
            </span>
            <span className="absolute inset-0 bg-gradient-to-r from-emerald-400 via-cyan-400 to-emerald-400 bg-clip-text text-transparent opacity-50 animate-glitch">
              NEXUS
            </span>
          </h1>
          
          {/* Typewriter tagline */}
          <div className="flex items-center justify-center gap-2">
            <Zap className="w-4 h-4 text-emerald-400 animate-pulse" />
            <p className="text-sm font-mono text-emerald-300/80 tracking-wider">
              <span className="animate-typewriter">INITIALIZE_TRADING_PROTOCOL</span>
              <span className="animate-blink">_</span>
            </p>
            <Zap className="w-4 h-4 text-emerald-400 animate-pulse" />
          </div>
        </div>

        {/* Login Card */}
        <HolographicCard>
          <div className="p-6">
            {/* Status bar */}
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-emerald-500/20">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-mono text-emerald-400">SYSTEM_ONLINE</span>
              </div>
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-500/70" />
                <span className="text-xs font-mono text-emerald-500/70">ENCRYPTED</span>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              {/* Email Input */}
              <div className="space-y-2">
                <label className="text-xs font-mono text-emerald-400/80 flex items-center gap-2">
                  <span className="text-emerald-500">&gt;</span> USER_ID
                </label>
                <div className="relative group">
                  <div className={`absolute -inset-0.5 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 opacity-0 blur transition-opacity ${focusedField === 'email' ? 'opacity-50' : 'group-hover:opacity-30'}`} />
                  <input
                    type="text"
                    value={emailPrefix}
                    onChange={handleEmailChange}
                    onFocus={() => setFocusedField('email')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="username"
                    className="relative w-full h-12 px-4 pr-28 rounded-lg bg-black/60 text-emerald-100 placeholder:text-emerald-500/30 outline-none border border-emerald-500/30 focus:border-emerald-500/60 font-mono transition-all"
                    required
                    autoComplete="username"
                    spellCheck={false}
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-emerald-500/50 font-mono">
                    @gmail.com
                  </span>
                </div>
              </div>

              {/* Password Input */}
              <div className="space-y-2">
                <label className="text-xs font-mono text-emerald-400/80 flex items-center gap-2">
                  <span className="text-emerald-500">&gt;</span> ACCESS_KEY
                </label>
                <div className="relative group">
                  <div className={`absolute -inset-0.5 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 opacity-0 blur transition-opacity ${focusedField === 'password' ? 'opacity-50' : 'group-hover:opacity-30'}`} />
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500/50" />
                  <input
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={handlePasswordChange}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    className="relative w-full h-12 pl-11 pr-4 rounded-lg bg-black/60 text-emerald-100 placeholder:text-emerald-500/30 outline-none border border-emerald-500/30 focus:border-emerald-500/60 font-mono transition-all"
                    required
                    minLength={6}
                  />
                </div>
              </div>

              {/* Submit Button */}
              <Button 
                type="submit" 
                className="relative w-full h-12 font-bold text-black bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 border-0 shadow-lg shadow-emerald-500/25 hover:shadow-xl hover:shadow-emerald-500/40 transition-all duration-300 rounded-lg mt-4 overflow-hidden group"
                disabled={loading}
              >
                {/* Scan line effect on button */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                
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
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-emerald-500/30 to-transparent" />
              <span className="text-xs font-mono text-emerald-500/40">PROTOCOL</span>
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-emerald-500/30 to-transparent" />
            </div>

            {/* Info */}
            <p className="text-xs font-mono text-emerald-500/50 text-center">
              [NEW_USERS_AUTO_REGISTERED]
            </p>
          </div>
        </HolographicCard>

        {/* Footer Stats */}
        <div className="mt-6 flex items-center gap-6 text-xs font-mono text-emerald-500/50">
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>24H VOL: $2.4B</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
            <span>USERS: 142K</span>
          </div>
        </div>

        {/* Terms */}
        <div className="mt-4 text-center">
          <p className="text-xs text-emerald-500/30 font-mono">
            BY_PROCEEDING_YOU_ACCEPT_{" "}
            <span className="text-emerald-400/50 cursor-pointer hover:text-emerald-400 transition-colors">TERMS</span>
            {" & "}
            <span className="text-emerald-400/50 cursor-pointer hover:text-emerald-400 transition-colors">PRIVACY</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
