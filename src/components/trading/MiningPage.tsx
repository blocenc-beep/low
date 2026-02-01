import { useState, useEffect, useCallback, useRef } from "react";
import { 
  Pickaxe, Zap, Play, Pause, TrendingUp, Clock, DollarSign, 
  Eye, Gift, Sparkles, ArrowLeft, Battery, Cpu, Activity,
  ChevronUp, Star, Flame, Timer, Gauge
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatNumber } from "@/lib/formatNumber";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import { PrecisionTimer } from "./PrecisionTimer";
import { useAdWatchProgress } from "@/hooks/useAdWatchProgress";
import { toast } from "sonner";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
}

interface MiningSession {
  id: string;
  hash_rate: number;
  is_active: boolean;
  started_at: string | null;
  ends_at: string | null;
  total_mined: number;
  boosts_used: number;
}

const MINING_DURATION_MS = 4 * 60 * 60 * 1000; // 4 hours
const BASE_HASH_RATE = 100; // H/s
const EARNINGS_PER_HASH = 0.000001; // $ per hash

export const MiningPage = ({ onBack, userId }: MiningPageProps) => {
  const [session, setSession] = useState<MiningSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentEarnings, setCurrentEarnings] = useState(0);
  const [hashRate, setHashRate] = useState(BASE_HASH_RATE);
  const [hashCount, setHashCount] = useState(0);
  const [showAdModal, setShowAdModal] = useState(false);
  const [adWatching, setAdWatching] = useState(false);
  const [adTimeLeft, setAdTimeLeft] = useState(0);
  const animationRef = useRef<number>();
  const lastTickRef = useRef<number>(Date.now());
  
  const { 
    adsWatched, 
    cooldownUntil, 
    incrementAdWatch, 
    clearCooldown,
    refreshProgress 
  } = useAdWatchProgress(userId);

  // Load or create session
  const loadSession = useCallback(async () => {
    if (!userId) {
      setIsLoading(false);
      return;
    }

    try {
      // Try to get existing session
      const { data: existingSession, error } = await supabase
        .from('mining_sessions')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;

      if (existingSession) {
        // Check if session expired
        const now = new Date();
        if (existingSession.is_active && existingSession.ends_at) {
          const endsAt = new Date(existingSession.ends_at);
          if (now > endsAt) {
            // Session expired - collect earnings and reset
            await collectEarnings(existingSession);
          } else {
            setSession(existingSession as MiningSession);
            setHashRate(Number(existingSession.hash_rate));
            setCurrentEarnings(Number(existingSession.total_mined));
          }
        } else {
          setSession(existingSession as MiningSession);
          setHashRate(Number(existingSession.hash_rate));
          setCurrentEarnings(Number(existingSession.total_mined));
        }
      } else {
        // Create new session
        const { data: newSession, error: createError } = await supabase
          .from('mining_sessions')
          .insert({
            user_id: userId,
            hash_rate: BASE_HASH_RATE,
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
  }, [userId]);

  const collectEarnings = async (sess: MiningSession) => {
    if (!userId) return;

    const earnings = Number(sess.total_mined);
    if (earnings > 0) {
      // Add to user balance
      const { data: profile } = await supabase
        .from('profiles')
        .select('balance')
        .eq('id', userId)
        .single();

      if (profile) {
        await supabase
          .from('profiles')
          .update({ balance: Number(profile.balance || 0) + earnings })
          .eq('id', userId);

        // Record earning
        await supabase
          .from('mining_earnings')
          .insert({
            user_id: userId,
            session_id: sess.id,
            amount: earnings,
            source: 'mining'
          });

        toast.success(`Collected $${formatNumber(earnings)} from mining!`);
      }
    }

    // Reset session
    await supabase
      .from('mining_sessions')
      .update({
        is_active: false,
        started_at: null,
        ends_at: null,
        total_mined: 0
      })
      .eq('id', sess.id);

    setSession(prev => prev ? {
      ...prev,
      is_active: false,
      started_at: null,
      ends_at: null,
      total_mined: 0
    } : null);
    setCurrentEarnings(0);
  };

  // Start mining
  const startMining = async () => {
    if (!session || !userId) return;

    const now = new Date();
    const endsAt = new Date(now.getTime() + MINING_DURATION_MS);

    const { error } = await supabase
      .from('mining_sessions')
      .update({
        is_active: true,
        started_at: now.toISOString(),
        ends_at: endsAt.toISOString()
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
      ends_at: endsAt.toISOString()
    } : null);

    toast.success('Mining started! ⛏️');
  };

  // Stop mining and collect
  const stopMining = async () => {
    if (!session) return;
    await collectEarnings(session);
  };

  // Real-time mining simulation
  useEffect(() => {
    if (!session?.is_active || !session.started_at) return;

    const tick = () => {
      const now = Date.now();
      const elapsed = (now - lastTickRef.current) / 1000; // seconds
      lastTickRef.current = now;

      // Calculate hashes in this tick
      const hashes = hashRate * elapsed;
      const earnings = hashes * EARNINGS_PER_HASH;

      setHashCount(prev => prev + Math.floor(hashes));
      setCurrentEarnings(prev => {
        const newEarnings = prev + earnings;
        // Update DB periodically (every ~10 seconds worth of accumulation)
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
  }, [session?.is_active, hashRate]);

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
    setAdWatching(true);
    setAdTimeLeft(15000); // 15 seconds
  };

  const handleAdComplete = async () => {
    setAdWatching(false);
    setShowAdModal(false);

    const result = await incrementAdWatch();
    
    if (result.success) {
      if (result.reward) {
        toast.success(`🎉 Cycle complete! +$${result.reward} bonus added!`);
      } else {
        // Boost hash rate temporarily
        const boostMultiplier = 1 + (0.1 * (result.newCount)); // 10% boost per ad
        setHashRate(BASE_HASH_RATE * boostMultiplier);
        toast.success(`Hash rate boosted! ${result.newCount}/10 ads watched`);
      }
    }
  };

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Calculate time remaining
  const timeRemaining = session?.ends_at 
    ? Math.max(0, new Date(session.ends_at).getTime() - Date.now())
    : 0;

  const miningProgress = session?.started_at && session?.ends_at
    ? ((Date.now() - new Date(session.started_at).getTime()) / MINING_DURATION_MS) * 100
    : 0;

  if (!userId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <Pickaxe className="w-16 h-16 text-amber-400/50 mb-4" />
        <h2 className="text-xl font-bold text-white mb-2">Login Required</h2>
        <p className="text-sm text-white/50 text-center">Please login to start mining</p>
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
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-xl border-b border-border/30">
        <div className="flex items-center justify-between p-4">
          <button 
            onClick={onBack}
            className="w-10 h-10 rounded-xl bg-card border border-border flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          <h1 className="text-lg font-bold text-foreground">Cloud Mining</h1>
          <div className="w-10" />
        </div>
      </div>

      <div className="p-4 space-y-5">
        {/* Mining Stats Hero */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-600/30 via-orange-600/20 to-amber-700/30 border border-amber-500/30 p-5">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-amber-400/10 via-transparent to-transparent" />
          <div className="absolute -top-20 -right-20 w-40 h-40 bg-amber-500/10 rounded-full blur-3xl" />
          
          <div className="relative">
            {/* Mining Animation */}
            <div className="flex items-center justify-center mb-6">
              <div className={cn(
                "relative w-32 h-32 rounded-full bg-gradient-to-br from-amber-500/30 to-orange-600/20 flex items-center justify-center",
                session?.is_active && "animate-pulse"
              )}>
                <div className={cn(
                  "absolute inset-2 rounded-full bg-gradient-to-br from-amber-600/40 to-orange-700/30 flex items-center justify-center",
                  session?.is_active && "animate-spin"
                )} style={{ animationDuration: '3s' }}>
                  <div className="absolute inset-3 rounded-full bg-background/80 backdrop-blur-sm flex items-center justify-center">
                    <Pickaxe className={cn(
                      "w-12 h-12 text-amber-400",
                      session?.is_active && "animate-bounce"
                    )} style={{ animationDuration: '0.5s' }} />
                  </div>
                </div>
                
                {/* Floating particles when mining */}
                {session?.is_active && (
                  <>
                    <div className="absolute top-2 left-4 w-2 h-2 bg-amber-400 rounded-full animate-ping" />
                    <div className="absolute bottom-4 right-2 w-1.5 h-1.5 bg-orange-400 rounded-full animate-ping" style={{ animationDelay: '0.5s' }} />
                    <div className="absolute top-8 right-4 w-1 h-1 bg-yellow-400 rounded-full animate-ping" style={{ animationDelay: '1s' }} />
                  </>
                )}
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Gauge className="w-4 h-4 text-amber-400" />
                </div>
                <p className="text-xl font-bold text-white tabular-nums">{formatNumber(hashRate)}</p>
                <p className="text-[10px] text-amber-300/60 uppercase tracking-wide">H/s</p>
              </div>
              <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="text-xl font-bold text-emerald-400 tabular-nums">${currentEarnings.toFixed(6)}</p>
                <p className="text-[10px] text-amber-300/60 uppercase tracking-wide">Mined</p>
              </div>
              <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Activity className="w-4 h-4 text-sky-400" />
                </div>
                <p className="text-xl font-bold text-sky-400 tabular-nums">{formatNumber(hashCount)}</p>
                <p className="text-[10px] text-amber-300/60 uppercase tracking-wide">Hashes</p>
              </div>
            </div>
          </div>
        </div>

        {/* Mining Control */}
        <div className="phantom-card rounded-3xl p-5 space-y-4">
          {session?.is_active ? (
            <>
              {/* Active Mining Info */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-emerald-500 rounded-full animate-pulse" />
                  <span className="text-sm font-semibold text-emerald-400">Mining Active</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-white/60">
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

              {/* Progress Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-white/40">
                  <span>Progress</span>
                  <span>{Math.min(100, miningProgress).toFixed(1)}%</span>
                </div>
                <div className="relative h-3 bg-white/10 rounded-full overflow-hidden">
                  <div 
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all"
                    style={{ width: `${Math.min(100, miningProgress)}%` }}
                  />
                  <div 
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-white/30 to-transparent rounded-full animate-pulse"
                    style={{ width: `${Math.min(100, miningProgress)}%` }}
                  />
                </div>
              </div>

              {/* Stop Button */}
              <button
                onClick={stopMining}
                className="w-full h-14 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-bold rounded-2xl shadow-lg shadow-red-500/25 transition-all flex items-center justify-center gap-2"
              >
                <Pause className="w-5 h-5" />
                Stop & Collect ${currentEarnings.toFixed(4)}
              </button>
            </>
          ) : (
            <>
              {/* Ready to Mine */}
              <div className="text-center py-4">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 flex items-center justify-center mb-3">
                  <Cpu className="w-8 h-8 text-amber-400" />
                </div>
                <h3 className="text-lg font-bold text-white mb-1">Ready to Mine</h3>
                <p className="text-sm text-white/50">Start mining to earn passive income</p>
              </div>

              {/* Mining Info */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center">
                  <Clock className="w-5 h-5 text-amber-400 mx-auto mb-1" />
                  <p className="text-sm font-bold text-white">4 Hours</p>
                  <p className="text-[10px] text-white/40">Duration</p>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center">
                  <TrendingUp className="w-5 h-5 text-emerald-400 mx-auto mb-1" />
                  <p className="text-sm font-bold text-white">{BASE_HASH_RATE} H/s</p>
                  <p className="text-[10px] text-white/40">Base Rate</p>
                </div>
              </div>

              {/* Start Button */}
              <button
                onClick={startMining}
                className="w-full h-14 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold rounded-2xl shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2 text-lg"
              >
                <Play className="w-5 h-5" />
                Start Mining
              </button>
            </>
          )}
        </div>

        {/* Ad Boost Section */}
        <div className="phantom-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-500/20 flex items-center justify-center">
                <Zap className="w-5 h-5 text-violet-400" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Boost Hash Rate</p>
                <p className="text-xs text-white/40">Watch ads to increase power</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-violet-400">{adsWatched}/10</p>
              <p className="text-[10px] text-white/40">Ads Today</p>
            </div>
          </div>

          {/* Progress */}
          <div className="space-y-2">
            <Progress value={adsWatched * 10} className="h-2 bg-white/10" />
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/40">Complete 10 ads for $8 bonus</span>
              {adsWatched >= 10 && (
                <span className="text-emerald-400 font-medium">🎉 Complete!</span>
              )}
            </div>
          </div>

          {/* Cooldown Timer or Watch Button */}
          {cooldownUntil ? (
            <div className="p-4 rounded-xl bg-violet-500/10 border border-violet-500/20 text-center">
              <p className="text-sm text-violet-300 mb-2">Next cycle available in</p>
              <PrecisionTimer
                targetTime={cooldownUntil}
                format="cooldown"
                onComplete={clearCooldown}
              />
            </div>
          ) : (
            <button
              onClick={startWatchingAd}
              disabled={adsWatched >= 10}
              className="w-full py-4 bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white font-bold rounded-2xl shadow-lg shadow-violet-500/25 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Eye className="w-5 h-5" />
              Watch Ad (+{(adsWatched + 1) * 10}% boost)
            </button>
          )}
        </div>

        {/* Earnings Estimate */}
        <div className="phantom-card rounded-3xl p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Earnings Estimate</p>
              <p className="text-xs text-white/40">Based on current hash rate</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center">
              <p className="text-xs text-white/40 mb-1">Hourly</p>
              <p className="text-sm font-bold text-emerald-400 tabular-nums">
                ${(hashRate * 3600 * EARNINGS_PER_HASH).toFixed(4)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center">
              <p className="text-xs text-white/40 mb-1">Daily</p>
              <p className="text-sm font-bold text-emerald-400 tabular-nums">
                ${(hashRate * 86400 * EARNINGS_PER_HASH).toFixed(4)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center">
              <p className="text-xs text-white/40 mb-1">Weekly</p>
              <p className="text-sm font-bold text-emerald-400 tabular-nums">
                ${(hashRate * 604800 * EARNINGS_PER_HASH).toFixed(2)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Ad Modal */}
      {showAdModal && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-card rounded-3xl p-6 text-center">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-violet-500/30 to-purple-600/20 flex items-center justify-center mb-4">
              <Eye className="w-10 h-10 text-violet-400 animate-pulse" />
            </div>
            
            <h3 className="text-xl font-bold text-white mb-2">Watching Ad...</h3>
            <p className="text-sm text-white/50 mb-6">Please wait while the ad plays</p>

            {/* Countdown */}
            <div className="mb-6">
              <PrecisionTimer
                targetTime={Date.now() + 15000}
                format="ad"
                onComplete={handleAdComplete}
              />
            </div>

            {/* Progress */}
            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-violet-500 to-purple-500 transition-all"
                style={{ 
                  width: '0%',
                  animation: 'fillProgress 15s linear forwards'
                }}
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
