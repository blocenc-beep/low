import { useState, useEffect, useCallback, useRef } from "react";
import { 
  Pickaxe, Zap, Play, Pause, TrendingUp, Clock, DollarSign, 
  Eye, Sparkles, ArrowLeft, Cpu, Activity,
  ChevronRight, Star, Flame, Timer, Gauge, Server, Atom, Factory,
  ShoppingCart, Check, Coins, ChevronDown, Rocket
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import { PrecisionTimer } from "./PrecisionTimer";
import { useAdWatchProgress } from "@/hooks/useAdWatchProgress";
import { toast } from "sonner";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

interface MiningSession {
  id: string;
  hash_rate: number;
  purchased_hash_rate: number;
  is_active: boolean;
  started_at: string | null;
  ends_at: string | null;
  total_mined: number;
  boosts_used: number;
  mining_token_id: string | null;
}

interface MineableToken {
  id: string;
  token_id: string;
  reward_rate: number;
  difficulty_multiplier: number;
  is_active: boolean;
  token: {
    id: string;
    name: string;
    symbol: string;
    logo_url: string | null;
    current_price: number;
  };
}

interface MiningUpgrade {
  id: string;
  name: string;
  price: number;
  hash_rate_boost: number;
  duration_days: number | null;
  tier: number;
  icon: string;
}

interface UserUpgrade {
  id: string;
  upgrade_id: string;
  is_active: boolean;
  expires_at: string | null;
}

const MINING_DURATION_MS = 4 * 60 * 60 * 1000; // 4 hours
const BASE_HASH_RATE = 100; // H/s

const HASH_RATE_PACKAGES = [
  { hashRate: 500, price: 5, popular: false },
  { hashRate: 2000, price: 15, popular: true },
  { hashRate: 5000, price: 35, popular: false },
  { hashRate: 15000, price: 90, popular: false },
  { hashRate: 50000, price: 250, popular: false },
];

const getTierIcon = (icon: string) => {
  switch (icon) {
    case 'zap': return Zap;
    case 'cpu': return Cpu;
    case 'flame': return Flame;
    case 'server': return Server;
    case 'rocket': return Rocket;
    case 'factory': return Factory;
    case 'atom': return Atom;
    default: return Cpu;
  }
};

const getTierColor = (tier: number) => {
  switch (tier) {
    case 1: return 'from-slate-500 to-slate-600';
    case 2: return 'from-emerald-500 to-emerald-600';
    case 3: return 'from-violet-500 to-purple-600';
    case 4: return 'from-orange-500 to-amber-600';
    case 5: return 'from-pink-500 to-rose-600';
    default: return 'from-slate-500 to-slate-600';
  }
};

const getTierBorder = (tier: number) => {
  switch (tier) {
    case 1: return 'border-slate-500/30';
    case 2: return 'border-emerald-500/30';
    case 3: return 'border-violet-500/30';
    case 4: return 'border-orange-500/30';
    case 5: return 'border-pink-500/30';
    default: return 'border-slate-500/30';
  }
};

export const MiningPage = ({ onBack, userId, balance, onBalanceChange }: MiningPageProps) => {
  const [session, setSession] = useState<MiningSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentEarnings, setCurrentEarnings] = useState(0);
  const [hashRate, setHashRate] = useState(BASE_HASH_RATE);
  const [hashCount, setHashCount] = useState(0);
  const [showAdModal, setShowAdModal] = useState(false);
  const [mineableTokens, setMineableTokens] = useState<MineableToken[]>([]);
  const [selectedToken, setSelectedToken] = useState<MineableToken | null>(null);
  const [showTokenSelector, setShowTokenSelector] = useState(false);
  const [upgrades, setUpgrades] = useState<MiningUpgrade[]>([]);
  const [userUpgrades, setUserUpgrades] = useState<UserUpgrade[]>([]);
  const [activeTab, setActiveTab] = useState<'mine' | 'upgrade' | 'hashrate'>('mine');
  const [purchasingUpgrade, setPurchasingUpgrade] = useState<string | null>(null);
  const [purchasingHashRate, setPurchasingHashRate] = useState<number | null>(null);
  const animationRef = useRef<number>();
  const lastTickRef = useRef<number>(Date.now());
  
  const { 
    adsWatched, 
    cooldownUntil, 
    incrementAdWatch, 
    clearCooldown 
  } = useAdWatchProgress(userId);

  // Load mineable tokens
  const loadMineableTokens = useCallback(async () => {
    const { data, error } = await supabase
      .from('mineable_tokens')
      .select(`
        id, token_id, reward_rate, difficulty_multiplier, is_active,
        tokens:token_id (id, name, symbol, logo_url, current_price)
      `)
      .eq('is_active', true);

    if (!error && data) {
      const tokens = data.map(t => ({
        ...t,
        token: t.tokens as any
      }));
      setMineableTokens(tokens);
      if (tokens.length > 0 && !selectedToken) {
        setSelectedToken(tokens[0]);
      }
    }
  }, [selectedToken]);

  // Load upgrades
  const loadUpgrades = useCallback(async () => {
    const { data } = await supabase
      .from('mining_upgrades')
      .select('*')
      .order('tier', { ascending: true })
      .order('price', { ascending: true });

    if (data) {
      setUpgrades(data as MiningUpgrade[]);
    }
  }, []);

  // Load user upgrades
  const loadUserUpgrades = useCallback(async () => {
    if (!userId) return;

    const { data } = await supabase
      .from('user_mining_upgrades')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true);

    if (data) {
      setUserUpgrades(data as UserUpgrade[]);
    }
  }, [userId]);

  // Load session
  const loadSession = useCallback(async () => {
    if (!userId) {
      setIsLoading(false);
      return;
    }

    try {
      const { data: existingSession, error } = await supabase
        .from('mining_sessions')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;

      if (existingSession) {
        const now = new Date();
        if (existingSession.is_active && existingSession.ends_at) {
          const endsAt = new Date(existingSession.ends_at);
          if (now > endsAt) {
            await collectEarnings(existingSession as MiningSession);
          } else {
            setSession(existingSession as MiningSession);
            const totalHash = Number(existingSession.hash_rate) + Number(existingSession.purchased_hash_rate || 0);
            setHashRate(totalHash);
            setCurrentEarnings(Number(existingSession.total_mined));
            
            // Set selected token if mining
            if (existingSession.mining_token_id) {
              const token = mineableTokens.find(t => t.token_id === existingSession.mining_token_id);
              if (token) setSelectedToken(token);
            }
          }
        } else {
          setSession(existingSession as MiningSession);
          const totalHash = Number(existingSession.hash_rate) + Number(existingSession.purchased_hash_rate || 0);
          setHashRate(totalHash);
          setCurrentEarnings(Number(existingSession.total_mined));
        }
      } else {
        const { data: newSession, error: createError } = await supabase
          .from('mining_sessions')
          .insert({
            user_id: userId,
            hash_rate: BASE_HASH_RATE,
            purchased_hash_rate: 0,
            is_active: false,
            total_mined: 0,
            boosts_used: 0
          })
          .select()
          .single();

        if (createError) throw createError;
        setSession(newSession as MiningSession);
      }
    } catch (err) {
      console.error('Error loading mining session:', err);
    } finally {
      setIsLoading(false);
    }
  }, [userId, mineableTokens]);

  // Calculate earnings per hash based on selected token
  const getEarningsPerHash = useCallback(() => {
    if (!selectedToken) return 0.000001;
    return selectedToken.reward_rate / selectedToken.difficulty_multiplier;
  }, [selectedToken]);

  const collectEarnings = async (sess: MiningSession) => {
    if (!userId) return;

    const earnings = Number(sess.total_mined);
    if (earnings > 0 && selectedToken) {
      // Add tokens to user holdings instead of balance
      const { data: holding } = await supabase
        .from('holdings')
        .select('*')
        .eq('user_id', userId)
        .eq('token_id', selectedToken.token_id)
        .maybeSingle();

      if (holding) {
        await supabase
          .from('holdings')
          .update({ amount: Number(holding.amount) + earnings })
          .eq('id', holding.id);
      } else {
        await supabase
          .from('holdings')
          .insert({
            user_id: userId,
            token_id: selectedToken.token_id,
            amount: earnings,
            buy_price: selectedToken.token.current_price
          });
      }

      // Record earning
      await supabase
        .from('mining_earnings')
        .insert({
          user_id: userId,
          session_id: sess.id,
          amount: earnings,
          source: 'mining'
        });

      toast.success(`Collected ${formatNumber(earnings)} ${selectedToken.token.symbol} from mining!`);
    }

    // Reset session
    await supabase
      .from('mining_sessions')
      .update({
        is_active: false,
        started_at: null,
        ends_at: null,
        total_mined: 0,
        mining_token_id: null
      })
      .eq('id', sess.id);

    setSession(prev => prev ? {
      ...prev,
      is_active: false,
      started_at: null,
      ends_at: null,
      total_mined: 0,
      mining_token_id: null
    } : null);
    setCurrentEarnings(0);
  };

  // Start mining
  const startMining = async () => {
    if (!session || !userId || !selectedToken) {
      toast.error('Please select a token to mine');
      return;
    }

    const now = new Date();
    const endsAt = new Date(now.getTime() + MINING_DURATION_MS);

    const { error } = await supabase
      .from('mining_sessions')
      .update({
        is_active: true,
        started_at: now.toISOString(),
        ends_at: endsAt.toISOString(),
        mining_token_id: selectedToken.token_id
      })
      .eq('id', session.id);

    if (error) {
      toast.error('Failed to start mining');
      return;
    }

    setSession(prev => prev ? {
      ...prev,
      is_active: true,
      started_at: now.toISOString(),
      ends_at: endsAt.toISOString(),
      mining_token_id: selectedToken.token_id
    } : null);

    toast.success(`Started mining ${selectedToken.token.symbol}! ⛏️`);
  };

  const stopMining = async () => {
    if (!session) return;
    await collectEarnings(session);
  };

  // Purchase hash rate
  const purchaseHashRate = async (hashRateAmount: number, price: number) => {
    if (!userId || !session) return;
    if (balance < price) {
      toast.error('Insufficient balance');
      return;
    }

    setPurchasingHashRate(hashRateAmount);

    try {
      // Deduct balance
      const newBalance = balance - price;
      await supabase
        .from('profiles')
        .update({ balance: newBalance })
        .eq('id', userId);

      // Add hash rate
      const newPurchasedHashRate = Number(session.purchased_hash_rate || 0) + hashRateAmount;
      await supabase
        .from('mining_sessions')
        .update({ purchased_hash_rate: newPurchasedHashRate })
        .eq('id', session.id);

      setSession(prev => prev ? { ...prev, purchased_hash_rate: newPurchasedHashRate } : null);
      setHashRate(prev => prev + hashRateAmount);
      onBalanceChange?.(newBalance);

      toast.success(`+${formatNumber(hashRateAmount)} H/s purchased!`);
    } catch (err) {
      toast.error('Purchase failed');
    } finally {
      setPurchasingHashRate(null);
    }
  };

  // Purchase upgrade
  const purchaseUpgrade = async (upgrade: MiningUpgrade) => {
    if (!userId || !session) return;
    if (balance < upgrade.price) {
      toast.error('Insufficient balance');
      return;
    }

    // Check if already owned (for permanent upgrades)
    const alreadyOwned = userUpgrades.some(u => u.upgrade_id === upgrade.id);
    if (alreadyOwned && !upgrade.duration_days) {
      toast.error('You already own this upgrade');
      return;
    }

    setPurchasingUpgrade(upgrade.id);

    try {
      const newBalance = balance - upgrade.price;
      await supabase
        .from('profiles')
        .update({ balance: newBalance })
        .eq('id', userId);

      const expiresAt = upgrade.duration_days 
        ? new Date(Date.now() + upgrade.duration_days * 24 * 60 * 60 * 1000).toISOString()
        : null;

      await supabase
        .from('user_mining_upgrades')
        .insert({
          user_id: userId,
          upgrade_id: upgrade.id,
          is_active: true,
          expires_at: expiresAt
        });

      // Update session hash rate
      const newHashRate = Number(session.hash_rate) + upgrade.hash_rate_boost;
      await supabase
        .from('mining_sessions')
        .update({ hash_rate: newHashRate })
        .eq('id', session.id);

      setSession(prev => prev ? { ...prev, hash_rate: newHashRate } : null);
      setHashRate(prev => prev + upgrade.hash_rate_boost);
      onBalanceChange?.(newBalance);
      loadUserUpgrades();

      toast.success(`${upgrade.name} activated! +${formatNumber(upgrade.hash_rate_boost)} H/s`);
    } catch (err) {
      toast.error('Purchase failed');
    } finally {
      setPurchasingUpgrade(null);
    }
  };

  // Real-time mining simulation
  useEffect(() => {
    if (!session?.is_active || !session.started_at || !selectedToken) return;

    const earningsPerHash = getEarningsPerHash();

    const tick = () => {
      const now = Date.now();
      const elapsed = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;

      const hashes = hashRate * elapsed;
      const earnings = hashes * earningsPerHash;

      setHashCount(prev => prev + Math.floor(hashes));
      setCurrentEarnings(prev => {
        const newEarnings = prev + earnings;
        if (Math.floor(prev * 100) !== Math.floor(newEarnings * 100)) {
          updateEarningsInDB(newEarnings);
        }
        return newEarnings;
      });

      animationRef.current = requestAnimationFrame(tick);
    };

    lastTickRef.current = Date.now();
    animationRef.current = requestAnimationFrame(tick);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [session?.is_active, hashRate, selectedToken, getEarningsPerHash]);

  const updateEarningsInDB = async (earnings: number) => {
    if (!session) return;
    await supabase
      .from('mining_sessions')
      .update({ total_mined: earnings })
      .eq('id', session.id);
  };

  // Watch ad for boost
  const startWatchingAd = () => {
    if (cooldownUntil || adsWatched >= 10) return;
    setShowAdModal(true);
  };

  const handleAdComplete = async () => {
    setShowAdModal(false);
    const result = await incrementAdWatch();
    
    if (result.success) {
      if (result.reward) {
        toast.success(`🎉 Cycle complete! +$${result.reward} bonus added!`);
      } else {
        const boostMultiplier = 1 + (0.1 * result.newCount);
        const baseHash = Number(session?.hash_rate || BASE_HASH_RATE) + Number(session?.purchased_hash_rate || 0);
        setHashRate(baseHash * boostMultiplier);
        toast.success(`Hash rate boosted! ${result.newCount}/10 ads watched`);
      }
    }
  };

  useEffect(() => {
    loadMineableTokens();
    loadUpgrades();
  }, [loadMineableTokens, loadUpgrades]);

  useEffect(() => {
    if (mineableTokens.length > 0) {
      loadSession();
      loadUserUpgrades();
    }
  }, [loadSession, loadUserUpgrades, mineableTokens.length]);

  const miningProgress = session?.started_at && session?.ends_at
    ? ((Date.now() - new Date(session.started_at).getTime()) / MINING_DURATION_MS) * 100
    : 0;

  const earningsPerHash = getEarningsPerHash();
  const hourlyEarnings = hashRate * 3600 * earningsPerHash;
  const dailyEarnings = hashRate * 86400 * earningsPerHash;

  if (!userId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <Pickaxe className="w-16 h-16 text-amber-400/50 mb-4" />
        <h2 className="text-xl font-bold mb-2">Login Required</h2>
        <p className="text-sm text-muted-foreground text-center">Please login to start mining</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-xl border-b border-border">
        <div className="flex items-center justify-between p-4">
          <button 
            onClick={onBack}
            className="w-10 h-10 rounded-xl bg-card border border-border flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-bold">Cloud Mining</h1>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20">
            <DollarSign className="w-4 h-4 text-primary" />
            <span className="text-sm font-bold text-primary">{formatNumber(balance)}</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex px-4 pb-3 gap-2">
          {[
            { id: 'mine', label: 'Mine', icon: Pickaxe },
            { id: 'hashrate', label: 'Buy Power', icon: Zap },
            { id: 'upgrade', label: 'Upgrades', icon: Rocket },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex-1 py-2.5 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2",
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {activeTab === 'mine' && (
          <>
            {/* Token Selector */}
            <div 
              onClick={() => !session?.is_active && setShowTokenSelector(true)}
              className={cn(
                "p-4 rounded-2xl border transition-all",
                session?.is_active 
                  ? "bg-muted/50 border-border cursor-not-allowed opacity-60"
                  : "bg-card border-border hover:border-primary/50 cursor-pointer"
              )}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 flex items-center justify-center">
                    {selectedToken?.token.logo_url ? (
                      <img src={selectedToken.token.logo_url} className="w-8 h-8 rounded-lg" />
                    ) : (
                      <Coins className="w-6 h-6 text-amber-400" />
                    )}
                  </div>
                  <div>
                    <p className="font-semibold">{selectedToken?.token.name || 'Select Token'}</p>
                    <p className="text-sm text-muted-foreground">
                      {selectedToken ? `$${formatPrice(selectedToken.token.current_price)} • ${selectedToken.reward_rate} reward` : 'Choose a token to mine'}
                    </p>
                  </div>
                </div>
                {!session?.is_active && <ChevronDown className="w-5 h-5 text-muted-foreground" />}
              </div>
            </div>

            {/* Mining Stats Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-600/20 via-orange-600/10 to-amber-700/20 border border-amber-500/20 p-5">
              <div className="absolute -top-20 -right-20 w-40 h-40 bg-amber-500/10 rounded-full blur-3xl" />
              
              <div className="relative">
                {/* Mining Animation */}
                <div className="flex items-center justify-center mb-5">
                  <div className={cn(
                    "relative w-28 h-28 rounded-full bg-gradient-to-br from-amber-500/30 to-orange-600/20 flex items-center justify-center",
                    session?.is_active && "animate-pulse"
                  )}>
                    <div className={cn(
                      "absolute inset-2 rounded-full bg-gradient-to-br from-amber-600/40 to-orange-700/30 flex items-center justify-center",
                      session?.is_active && "animate-spin"
                    )} style={{ animationDuration: '3s' }}>
                      <div className="absolute inset-3 rounded-full bg-background/80 backdrop-blur-sm flex items-center justify-center">
                        <Pickaxe className={cn(
                          "w-10 h-10 text-amber-400",
                          session?.is_active && "animate-bounce"
                        )} style={{ animationDuration: '0.5s' }} />
                      </div>
                    </div>
                    
                    {session?.is_active && (
                      <>
                        <div className="absolute top-2 left-4 w-2 h-2 bg-amber-400 rounded-full animate-ping" />
                        <div className="absolute bottom-4 right-2 w-1.5 h-1.5 bg-orange-400 rounded-full animate-ping" style={{ animationDelay: '0.5s' }} />
                      </>
                    )}
                  </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-black/20 backdrop-blur-sm rounded-xl p-3 text-center border border-white/5">
                    <Gauge className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                    <p className="text-lg font-bold tabular-nums">{formatNumber(hashRate)}</p>
                    <p className="text-[10px] text-muted-foreground uppercase">H/s</p>
                  </div>
                  <div className="bg-black/20 backdrop-blur-sm rounded-xl p-3 text-center border border-white/5">
                    <Coins className="w-4 h-4 text-primary mx-auto mb-1" />
                    <p className="text-lg font-bold text-primary tabular-nums">{currentEarnings.toFixed(4)}</p>
                    <p className="text-[10px] text-muted-foreground uppercase">{selectedToken?.token.symbol || 'Tokens'}</p>
                  </div>
                  <div className="bg-black/20 backdrop-blur-sm rounded-xl p-3 text-center border border-white/5">
                    <Activity className="w-4 h-4 text-sky-400 mx-auto mb-1" />
                    <p className="text-lg font-bold text-sky-400 tabular-nums">{formatNumber(hashCount)}</p>
                    <p className="text-[10px] text-muted-foreground uppercase">Hashes</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Mining Control */}
            <div className="bg-card rounded-2xl border border-border p-4 space-y-4">
              {session?.is_active ? (
                <>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-primary rounded-full animate-pulse" />
                      <span className="text-sm font-semibold text-primary">Mining {selectedToken?.token.symbol}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Timer className="w-4 h-4" />
                      {session.ends_at && (
                        <PrecisionTimer
                          targetTime={new Date(session.ends_at).getTime()}
                          format="cooldown"
                          onComplete={() => collectEarnings(session)}
                        />
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Progress</span>
                      <span>{Math.min(100, miningProgress).toFixed(1)}%</span>
                    </div>
                    <Progress value={Math.min(100, miningProgress)} className="h-2" />
                  </div>

                  <button
                    onClick={stopMining}
                    className="w-full h-12 bg-destructive hover:bg-destructive/90 text-destructive-foreground font-bold rounded-xl transition-all flex items-center justify-center gap-2"
                  >
                    <Pause className="w-5 h-5" />
                    Stop & Collect {currentEarnings.toFixed(4)} {selectedToken?.token.symbol}
                  </button>
                </>
              ) : (
                <>
                  <div className="text-center py-2">
                    <h3 className="font-bold mb-1">Ready to Mine</h3>
                    <p className="text-sm text-muted-foreground">~{formatNumber(hourlyEarnings)} {selectedToken?.token.symbol || 'tokens'}/hour</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-xl bg-muted/50 text-center">
                      <Clock className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                      <p className="text-sm font-bold">4 Hours</p>
                      <p className="text-[10px] text-muted-foreground">Duration</p>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/50 text-center">
                      <TrendingUp className="w-4 h-4 text-primary mx-auto mb-1" />
                      <p className="text-sm font-bold">{formatNumber(dailyEarnings)}</p>
                      <p className="text-[10px] text-muted-foreground">Daily Est.</p>
                    </div>
                  </div>

                  <button
                    onClick={startMining}
                    disabled={!selectedToken}
                    className="w-full h-12 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold rounded-xl shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Play className="w-5 h-5" />
                    Start Mining
                  </button>
                </>
              )}
            </div>

            {/* Ad Boost */}
            <div className="bg-card rounded-2xl border border-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/20 flex items-center justify-center">
                    <Zap className="w-5 h-5 text-violet-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Free Boost</p>
                    <p className="text-xs text-muted-foreground">Watch ads for +10% power</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-violet-400">{adsWatched}/10</p>
                </div>
              </div>

              <Progress value={adsWatched * 10} className="h-2" />

              {cooldownUntil ? (
                <div className="p-3 rounded-xl bg-violet-500/10 border border-violet-500/20 text-center">
                  <p className="text-xs text-violet-300 mb-1">Next cycle in</p>
                  <PrecisionTimer targetTime={cooldownUntil} format="cooldown" onComplete={clearCooldown} />
                </div>
              ) : (
                <button
                  onClick={startWatchingAd}
                  disabled={adsWatched >= 10}
                  className="w-full py-3 bg-violet-500/20 hover:bg-violet-500/30 text-violet-400 font-medium rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Eye className="w-4 h-4" />
                  Watch Ad (+{(adsWatched + 1) * 10}% boost)
                </button>
              )}
            </div>
          </>
        )}

        {activeTab === 'hashrate' && (
          <div className="space-y-4">
            <div className="text-center py-2">
              <h2 className="text-lg font-bold">Buy Hash Power</h2>
              <p className="text-sm text-muted-foreground">Permanent hash rate increase</p>
            </div>

            <div className="grid gap-3">
              {HASH_RATE_PACKAGES.map((pkg, index) => (
                <div 
                  key={index}
                  className={cn(
                    "relative p-4 rounded-2xl border transition-all",
                    pkg.popular 
                      ? "bg-primary/5 border-primary/30" 
                      : "bg-card border-border"
                  )}
                >
                  {pkg.popular && (
                    <div className="absolute -top-2.5 left-4 px-2 py-0.5 bg-primary text-primary-foreground text-xs font-bold rounded-full flex items-center gap-1">
                      <Star className="w-3 h-3" /> Popular
                    </div>
                  )}
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-12 h-12 rounded-xl flex items-center justify-center",
                        pkg.popular ? "bg-primary/20" : "bg-muted"
                      )}>
                        <Zap className={cn("w-6 h-6", pkg.popular ? "text-primary" : "text-amber-400")} />
                      </div>
                      <div>
                        <p className="font-bold">+{formatNumber(pkg.hashRate)} H/s</p>
                        <p className="text-sm text-muted-foreground">Permanent boost</p>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => purchaseHashRate(pkg.hashRate, pkg.price)}
                      disabled={purchasingHashRate === pkg.hashRate || balance < pkg.price}
                      className={cn(
                        "px-4 py-2 rounded-xl font-bold transition-all flex items-center gap-2",
                        balance >= pkg.price
                          ? "bg-primary text-primary-foreground hover:bg-primary/90"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {purchasingHashRate === pkg.hashRate ? (
                        <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <DollarSign className="w-4 h-4" />
                          {pkg.price}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-muted/50 border border-border">
              <div className="flex items-center gap-3 mb-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <span className="font-semibold">Your Current Power</span>
              </div>
              <p className="text-2xl font-bold text-primary">{formatNumber(hashRate)} H/s</p>
              <p className="text-sm text-muted-foreground">
                Base: {formatNumber(Number(session?.hash_rate || BASE_HASH_RATE))} + Purchased: {formatNumber(Number(session?.purchased_hash_rate || 0))}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'upgrade' && (
          <div className="space-y-4">
            <div className="text-center py-2">
              <h2 className="text-lg font-bold">Mining Upgrades</h2>
              <p className="text-sm text-muted-foreground">Boost your mining efficiency</p>
            </div>

            <div className="grid gap-3">
              {upgrades.map(upgrade => {
                const Icon = getTierIcon(upgrade.icon);
                const isOwned = userUpgrades.some(u => u.upgrade_id === upgrade.id) && !upgrade.duration_days;
                const isPermanent = !upgrade.duration_days;

                return (
                  <div 
                    key={upgrade.id}
                    className={cn(
                      "relative p-4 rounded-2xl border transition-all",
                      getTierBorder(upgrade.tier),
                      isOwned ? "opacity-60" : "bg-card"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "w-12 h-12 rounded-xl bg-gradient-to-br flex items-center justify-center",
                          getTierColor(upgrade.tier)
                        )}>
                          <Icon className="w-6 h-6 text-white" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-bold">{upgrade.name}</p>
                            {isPermanent && (
                              <span className="px-1.5 py-0.5 bg-primary/20 text-primary text-[10px] font-bold rounded">
                                PERMANENT
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            +{formatNumber(upgrade.hash_rate_boost)} H/s
                            {upgrade.duration_days && ` • ${upgrade.duration_days}d`}
                          </p>
                        </div>
                      </div>
                      
                      {isOwned ? (
                        <div className="px-3 py-2 rounded-xl bg-primary/20 text-primary font-medium flex items-center gap-1">
                          <Check className="w-4 h-4" />
                          Owned
                        </div>
                      ) : (
                        <button
                          onClick={() => purchaseUpgrade(upgrade)}
                          disabled={purchasingUpgrade === upgrade.id || balance < upgrade.price}
                          className={cn(
                            "px-4 py-2 rounded-xl font-bold transition-all flex items-center gap-2",
                            balance >= upgrade.price
                              ? "bg-primary text-primary-foreground hover:bg-primary/90"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {purchasingUpgrade === upgrade.id ? (
                            <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <>
                              <DollarSign className="w-4 h-4" />
                              {upgrade.price}
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Token Selector Modal */}
      {showTokenSelector && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-card rounded-t-3xl sm:rounded-3xl max-h-[70vh] flex flex-col">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="text-lg font-bold">Select Token to Mine</h3>
              <button onClick={() => setShowTokenSelector(false)} className="p-2 hover:bg-muted rounded-lg">
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {mineableTokens.map(token => (
                <button
                  key={token.id}
                  onClick={() => {
                    setSelectedToken(token);
                    setShowTokenSelector(false);
                  }}
                  className={cn(
                    "w-full p-4 rounded-xl border transition-all flex items-center justify-between",
                    selectedToken?.id === token.id
                      ? "bg-primary/10 border-primary"
                      : "bg-muted/50 border-border hover:border-primary/50"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500/20 to-orange-500/20 flex items-center justify-center">
                      {token.token.logo_url ? (
                        <img src={token.token.logo_url} className="w-6 h-6 rounded" />
                      ) : (
                        <Coins className="w-5 h-5 text-amber-400" />
                      )}
                    </div>
                    <div className="text-left">
                      <p className="font-semibold">{token.token.name}</p>
                      <p className="text-sm text-muted-foreground">{token.token.symbol}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">${formatPrice(token.token.current_price)}</p>
                    <p className="text-xs text-muted-foreground">{token.reward_rate} reward</p>
                  </div>
                </button>
              ))}
              {mineableTokens.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  No mineable tokens available
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Ad Modal */}
      {showAdModal && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-card rounded-3xl p-6 text-center">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-violet-500/30 to-purple-600/20 flex items-center justify-center mb-4">
              <Eye className="w-10 h-10 text-violet-400 animate-pulse" />
            </div>
            
            <h3 className="text-xl font-bold mb-2">Watching Ad...</h3>
            <p className="text-sm text-muted-foreground mb-6">Please wait while the ad plays</p>

            <div className="mb-6">
              <PrecisionTimer
                targetTime={Date.now() + 15000}
                format="ad"
                onComplete={handleAdComplete}
              />
            </div>

            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-violet-500 to-purple-500"
                style={{ animation: 'fillProgress 15s linear forwards' }}
              />
            </div>

            <style>{`
              @keyframes fillProgress {
                from { width: 0%; }
                to { width: 100%; }
              }
            `}</style>
          </div>
        </div>
      )}
    </div>
  );
};
