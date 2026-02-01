import { useState, useEffect, useCallback, memo, useRef } from "react";
import { Ticket, Gift, Clock, Play, Trophy, Timer, Minus, Plus, Award, Crown, PartyPopper, ShieldCheck, TrendingUp, TrendingDown, Users, Check, Coins, Twitter, Send, AlertCircle, Loader2, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";
import { debounce } from "@/lib/debounce";
import { PrecisionTimer } from "./PrecisionTimer";
import { useAdWatchProgress } from "@/hooks/useAdWatchProgress";
import { LoginPromptBanner } from "./LoginPromptBanner";
interface LotteryRound {
  id: string;
  round_number: number;
  pot_amount: number;
  ticket_price: number;
  end_time: string;
  status: string;
  total_tickets: number;
  winner_id: string | null;
  prize_amount: number;
  prize_claimed: boolean;
}

interface TicketHolder {
  user_id: string;
  ticket_count: number;
}
interface WinnerRecord {
  round_number: number;
  pot_amount: number;
  winner_id: string;
  prize_amount: number;
  total_tickets: number;
}
interface UserReward {
  id: string;
  reward_type: string;
  amount: number;
  claimed: boolean;
  created_at: string;
}
interface PredictionRound {
  id: string;
  token_id: string;
  start_time: string;
  end_time: string;
  starting_price: number;
  ending_price: number | null;
  result: string | null;
  total_pot: number;
  up_pot: number;
  down_pot: number;
  status: string;
}

// Coin Flip Game Types
interface CoinFlipGame {
  id: string;
  status: string;
  entry_fee: number;
  total_pot: number;
  winner_side: string | null;
  heads_players: string[];
  tails_players: string[];
  matching_deadline: string | null;
  game_deadline: string | null;
  winner_ids: string[];
  loser_ids: string[];
}

// Card War Game Types
interface CardWarGame {
  id: string;
  status: string;
  entry_fee: number;
  total_pot: number;
  max_players: number;
  min_players: number;
  winner_id: string | null;
  winner_card: string | null;
  game_deadline: string | null;
  completed_at: string | null;
}

interface CardWarEntry {
  id: string;
  game_id: string;
  user_id: string;
  card_value: number | null;
  card_display: string | null;
  status: string;
  payout: number;
}

// Game Phase Timer Component - Shows real-time countdown after joining
const GamePhaseTimer = memo(({
  deadline,
  isGamePhase,
  isJoined,
  joinedAt,
  onExpire
}: {
  deadline: string | null;
  isGamePhase: boolean;
  isJoined: boolean;
  joinedAt: number | null; // Timestamp when user joined
  onExpire?: () => void | Promise<void>;
}) => {
  const [timeLeft, setTimeLeft] = useState(0);
  const expiredRef = useRef(false);
  const localStartRef = useRef<number | null>(null);
  
  useEffect(() => {
    // Reset state when leaving
    if (!isJoined) {
      expiredRef.current = false;
      localStartRef.current = null;
      return;
    }

    // Ensure we always have a stable local start time for the matching countdown
    if (localStartRef.current == null) {
      localStartRef.current = joinedAt ?? Date.now();
    }
  }, [isJoined, joinedAt]);
  
  useEffect(() => {
    // If not joined yet, don't show any timer
    if (!isJoined) {
      setTimeLeft(0);
      return;
    }
    
    // Playing phase: always use server deadline when available
    if (isGamePhase && deadline) {
      expiredRef.current = false;
      
      const updateTimer = () => {
        const now = Date.now();
        const end = new Date(deadline).getTime();
        const raw = Math.floor((end - now) / 1000);
        const diff = Number.isFinite(raw) ? Math.max(0, raw) : 0;
        setTimeLeft(diff);
        if (diff === 0 && !expiredRef.current) {
          expiredRef.current = true;
          void onExpire?.();
        }
      };
      
      updateTimer();
      const interval = setInterval(updateTimer, 1000);
      return () => clearInterval(interval);
    }

    // Waiting/matching phase:
    // Prefer server deadline only if it produces a sensible future countdown;
    // otherwise fall back to a local 60s countdown that starts immediately on JOIN.
    const updateWaitingTimer = () => {
      const now = Date.now();

      if (deadline) {
        const end = new Date(deadline).getTime();
        const raw = Math.floor((end - now) / 1000);
        const diff = Number.isFinite(raw) ? Math.max(0, raw) : 0;

        // If server deadline already expired/invalid, ignore it and use local fallback.
        if (diff > 0 && diff <= 60) {
          setTimeLeft(diff);
          return;
        }
      }

      const start = localStartRef.current ?? joinedAt ?? now;
      const elapsed = Math.floor((now - start) / 1000);
      const remaining = Math.max(0, 60 - elapsed);
      setTimeLeft(remaining);

      if (remaining === 0 && !expiredRef.current) {
        expiredRef.current = true;
        void onExpire?.();
      }
    };

    updateWaitingTimer();
    const interval = setInterval(updateWaitingTimer, 1000);
    return () => clearInterval(interval);
  }, [deadline, isGamePhase, isJoined, joinedAt, onExpire]);
  
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  
  // Show "--:--" if not joined yet
  if (!isJoined) {
    return (
      <div className="text-xl font-bold font-mono text-muted-foreground">
        --:--
      </div>
    );
  }
  
  return (
    <div className={`text-xl font-bold font-mono ${isGamePhase ? 'text-red-500 animate-pulse' : timeLeft === 0 ? 'text-muted-foreground' : 'text-amber-500'}`}>
      {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
    </div>
  );
});
GamePhaseTimer.displayName = 'GamePhaseTimer';
interface EarnPageProps {
  scrollToSection?: string | null;
}

const EarnPageComponent = ({ scrollToSection }: EarnPageProps) => {
  // Ad Watch Progress - DB-backed
  const [adTimerTarget, setAdTimerTarget] = useState<number | null>(null); // For 10-sec verification timer
  const [isWatchingAd, setIsWatchingAd] = useState(false);
  const [isShowingAd, setIsShowingAd] = useState(false); // User is on external ad page
  const [adDepartureTime, setAdDepartureTime] = useState<number | null>(null); // When user left for ad
  const [earlyReturnDetected, setEarlyReturnDetected] = useState(false); // User came back too early
  
  // ╔════════════════════════════════════════════════════════════════╗
  // ║  👇 REPLACE WITH YOUR AD URL 👇                                 ║
  // ║  const AD_URL = "https://your-ad-network.com/ad/123";          ║
  // ╚════════════════════════════════════════════════════════════════╝
  const AD_URL = "https://example.com/ad-placeholder";
  const MIN_WATCH_TIME = 10000; // 10 seconds minimum to watch ad
  const [currentRound, setCurrentRound] = useState<LotteryRound | null>(null);
  const [userTickets, setUserTickets] = useState(0);
  const [totalTickets, setTotalTickets] = useState(0);
  const [ticketHolders, setTicketHolders] = useState<TicketHolder[]>([]);
  const [leaderboard, setLeaderboard] = useState<WinnerRecord[]>([]);
  const [buyingTicket, setBuyingTicket] = useState(false);
  const [countdown, setCountdown] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [ticketAmount, setTicketAmount] = useState(1);
  const [showWinPopup, setShowWinPopup] = useState(false);
  const [unclaimedPrize, setUnclaimedPrize] = useState<LotteryRound | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showTicketHolders, setShowTicketHolders] = useState(false);
  // Reward Hub state
  const [unclaimedRewards, setUnclaimedRewards] = useState<UserReward[]>([]);
  const [showCaptcha, setShowCaptcha] = useState(false);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [currentCaptcha, setCurrentCaptcha] = useState({
    question: "",
    answer: 0
  });
  const [claimingRewardId, setClaimingRewardId] = useState<string | null>(null);
  // Price Prediction Arena state
  const [predictionRound, setPredictionRound] = useState<PredictionRound | null>(null);
  const [predictionBet, setPredictionBet] = useState("");
  const [userPrediction, setUserPrediction] = useState<"up" | "down" | null>(null);
  const [predictionCountdown, setPredictionCountdown] = useState("");
  const [placingPrediction, setPlacingPrediction] = useState(false);
  const [userPredictionData, setUserPredictionData] = useState<{
    prediction: string;
    amount: number;
  } | null>(null);

  // Coin Flip Multiplayer state
  const [coinFlipSide, setCoinFlipSide] = useState<"heads" | "tails" | null>(null);
  const [coinFlipGame, setCoinFlipGame] = useState<CoinFlipGame | null>(null);
  const [coinFlipPlayerCount, setCoinFlipPlayerCount] = useState(0);
  const [coinFlipJoined, setCoinFlipJoined] = useState(false);
  const [coinFlipJoining, setCoinFlipJoining] = useState(false);
  const [coinFlipJoinedAt, setCoinFlipJoinedAt] = useState<number | null>(null); // Track when we joined for local timer
  const [showCoinFlipCancelled, setShowCoinFlipCancelled] = useState(false);
  const cancelledShownRef = useRef(false);
  const [showCoinFlipResult, setShowCoinFlipResult] = useState(false);
  const [coinFlipWon, setCoinFlipWon] = useState(false);
  const [coinFlipWinAmount, setCoinFlipWinAmount] = useState(0);

  // User's personal coin flip stats
  const [userCoinFlipStats, setUserCoinFlipStats] = useState({
    totalPaid: 0,
    totalWon: 0,
    profit: 0,
    gamesPlayed: 0
  });
  const [userBalance, setUserBalance] = useState(0);
  const [showTicketsModal, setShowTicketsModal] = useState(false);
  const ENTRY_FEE = 5;
  const CARD_WAR_ENTRY_FEE = 5;
  const hasEnoughBalance = userBalance >= ENTRY_FEE;

  // Card War Multiplayer state
  const [cardWarGame, setCardWarGame] = useState<CardWarGame | null>(null);
  const [cardWarEntry, setCardWarEntry] = useState<CardWarEntry | null>(null);
  const [cardWarPlayerCount, setCardWarPlayerCount] = useState(0);
  const [cardWarJoined, setCardWarJoined] = useState(false);
  const [cardWarJoining, setCardWarJoining] = useState(false);
  const [cardWarJoinedAt, setCardWarJoinedAt] = useState<number | null>(null);
  const [showCardWarResult, setShowCardWarResult] = useState(false);
  const [cardWarWon, setCardWarWon] = useState(false);
  const [cardWarWinAmount, setCardWarWinAmount] = useState(0);
  const [cardWarResultCard, setCardWarResultCard] = useState<string | null>(null);
  const [cardWarWinnerCard, setCardWarWinnerCard] = useState<string | null>(null);
  const cardWarCancelledRef = useRef(false);
  const [showCardWarCancelled, setShowCardWarCancelled] = useState(false);

  // Scroll to section when scrollToSection prop changes
  useEffect(() => {
    if (scrollToSection) {
      const sectionId = `${scrollToSection}-section`;
      const element = document.getElementById(sectionId);
      if (element) {
        // Small delay to ensure the tab is visible
        setTimeout(() => {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
    }
  }, [scrollToSection]);

  // Store previous round ID to detect round changes
  const prevRoundIdRef = useRef<string | null>(null);

  // Load lottery data with aggregated ticket counts from lottery_entries (optimized)
  const loadLotteryData = useCallback(async () => {
    // Get active round (order by round_number DESC to get the latest)
    const {
      data: round
    } = await supabase.from('lottery_rounds').select('*').eq('status', 'active').order('round_number', {
      ascending: false
    }).limit(1).maybeSingle();
    
    if (round) {
      // CRITICAL: Detect round change and reset state immediately
      const isNewRound = prevRoundIdRef.current !== null && prevRoundIdRef.current !== round.id;
      
      if (isNewRound) {
        console.log('[Lottery] New round detected! Resetting ticket state...');
        // Reset all ticket-related state immediately before setting new round
        setTotalTickets(0);
        setUserTickets(0);
        setTicketHolders([]);
      }
      
      prevRoundIdRef.current = round.id;
      setCurrentRound(round as LotteryRound);

      // Get pre-aggregated entries from lottery_entries (1 row per user per round)
      const { data: entries } = await supabase
        .from('lottery_entries')
        .select('user_id, ticket_count')
        .eq('round_id', round.id);
      
      if (entries && entries.length > 0) {
        // Direct mapping - no client-side aggregation needed!
        const holders: TicketHolder[] = entries
          .map(e => ({ user_id: e.user_id, ticket_count: e.ticket_count }))
          .sort((a, b) => b.ticket_count - a.ticket_count);
        
        setTicketHolders(holders);
        
        // Calculate total tickets (sum of all)
        const total = holders.reduce((sum, h) => sum + h.ticket_count, 0);
        setTotalTickets(total);
        
        // Get current user's tickets
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          const userHolder = holders.find(h => h.user_id === session.user.id);
          setUserTickets(userHolder?.ticket_count || 0);
        }
      } else {
        // No entries for this round yet
        setTotalTickets(0);
        setUserTickets(0);
        setTicketHolders([]);
      }
    } else {
      // No active round - trigger creation
      await supabase.functions.invoke('lottery-draw');
      // Reload after triggering
      setTimeout(loadLotteryData, 1000);
    }

    // Get leaderboard
    const {
      data: winners
    } = await supabase.from('lottery_rounds').select('round_number, pot_amount, winner_id, prize_amount, total_tickets').eq('status', 'finished').not('winner_id', 'is', null).order('prize_amount', {
      ascending: false
    }).limit(10);
    if (winners) {
      setLeaderboard(winners as WinnerRecord[]);
    }
  }, []);

  // Load prediction round data
  const loadPredictionData = useCallback(async () => {
    const {
      data: round
    } = await supabase.from('prediction_rounds').select('*').eq('status', 'active').order('start_time', {
      ascending: false
    }).limit(1).maybeSingle();
    if (round) {
      setPredictionRound(round as PredictionRound);

      // Check if user has already placed a bet
      if (userId) {
        const {
          data: bet
        } = await supabase.from('prediction_bets').select('prediction, amount').eq('round_id', round.id).eq('user_id', userId).maybeSingle();
        if (bet) {
          setUserPredictionData({
            prediction: bet.prediction,
            amount: bet.amount
          });
        } else {
          setUserPredictionData(null);
        }
      }
    }
  }, [userId]);
  // Load user balance
  const loadUserBalance = useCallback(async (uid: string) => {
    const { data: profile } = await supabase
      .from('profiles')
      .select('balance')
      .eq('id', uid)
      .single();
    if (profile) {
      setUserBalance(parseFloat(String(profile.balance || 0)));
    }
  }, []);

  // Get userId from auth session
  useEffect(() => {
    supabase.auth.getSession().then(({
      data: {
        session
      }
    }) => {
      setUserId(session?.user?.id || null);
    });
  }, []);
  
  // Ad Watch Progress hook - uses userId
  const { 
    adsWatched, 
    cooldownUntil, 
    isLoading: adProgressLoading, 
    incrementAdWatch, 
    clearCooldown 
  } = useAdWatchProgress(userId);

  useEffect(() => {
    loadLotteryData();
    loadPredictionData();
    if (userId) {
      checkUnclaimedPrize(userId);
      loadUnclaimedRewards(userId);
      loadUserBalance(userId);
    }
    
    // Debounced data loaders to batch multiple realtime events
    const debouncedLotteryLoad = debounce(loadLotteryData, 300);
    const debouncedPredictionLoad = debounce(loadPredictionData, 300);
    
    // CONSOLIDATED channel for lottery + rewards (uses lottery_entries instead of lottery_tickets)
    const lotteryChannel = supabase.channel('earn-lottery-unified')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lottery_rounds' }, (payload) => {
        // CRITICAL: For round changes (INSERT or status change), skip debounce for immediate update
        if (payload.eventType === 'INSERT' || 
            (payload.eventType === 'UPDATE' && (payload.new as any)?.status === 'active')) {
          console.log('[Lottery] Round change detected, immediate reload');
          loadLotteryData(); // No debounce for critical round changes
        } else {
          debouncedLotteryLoad();
        }
        if (userId) checkUnclaimedPrize(userId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lottery_entries' }, (payload) => {
        // Direct state update from realtime payload - no refetch needed for INSERT/UPDATE
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const newEntry = payload.new as { user_id: string; ticket_count: number; round_id: string };
          if (currentRound && newEntry.round_id === currentRound.id) {
            setTicketHolders(prev => {
              const updated = [...prev];
              const idx = updated.findIndex(h => h.user_id === newEntry.user_id);
              if (idx >= 0) {
                const diff = newEntry.ticket_count - updated[idx].ticket_count;
                updated[idx].ticket_count = newEntry.ticket_count;
                setTotalTickets(t => t + diff);
              } else {
                updated.push({ user_id: newEntry.user_id, ticket_count: newEntry.ticket_count });
                setTotalTickets(t => t + newEntry.ticket_count);
              }
              // Update user's own ticket count
              if (userId && newEntry.user_id === userId) {
                setUserTickets(newEntry.ticket_count);
              }
              return updated.sort((a, b) => b.ticket_count - a.ticket_count);
            });
          }
        } else {
          // DELETE event - do a full reload
          debouncedLotteryLoad();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_rewards' }, () => {
        if (userId) loadUnclaimedRewards(userId);
      })
      .subscribe();
    
    // Prediction channel (already separate - different table)
    const predictionChannel = supabase.channel('prediction-rounds')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'prediction_rounds' }, debouncedPredictionLoad)
      .subscribe();
    
    return () => {
      supabase.removeChannel(lotteryChannel);
      supabase.removeChannel(predictionChannel);
    };
  }, [loadLotteryData, loadPredictionData]);

  // Separate useEffect for profile realtime subscription (depends on userId)
  useEffect(() => {
    if (!userId) return;
    
    // Load balance immediately when userId is available
    loadUserBalance(userId);
    
    const profilesChannel = supabase.channel(`earn-profiles-${userId}`).on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'profiles',
      filter: `id=eq.${userId}`
    }, (payload) => {
      // Update balance directly from payload for faster updates
      if (payload.new?.balance !== undefined) {
        setUserBalance(parseFloat(String(payload.new.balance || 0)));
      }
    }).subscribe();

    return () => {
      supabase.removeChannel(profilesChannel);
    };
  }, [userId, loadUserBalance]);

  // Load unclaimed rewards
  const loadUnclaimedRewards = async (uid: string) => {
    const {
      data
    } = await supabase.from('user_rewards').select('*').eq('user_id', uid).eq('claimed', false).order('created_at', {
      ascending: false
    }).limit(10);
    if (data) {
      setUnclaimedRewards(data as UserReward[]);
    }
  };

  // Generate CAPTCHA
  const generateCaptcha = () => {
    const a = Math.floor(Math.random() * 20) + 1;
    const b = Math.floor(Math.random() * 20) + 1;
    setCurrentCaptcha({
      question: `${a} + ${b} = ?`,
      answer: a + b
    });
  };

  // Initiate claim with CAPTCHA
  const initiateClaimReward = (rewardId: string) => {
    setClaimingRewardId(rewardId);
    generateCaptcha();
    setCaptchaAnswer("");
    setShowCaptcha(true);
  };

  // Verify CAPTCHA and claim reward
  const verifyCaptchaAndClaim = async () => {
    if (parseInt(captchaAnswer) !== currentCaptcha.answer) {
      toast.error("Wrong answer! Try again.");
      generateCaptcha();
      setCaptchaAnswer("");
      return;
    }
    if (!claimingRewardId || !userId) return;
    setClaiming(true);
    try {
      const reward = unclaimedRewards.find(r => r.id === claimingRewardId);
      if (!reward) throw new Error("Reward not found");

      // Get current balance
      const {
        data: profile
      } = await supabase.from('profiles').select('balance').eq('id', userId).single();
      if (!profile) throw new Error("Profile not found");

      // Add reward to balance
      const newBalance = parseFloat(String(profile.balance || 0)) + reward.amount;
      await supabase.from('profiles').update({
        balance: newBalance
      }).eq('id', userId);

      // Mark reward as claimed
      await supabase.from('user_rewards').update({
        claimed: true
      }).eq('id', claimingRewardId);
      toast.success(`🎁 Claimed $${formatNumber(reward.amount, 2)}!`);
      setShowCaptcha(false);
      setClaimingRewardId(null);
      loadUnclaimedRewards(userId);
    } catch (error) {
      toast.error("Failed to claim reward");
    }
    setClaiming(false);
  };

  // Price Prediction functions
  const handlePlacePrediction = async () => {
    if (!userId) {
      toast.error("Please login to play");
      return;
    }
    if (!predictionRound) {
      toast.error("No active prediction round");
      return;
    }
    if (!userPrediction) {
      toast.error("Please select UP or DOWN");
      return;
    }
    const bet = parseFloat(predictionBet);
    if (!bet || bet < 1) {
      toast.error("Minimum bet is $1");
      return;
    }
    const {
      data: profile
    } = await supabase.from('profiles').select('balance').eq('id', userId).single();
    if (!profile || parseFloat(String(profile.balance)) < bet) {
      toast.error("Insufficient balance");
      return;
    }
    setPlacingPrediction(true);
    try {
      // Deduct balance
      const newBalance = parseFloat(String(profile.balance)) - bet;
      await supabase.from('profiles').update({
        balance: newBalance
      }).eq('id', userId);

      // Place bet
      await supabase.from('prediction_bets').insert({
        round_id: predictionRound.id,
        user_id: userId,
        prediction: userPrediction,
        amount: bet
      });

      // Update round pots
      const newTotalPot = predictionRound.total_pot + bet;
      const newUpPot = userPrediction === 'up' ? predictionRound.up_pot + bet : predictionRound.up_pot;
      const newDownPot = userPrediction === 'down' ? predictionRound.down_pot + bet : predictionRound.down_pot;
      await supabase.from('prediction_rounds').update({
        total_pot: newTotalPot,
        up_pot: newUpPot,
        down_pot: newDownPot
      }).eq('id', predictionRound.id);
      toast.success(`🎯 Prediction placed! ${userPrediction.toUpperCase()} with $${formatNumber(bet, 2)}`);
      setUserPredictionData({
        prediction: userPrediction,
        amount: bet
      });
      setPredictionBet("");
      setUserPrediction(null);
      loadPredictionData();
    } catch (error) {
      toast.error("Failed to place prediction");
    }
    setPlacingPrediction(false);
  };

  // Load Coin Flip Game Status
  const loadCoinFlipStatus = useCallback(async () => {
    if (!userId) return;
    try {
      const {
        data,
        error
      } = await supabase.functions.invoke('coin-flip-game', {
        body: {
          action: 'get_status'
        }
      });
      if (error) {
        console.error('Coin flip status error:', error);
        return;
      }
      // Check if game was cancelled/expired - but only show toast if user was actually in the game
      if (data?.cancelled) {
        const wasInGame = coinFlipJoined; // Check if user was previously in a game
        setCoinFlipGame(null);
        setCoinFlipPlayerCount(0);
        setCoinFlipJoined(false);
        setCoinFlipJoinedAt(null); // Reset timer
        setCoinFlipSide(null);
        if (data.message && wasInGame) {
          // Only show refund message if user was actually in the game
          toast.success('🔄 ' + data.message);
          // Refresh balance to show refund
          loadUserBalance(userId);
        }
        return;
      }
      
      if (data?.game) {
        setCoinFlipGame(data.game);
        setCoinFlipPlayerCount(data.playerCount || 0);
        setCoinFlipJoined(!!data.userEntry);
        if (data.userEntry) {
          setCoinFlipSide(data.userEntry.side);
        }

        // Check if game completed and user was in it
        if (data.game.status === 'completed' && data.userEntry) {
          const won = data.game.winner_ids?.includes(userId);
          setCoinFlipWon(won);
          if (won) {
            const payout = data.game.total_pot - 1; // Minus $1 fee
            setCoinFlipWinAmount(payout / data.game.winner_ids.length);
          }
          setShowCoinFlipResult(true);
        }
      } else {
        setCoinFlipGame(null);
        setCoinFlipPlayerCount(0);
        setCoinFlipJoined(false);
      }
    } catch (err) {
      console.error('Load coin flip status error:', err);
    }
  }, [userId]);

  // Join Coin Flip Game
  const handleJoinCoinFlip = async () => {
    if (!userId) {
      toast.error("Please login to play");
      return;
    }
    if (!coinFlipSide) {
      toast.error("Please choose HEADS or TAILS");
      return;
    }
    
    // Check balance first
    if (userBalance < ENTRY_FEE) {
      toast.error("Insufficient balance");
      return;
    }
    
    setCoinFlipJoining(true);
    cancelledShownRef.current = false; // Reset for new game
    
    // Optimistic UI update - immediately deduct balance visually
    setUserBalance(prev => prev - ENTRY_FEE);
    
    try {
      const {
        data,
        error
      } = await supabase.functions.invoke('coin-flip-game', {
        body: {
          action: 'join',
          side: coinFlipSide
        }
      });
      if (error) {
        // Revert optimistic update on error
        setUserBalance(prev => prev + ENTRY_FEE);
        toast.error(error.message || 'Failed to join game');
        setCoinFlipJoining(false);
        return;
      }
      if (data?.error) {
        // Revert optimistic update on error
        setUserBalance(prev => prev + ENTRY_FEE);
        toast.error(data.error);
        setCoinFlipJoining(false);
        return;
      }
      toast.success(`💰 $${ENTRY_FEE} deducted! Waiting for ${3 - (data.playerCount || 1)} more player(s)...`);
      setCoinFlipJoined(true);
      setCoinFlipJoinedAt(Date.now()); // Start local timer immediately
      setCoinFlipPlayerCount(data.playerCount || 1);
      
      // IMPORTANT: Set game state immediately from join response to ensure timer starts
      if (data.game) {
        setCoinFlipGame(data.game);
      }
      
      // Also refresh to stay in sync
      loadCoinFlipStatus();
    } catch (err) {
      // Revert optimistic update on error
      setUserBalance(prev => prev + ENTRY_FEE);
      const appError = err as { message?: string };
      toast.error(appError.message || 'Failed to join game');
    }
    setCoinFlipJoining(false);
  };

  // Leave Coin Flip Queue
  const handleLeaveCoinFlip = async () => {
    if (!userId) return;
    try {
      const {
        data,
        error
      } = await supabase.functions.invoke('coin-flip-game', {
        body: {
          action: 'leave'
        }
      });
      if (error) {
        toast.error(error.message || 'Failed to leave game');
        return;
      }
      toast.success('Left game, balance refunded!');
      setCoinFlipJoined(false);
      setCoinFlipJoinedAt(null); // Reset timer
      setCoinFlipSide(null);
      loadCoinFlipStatus();
    } catch (err) {
      const appError = err as { message?: string };
      toast.error(appError.message || 'Failed to leave game');
    }
  };

  // Handle side change (can change even after joining during playing phase)
  const handleSideChange = async (newSide: "heads" | "tails") => {
    if (newSide === coinFlipSide) return;
    
    // If not joined, just update local state
    if (!coinFlipJoined) {
      setCoinFlipSide(newSide);
      return;
    }
    
    // If joined, update via backend
    try {
      const { data, error } = await supabase.functions.invoke('coin-flip-game', {
        body: { action: 'change_side', side: newSide }
      });
      
      if (error || data?.error) {
        toast.error(data?.error || 'Failed to change side');
        return;
      }
      
      setCoinFlipSide(newSide);
      loadCoinFlipStatus();
    } catch (err) {
      toast.error('Failed to change side');
    }
  };

  const handleTimerExpire = useCallback(async () => {
    // Prevent showing dialog multiple times
    if (cancelledShownRef.current) return;
    
    // Only handle expire if user was actually in a game
    if (coinFlipJoined && userId) {
      cancelledShownRef.current = true;
      
      // Small delay to allow server to process
      await new Promise(resolve => setTimeout(resolve, 500));
      
      try {
        const { data } = await supabase.functions.invoke('coin-flip-game', {
          body: { action: 'get_status' }
        });
        
        // If game was cancelled by server, reset state
        if (!data?.game || data?.cancelled) {
          setCoinFlipGame(null);
          setCoinFlipJoined(false);
          setCoinFlipJoinedAt(null);
          setCoinFlipPlayerCount(0);
          setCoinFlipSide(null);
          // Refresh balance to show refund
          loadUserBalance(userId);
          toast.success('🔄 Game cancelled - $5 refunded to your balance!');
          cancelledShownRef.current = false;
          return;
        }
        
        // Update with latest data
        setCoinFlipGame(data.game);
        setCoinFlipPlayerCount(data.playerCount || 0);
        
        // Only show dialog if still waiting (not enough players)
        if (data.game?.status === 'waiting' && data.playerCount < 3) {
          setShowCoinFlipCancelled(true);
        }
        
        cancelledShownRef.current = false;
      } catch (err) {
        console.error('Error checking game status:', err);
        cancelledShownRef.current = false;
      }
    }
  }, [coinFlipJoined, userId, loadUserBalance]);

  // Subscribe to coin flip realtime updates - CONSOLIDATED
  useEffect(() => {
    if (!userId) return;
    loadCoinFlipStatus();
    
    // Debounced loader for batching events
    const debouncedLoad = debounce(loadCoinFlipStatus, 300);
    
    // SINGLE channel for both coin flip tables
    const coinFlipChannel = supabase.channel('coin-flip-unified')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'coin_flip_games' }, debouncedLoad)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'coin_flip_entries' }, debouncedLoad)
      .subscribe();
    
    return () => {
      supabase.removeChannel(coinFlipChannel);
    };
  }, [userId, loadCoinFlipStatus]);

  // Fallback polling: 5 seconds (reduced from 2s) - only when joined
  useEffect(() => {
    if (!userId) return;
    if (!coinFlipJoined) return;

    const interval = setInterval(() => {
      loadCoinFlipStatus();
    }, 5000); // Changed from 2000 to 5000

    return () => clearInterval(interval);
  }, [userId, coinFlipJoined, loadCoinFlipStatus]);

  // Load user's coin flip history stats
  const loadUserCoinFlipStats = useCallback(async () => {
    if (!userId) return;
    try {
      const {
        data: entries
      } = await supabase.from('coin_flip_entries').select('entry_fee, payout, status').eq('user_id', userId).in('status', ['won', 'lost']);
      if (entries && entries.length > 0) {
        const totalPaid = entries.reduce((sum, e) => sum + (e.entry_fee || 0), 0);
        const totalWon = entries.reduce((sum, e) => sum + (e.payout || 0), 0);
        setUserCoinFlipStats({
          totalPaid,
          totalWon,
          profit: totalWon - totalPaid,
          gamesPlayed: entries.length
        });
      }
    } catch (err) {
      console.error('Load user coin flip stats error:', err);
    }
  }, [userId]);
  useEffect(() => {
    if (userId) {
      loadUserCoinFlipStats();
    }
  }, [userId, loadUserCoinFlipStats, showCoinFlipResult]);

  // ==================== CARD WAR FUNCTIONS ====================
  
  const loadCardWarStatus = useCallback(async () => {
    if (!userId) return;
    try {
      const { data, error } = await supabase.functions.invoke('card-war-game', {
        body: { action: 'get_status' }
      });
      
      if (error) {
        console.error('Card War status error:', error);
        return;
      }
      
      setCardWarGame(data?.game || null);
      setCardWarEntry(data?.userEntry || null);
      setCardWarPlayerCount(data?.playerCount || 0);
      setCardWarJoined(!!data?.isJoined);
      
      // Check if game completed and user was in it
      if (data?.userEntry?.status === 'won') {
        setCardWarWon(true);
        setCardWarWinAmount(data.userEntry.payout || 0);
        setCardWarResultCard(data.userEntry.card_display);
        setCardWarWinnerCard(data.game?.winner_card);
        setShowCardWarResult(true);
      } else if (data?.userEntry?.status === 'lost') {
        setCardWarWon(false);
        setCardWarWinAmount(0);
        setCardWarResultCard(data.userEntry.card_display);
        setCardWarWinnerCard(data.game?.winner_card);
        setShowCardWarResult(true);
      }
    } catch (err) {
      console.error('Load Card War status error:', err);
    }
  }, [userId]);

  const handleJoinCardWar = async () => {
    if (!userId) {
      toast.error('Please log in to play');
      return;
    }
    
    if (userBalance < CARD_WAR_ENTRY_FEE) {
      toast.error(`Insufficient balance. You need $${CARD_WAR_ENTRY_FEE} to play.`);
      return;
    }
    
    setCardWarJoining(true);
    try {
      const { data, error } = await supabase.functions.invoke('card-war-game', {
        body: { action: 'join' }
      });
      
      if (error || data?.error) {
        toast.error(data?.error || 'Failed to join game');
        return;
      }
      
      toast.success('Joined Card War! Waiting for players...');
      setCardWarJoined(true);
      setCardWarJoinedAt(Date.now());
      loadCardWarStatus();
      if (userId) loadUserBalance(userId);
    } catch (err) {
      const appError = err as { message?: string };
      toast.error(appError.message || 'Failed to join game');
    } finally {
      setCardWarJoining(false);
    }
  };

  const handleLeaveCardWar = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('card-war-game', {
        body: { action: 'leave' }
      });
      
      if (error) {
        toast.error('Failed to leave game');
        return;
      }
      
      toast.success('Left game, balance refunded!');
      setCardWarJoined(false);
      setCardWarJoinedAt(null);
      loadCardWarStatus();
      if (userId) loadUserBalance(userId);
    } catch (err) {
      const appError = err as { message?: string };
      toast.error(appError.message || 'Failed to leave game');
    }
  };

  const handleCardWarTimerExpire = useCallback(async () => {
    if (cardWarCancelledRef.current) return;
    
    if (cardWarJoined && userId) {
      cardWarCancelledRef.current = true;
      
      await new Promise(resolve => setTimeout(resolve, 500));
      
      try {
        const { data } = await supabase.functions.invoke('card-war-game', {
          body: { action: 'get_status' }
        });
        
        if (!data?.game || data?.userEntry?.status !== 'joined') {
          setCardWarGame(null);
          setCardWarJoined(false);
          setCardWarJoinedAt(null);
          setCardWarPlayerCount(0);
          if (userId) loadUserBalance(userId);
          
          if (data?.userEntry?.status === 'won' || data?.userEntry?.status === 'lost') {
            // Game finished, result will be shown
          } else {
            toast.success('🔄 Game cancelled - $5 refunded!');
          }
          cardWarCancelledRef.current = false;
          return;
        }
        
        setCardWarGame(data.game);
        setCardWarPlayerCount(data.playerCount || 0);
        
        if (data.game?.status === 'waiting' && data.playerCount < 2) {
          setShowCardWarCancelled(true);
        }
        
        cardWarCancelledRef.current = false;
      } catch (err) {
        console.error('Error checking Card War status:', err);
        cardWarCancelledRef.current = false;
      }
    }
  }, [cardWarJoined, userId, loadUserBalance]);

  // Subscribe to Card War realtime updates
  useEffect(() => {
    if (!userId) return;
    loadCardWarStatus();
    
    const debouncedLoad = debounce(loadCardWarStatus, 300);
    
    const cardWarChannel = supabase.channel('card-war-unified')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'card_war_games' }, debouncedLoad)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'card_war_entries' }, debouncedLoad)
      .subscribe();
    
    return () => {
      supabase.removeChannel(cardWarChannel);
    };
  }, [userId, loadCardWarStatus]);

  // Fallback polling for Card War
  useEffect(() => {
    if (!userId || !cardWarJoined) return;
    
    const interval = setInterval(() => {
      loadCardWarStatus();
    }, 5000);
    
    return () => clearInterval(interval);
  }, [userId, cardWarJoined, loadCardWarStatus]);

  // ==================== END CARD WAR FUNCTIONS ====================

  useEffect(() => {
    if (!currentRound?.end_time) return;
    const updateCountdown = async () => {
      const now = new Date().getTime();
      const end = new Date(currentRound.end_time).getTime();
      const diff = end - now;
      if (diff <= 0) {
        setCountdown("Drawing...");
        await supabase.functions.invoke('lottery-draw');
        setTimeout(loadLotteryData, 2000);
        return;
      }
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor(diff % (1000 * 60 * 60) / (1000 * 60));
      const seconds = Math.floor(diff % (1000 * 60) / 1000);
      setCountdown(`${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [currentRound?.end_time, loadLotteryData]);

  // Prediction countdown
  useEffect(() => {
    if (!predictionRound?.end_time) return;
    const updatePredictionCountdown = () => {
      const now = new Date().getTime();
      const end = new Date(predictionRound.end_time).getTime();
      const diff = end - now;
      if (diff <= 0) {
        setPredictionCountdown("Settling...");
        loadPredictionData();
        return;
      }
      const minutes = Math.floor(diff / (1000 * 60));
      const seconds = Math.floor(diff % (1000 * 60) / 1000);
      setPredictionCountdown(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
    };
    updatePredictionCountdown();
    const interval = setInterval(updatePredictionCountdown, 1000);
    return () => clearInterval(interval);
  }, [predictionRound?.end_time, loadPredictionData]);
  const checkUnclaimedPrize = async (uid: string) => {
    const {
      data: unclaimedRound
    } = await supabase.from('lottery_rounds').select('*').eq('winner_id', uid).eq('prize_claimed', false).eq('status', 'finished').order('round_number', {
      ascending: false
    }).limit(1).maybeSingle();
    if (unclaimedRound) {
      setUnclaimedPrize(unclaimedRound as LotteryRound);
      setShowWinPopup(true);
    }
  };
  const handleClaimPrize = async () => {
    if (!unclaimedPrize || !userId) return;
    setClaiming(true);
    try {
      const {
        data: profile
      } = await supabase.from('profiles').select('balance').eq('id', userId).single();
      if (!profile) throw new Error('Profile not found');
      const prizeAmount = parseFloat(String(unclaimedPrize.prize_amount || 0));
      const newBalance = parseFloat(String(profile.balance || 0)) + prizeAmount;
      await supabase.from('profiles').update({
        balance: newBalance
      }).eq('id', userId);
      await supabase.from('lottery_rounds').update({
        prize_claimed: true
      }).eq('id', unclaimedPrize.id);
      toast.success(`🎉 $${formatNumber(prizeAmount, 4)} claimed to your balance!`);
      setShowWinPopup(false);
      setUnclaimedPrize(null);
    } catch (error) {
      toast.error('Failed to claim prize');
    }
    setClaiming(false);
  };
  const handleBuyTickets = async () => {
    const {
      data: {
        session
      }
    } = await supabase.auth.getSession();
    if (!session) {
      toast.error("Please login to buy tickets");
      return;
    }
    if (!currentRound) {
      toast.error("No active lottery round");
      return;
    }
    if (ticketAmount < 1 || ticketAmount > 1000) {
      toast.error("Buy 1-1000 tickets at a time");
      return;
    }
    setBuyingTicket(true);
    try {
      const ticketPrice = currentRound.ticket_price;
      const totalCost = ticketPrice * ticketAmount;
      const {
        data: profile
      } = await supabase.from('profiles').select('balance').eq('id', session.user.id).single();
      if (!profile || parseFloat(String(profile.balance)) < totalCost) {
        toast.error(`Insufficient balance. Need $${totalCost.toFixed(4)}`);
        setBuyingTicket(false);
        return;
      }

      // Deduct balance first
      const newBalance = parseFloat(String(profile.balance)) - totalCost;
      await supabase.from('profiles').update({
        balance: newBalance
      }).eq('id', session.user.id);

      // OPTIMIZED: Use RPC for atomic upsert (1 row per user per round)
      // If user already has entry, increments ticket_count; otherwise inserts new row
      const { error: rpcError } = await supabase.rpc('buy_lottery_tickets', {
        p_round_id: currentRound.id,
        p_user_id: session.user.id,
        p_ticket_count: ticketAmount,
        p_amount_paid: totalCost
      });

      if (rpcError) {
        console.error('RPC error:', rpcError);
        throw rpcError;
      }

      // Update pot amount
      const newPot = parseFloat(String(currentRound.pot_amount)) + totalCost;
      await supabase.from('lottery_rounds').update({
        pot_amount: newPot,
        total_tickets: totalTickets + ticketAmount
      }).eq('id', currentRound.id);
      toast.success(`🎫 ${ticketAmount} ticket(s) purchased!`);
      setTicketAmount(1);
      loadLotteryData();
    } catch (error) {
      toast.error("Failed to buy tickets");
    }
    setBuyingTicket(false);
  };
  const handleWatchAd = async () => {
    const {
      data: {
        session
      }
    } = await supabase.auth.getSession();
    if (!session) {
      toast.error("Please login to earn rewards");
      return;
    }
    
    // Check if in cooldown
    if (cooldownUntil && cooldownUntil > Date.now()) {
      toast.error("Please wait for cooldown to finish");
      return;
    }
    
    // Check if already watching/showing ad
    if (isShowingAd || isWatchingAd) {
      return;
    }
    
    // Reset early return state
    setEarlyReturnDetected(false);
    
    // Record departure time
    const departureTime = Date.now();
    setAdDepartureTime(departureTime);
    setIsShowingAd(true);
    
    // Set timer target (user must stay away for 10 seconds)
    setAdTimerTarget(departureTime + MIN_WATCH_TIME);
    
    // Open ad URL in new tab
    window.open(AD_URL, '_blank');
  };
  
  // Handle early return detection with Visibility API
  useEffect(() => {
    if (!adDepartureTime || !isShowingAd) return;
    
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && adDepartureTime) {
        const timeAway = Date.now() - adDepartureTime;
        
        if (timeAway < MIN_WATCH_TIME) {
          // Returned too early!
          setEarlyReturnDetected(true);
          setIsShowingAd(false);
          setIsWatchingAd(false);
          setAdDepartureTime(null);
          setAdTimerTarget(null);
          toast.error(`⚠️ Ad not completed! You returned after ${(timeAway / 1000).toFixed(1)}s. Must watch for 10 seconds.`, {
            duration: 5000,
          });
        } else {
          // Watched long enough - mark as watching and start verification
          setIsShowingAd(false);
          setIsWatchingAd(true);
          handleAdComplete();
        }
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [adDepartureTime, isShowingAd]);
  
  // Also detect focus/blur for additional anti-cheat
  useEffect(() => {
    if (!adDepartureTime || !isShowingAd) return;
    
    const handleFocus = () => {
      if (adDepartureTime && isShowingAd) {
        const timeAway = Date.now() - adDepartureTime;
        if (timeAway < MIN_WATCH_TIME) {
          // Returned too early via focus
          setEarlyReturnDetected(true);
          setIsShowingAd(false);
          setIsWatchingAd(false);
          setAdDepartureTime(null);
          setAdTimerTarget(null);
          toast.error(`⚠️ Ad not completed! You returned after ${(timeAway / 1000).toFixed(1)}s. Must watch for 10 seconds.`, {
            duration: 5000,
          });
        }
      }
    };
    
    window.addEventListener('focus', handleFocus);
    
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [adDepartureTime, isShowingAd]);
  
  // Handle ad timer complete (for when user stays required time)
  const handleAdComplete = async () => {
    setIsWatchingAd(false);
    setAdTimerTarget(null);
    setAdDepartureTime(null);
    
    try {
      const result = await incrementAdWatch();
      
      if (result.success) {
        if (result.reward) {
          toast.success(`🎉 You earned $${result.reward}! All 10 ads completed!`);
        } else {
          toast.success(`✓ Ad ${result.newCount}/10 completed! +$0.80`);
        }
      } else {
        toast.error("Failed to record ad completion");
      }
    } catch (error) {
      toast.error("Failed to add reward");
    }
  };
  
  // Reset early return state when user tries again
  const handleRetryAd = () => {
    setEarlyReturnDetected(false);
  };
  const winChance = totalTickets > 0 && userTickets > 0 ? (userTickets / totalTickets * 100).toFixed(1) : "0";
  const ticketPrice = currentRound?.ticket_price || 2;
  const totalCost = ticketPrice * ticketAmount;

  // Calculate prediction odds
  const upOdds = predictionRound && predictionRound.up_pot > 0 ? (predictionRound.total_pot / predictionRound.up_pot * 0.95).toFixed(2) : "1.90";
  const downOdds = predictionRound && predictionRound.down_pot > 0 ? (predictionRound.total_pot / predictionRound.down_pot * 0.95).toFixed(2) : "1.90";
  return <div className="h-full flex flex-col bg-background p-4 pb-20 overflow-y-auto">
      {/* Login Prompt for non-logged users */}
      {!userId && (
        <LoginPromptBanner variant="full" className="mb-4 mx-0" />
      )}
      
      {/* Winner Congratulations Popup */}
      <Dialog open={showWinPopup} onOpenChange={setShowWinPopup}>
        <DialogContent className="bg-gradient-to-b from-amber-900/90 to-background border-amber-500/50 max-w-sm text-center">
          <DialogTitle className="sr-only">Lottery Winner</DialogTitle>
          <div className="py-6">
            <div className="flex justify-center mb-4">
              <div className="relative">
                <PartyPopper className="w-16 h-16 text-amber-400 animate-bounce" />
                <Crown className="w-8 h-8 text-amber-300 absolute -top-2 -right-2" />
              </div>
            </div>
            <h2 className="text-2xl font-bold text-amber-400 mb-2">🎉 Congratulations! 🎉</h2>
            <p className="text-muted-foreground mb-4">You won Round #{unclaimedPrize?.round_number}!</p>
            <div className="bg-black/30 rounded-xl p-4 mb-6">
              <div className="text-sm text-muted-foreground mb-1">Your Prize</div>
              <div className="text-3xl font-bold text-amber-400">${formatNumber(unclaimedPrize?.prize_amount || 0, 4)}</div>
            </div>
            <Button onClick={handleClaimPrize} disabled={claiming} className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold h-12 text-lg" aria-label="Claim prize">
              {claiming ? "Claiming..." : <><Trophy className="w-5 h-5 mr-2" />Claim Prize</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* CAPTCHA Dialog for Reward Hub */}
      <Dialog open={showCaptcha} onOpenChange={setShowCaptcha}>
        <DialogContent className="max-w-sm text-center">
          <DialogTitle className="sr-only">Verification Required</DialogTitle>
          <div className="py-4">
            <div className="flex justify-center mb-4">
              <ShieldCheck className="w-12 h-12 text-primary" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Verify You're Human</h3>
            <p className="text-muted-foreground mb-4">Solve this to claim your reward</p>
            <div className="bg-secondary rounded-lg p-4 mb-4">
              <div className="text-2xl font-bold font-mono">{currentCaptcha.question}</div>
            </div>
            <Input type="number" placeholder="Your answer" value={captchaAnswer} onChange={e => setCaptchaAnswer(e.target.value)} className="text-center text-lg mb-4" />
            <Button onClick={verifyCaptchaAndClaim} disabled={claiming} className="w-full" aria-label="Verify and claim">
              {claiming ? "Claiming..." : "Verify & Claim"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>


      {/* Lottery Card - FIRST */}
      <div id="lottery-section" className="bg-gradient-to-r from-purple-500/20 to-pink-500/20 rounded-xl p-4 border border-purple-500/30 mb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-purple-500/20">
              <Ticket className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <h3 className="font-semibold text-lg">Hourly Lottery</h3>
              <p className="text-xs text-muted-foreground">Round #{currentRound?.round_number || 1}</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Pot Amount</div>
            <div className="text-2xl font-bold text-purple-400">${formatNumber(currentRound?.pot_amount || 0, 4)}</div>
          </div>
        </div>

        {/* Countdown Timer - Clean Professional Design */}
        <div className="rounded-xl p-4 mb-4 bg-card/50 border border-border">
          <div className="flex items-center justify-between">
            {/* Left - Label */}
            <div className="flex items-center gap-2">
              <Timer className="w-5 h-5 text-purple-400" />
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Next Draw</span>
            </div>
            
            {/* Right - Timer Display */}
            <div className="flex items-center gap-1.5">
              {(countdown || "00:00:00").split(":").map((unit, i) => (
                <div key={i} className="flex items-center">
                  <div className="bg-purple-500/15 rounded-lg px-3 py-2 border border-purple-500/20">
                    <span className="text-2xl font-mono font-bold text-purple-400 tabular-nums">
                      {unit}
                    </span>
                  </div>
                  {i < 2 && <span className="text-purple-400/60 font-bold mx-1 text-xl">:</span>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2 mb-4 text-center">
          <div className="bg-black/20 rounded-lg p-2">
            <div className="text-lg font-bold">{totalTickets}</div>
            <div className="text-xs text-muted-foreground">Total Tickets</div>
          </div>
          <div 
            className="bg-black/20 rounded-lg p-2 cursor-pointer hover:bg-primary/20 hover:border-primary/50 border border-transparent transition-all active:scale-95"
            onClick={() => setShowTicketsModal(true)}
          >
            <div className="text-lg font-bold text-primary">{userTickets}</div>
            <div className="text-xs text-muted-foreground">Your Tickets</div>
          </div>
          <div className="bg-black/20 rounded-lg p-2">
            <div className="text-lg font-bold text-success">{winChance}%</div>
            <div className="text-xs text-muted-foreground">Win Chance</div>
          </div>
        </div>

        {/* Quick Buy Buttons - Premium Tiers (Unified Purple/Pink Theme) */}
        <div className="grid grid-cols-4 gap-1.5 mb-3">
          <button
            onClick={() => setTicketAmount(5)}
            className={`p-2 rounded-lg border transition-all text-center ${
              ticketAmount === 5 
                ? 'border-purple-400/60 bg-purple-500/25' 
                : 'border-purple-400/30 bg-purple-500/10 hover:bg-purple-500/20'
            }`}
          >
            <div className="text-sm font-bold text-purple-400/90">5</div>
            <div className="text-[8px] text-purple-300/60">Basic</div>
          </button>
          <button
            onClick={() => setTicketAmount(10)}
            className={`p-2 rounded-lg border transition-all text-center ${
              ticketAmount === 10 
                ? 'border-purple-400/70 bg-purple-500/30' 
                : 'border-purple-400/40 bg-purple-500/15 hover:bg-purple-500/25'
            }`}
          >
            <div className="text-sm font-bold text-purple-400">10</div>
            <div className="text-[8px] text-purple-300/70">Standard</div>
          </button>
          <button
            onClick={() => setTicketAmount(50)}
            className={`p-2 rounded-lg border transition-all text-center relative overflow-hidden ${
              ticketAmount === 50 
                ? 'border-pink-400/70 bg-gradient-to-br from-purple-500/35 to-pink-500/35' 
                : 'border-pink-400/40 bg-gradient-to-br from-purple-500/15 to-pink-500/15 hover:from-purple-500/25 hover:to-pink-500/25'
            }`}
          >
            <div className="text-sm font-bold text-pink-400">50</div>
            <div className="text-[8px] text-pink-300/70 font-medium">Premium</div>
          </button>
          <button
            onClick={() => setTicketAmount(100)}
            className={`p-2 rounded-lg border transition-all text-center relative overflow-hidden ${
              ticketAmount === 100 
                ? 'border-purple-400 bg-gradient-to-br from-purple-500/40 via-pink-500/40 to-purple-500/40 shadow-md shadow-purple-500/40' 
                : 'border-purple-400/50 bg-gradient-to-br from-purple-500/20 via-pink-500/20 to-purple-500/20 hover:from-purple-500/30 hover:via-pink-500/30 hover:to-purple-500/30'
            }`}
          >
            <div className="text-sm font-bold bg-gradient-to-r from-purple-300 via-pink-300 to-purple-300 bg-clip-text text-transparent">100</div>
            <div className="text-[8px] text-purple-300/80 font-semibold uppercase">VIP</div>
          </button>
        </div>

        {/* Ticket Amount Selector */}
        <div className="bg-black/20 rounded-lg p-3 mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">Tickets</span>
            <span className="text-sm text-muted-foreground">Price (USDT)</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 flex-1">
              <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setTicketAmount(Math.max(1, ticketAmount - 1))} disabled={ticketAmount <= 1} aria-label="Decrease ticket amount">
                <Minus className="w-4 h-4" />
              </Button>
              <Input type="number" value={ticketAmount} onChange={e => setTicketAmount(Math.max(1, parseInt(e.target.value) || 1))} className="text-center font-bold text-lg h-10" min={1} />
              <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setTicketAmount(ticketAmount + 1)} aria-label="Increase ticket amount">
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            <div className="text-right min-w-[100px]">
              <div className="text-xl font-bold text-white font-mono">${totalCost.toFixed(2)}</div>
            </div>
          </div>
        </div>

        {/* Buy Ticket Button */}
        <Button onClick={() => handleBuyTickets()} disabled={buyingTicket} className="w-full bg-purple-500 hover:bg-purple-600 text-white font-semibold h-12" aria-label="Buy lottery tickets">
          {buyingTicket ? "Buying..." : <><Ticket className="w-5 h-5 mr-2" />Buy {ticketAmount} Ticket{ticketAmount > 1 ? 's' : ''} - ${totalCost.toFixed(4)}</>}
        </Button>


        {/* Leaderboard Button */}
        <Button variant="outline" className="w-full mt-3" onClick={() => setShowLeaderboard(!showLeaderboard)} aria-label="Toggle leaderboard">
          <Award className="w-4 h-4 mr-2" />
          {showLeaderboard ? 'Hide' : 'View'} Winner Leaderboard
        </Button>
      </div>

      {/* Winner Leaderboard */}
      {showLeaderboard && leaderboard.length > 0 && <div className="bg-card rounded-xl p-4 border border-border mb-4">
          <div className="flex items-center gap-2 mb-4">
            <Crown className="w-5 h-5 text-amber-500" />
            <span className="font-semibold">Winner Leaderboard</span>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {leaderboard.map((winner, index) => <div key={winner.round_number} className={`flex items-center justify-between p-3 rounded-lg ${index === 0 ? 'bg-amber-500/20 border border-amber-500/30' : index === 1 ? 'bg-gray-400/20 border border-gray-400/30' : index === 2 ? 'bg-orange-700/20 border border-orange-700/30' : 'bg-black/20'}`}>
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${index === 0 ? 'bg-amber-500 text-black' : index === 1 ? 'bg-gray-400 text-black' : index === 2 ? 'bg-orange-700 text-white' : 'bg-muted text-muted-foreground'}`}>
                    {index + 1}
                  </div>
                  <div>
                    <div className="text-sm font-medium">{winner.winner_id.slice(0, 8)}...</div>
                    <div className="text-xs text-muted-foreground">Round #{winner.round_number} • {winner.total_tickets} tickets</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-amber-400">${formatNumber(winner.prize_amount, 2)}</div>
                </div>
              </div>)}
          </div>
        </div>}

      {/* Coin Flip Game - Multiplayer */}
      <div id="coinflip-section" className="bg-card rounded-xl p-4 border border-border mb-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="text-sm uppercase tracking-widest font-semibold text-[#ecb009] bg-secondary">
            {coinFlipGame?.status === 'playing' ? '🎮 GAME IN PROGRESS' : 'Coin Flip Battle'}
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40">
            <span className="text-base font-bold text-amber-400">∞</span>
            <span className="text-xs font-semibold text-amber-400">Prize</span>
          </div>
        </div>

        {/* Side Selection - Can change during playing phase too */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          {/* BTC - HEADS */}
          <button 
            onClick={() => handleSideChange("heads")} 
            className={`p-5 rounded-xl border-2 transition-all flex flex-col items-center gap-3 ${
              coinFlipSide === "heads" 
                ? "border-orange-500 bg-orange-500/20" 
                : "border-border bg-card hover:border-orange-500/50"
            }`}
          >
            {/* BTC Logo */}
            <div 
              className="w-12 h-12 rounded-full flex items-center justify-center relative"
              style={{
                background: "linear-gradient(135deg, #f7931a 0%, #ffb347 100%)",
                boxShadow: coinFlipSide === "heads" ? "0 0 20px rgba(247,147,26,0.5)" : "none",
              }}
            >
              <svg width="28" height="28" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M23.638 14.904c.32-2.13-1.303-3.277-3.522-4.04l.72-2.886-1.757-.438-.7 2.811c-.462-.115-.937-.224-1.408-.332l.706-2.832-1.756-.438-.72 2.885c-.382-.087-.757-.173-1.12-.264l.002-.009-2.424-.604-.467 1.877s1.303.299 1.276.317c.712.178.84.649.819 1.023l-.82 3.29c.049.012.112.03.182.057l-.185-.046-1.149 4.607c-.087.216-.308.54-.805.417.017.025-1.276-.318-1.276-.318l-.872 2.014 2.288.57c.426.106.843.218 1.255.323l-.727 2.92 1.754.437.72-2.888c.479.13.943.25 1.398.363l-.718 2.876 1.756.438.727-2.914c2.995.567 5.248.338 6.197-2.37.764-2.182-.038-3.44-1.614-4.26 1.148-.265 2.012-1.02 2.244-2.58zm-4.017 5.634c-.543 2.182-4.217.999-5.41.705l.966-3.87c1.193.298 5.01.887 4.444 3.165zm.543-5.667c-.495 1.988-3.555.978-4.546.73l.875-3.512c.991.248 4.185.709 3.67 2.782z" fill="white"/>
              </svg>
            </div>
            <div className="font-bold text-base" style={{ color: coinFlipSide === "heads" ? "#f7931a" : undefined }}>
              BTC
            </div>
          </button>

          {/* ETH - TAILS */}
          <button 
            onClick={() => handleSideChange("tails")} 
            className={`p-5 rounded-xl border-2 transition-all flex flex-col items-center gap-3 ${
              coinFlipSide === "tails" 
                ? "border-indigo-500 bg-indigo-500/20" 
                : "border-border bg-card hover:border-indigo-500/50"
            }`}
          >
            {/* ETH Logo */}
            <div 
              className="w-12 h-12 rounded-full flex items-center justify-center relative"
              style={{
                background: "linear-gradient(135deg, #627eea 0%, #8c9eff 100%)",
                boxShadow: coinFlipSide === "tails" ? "0 0 20px rgba(98,126,234,0.5)" : "none",
              }}
            >
              <svg width="20" height="32" viewBox="0 0 256 417" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M127.961 0l-2.795 9.5v275.668l2.795 2.79 127.962-75.638L127.961 0z" fill="rgba(255,255,255,0.6)"/>
                <path d="M127.962 0L0 212.32l127.962 75.639V154.158V0z" fill="white"/>
                <path d="M127.961 312.187l-1.575 1.92v98.199l1.575 4.601 128.038-180.32-127.038 75.6z" fill="rgba(255,255,255,0.6)"/>
                <path d="M127.962 416.905v-104.72L0 236.585l127.962 180.32z" fill="white"/>
                <path d="M127.961 287.958l127.96-75.637-127.96-58.162v133.799z" fill="rgba(255,255,255,0.3)"/>
                <path d="M0 212.32l127.96 75.638V154.158L0 212.32z" fill="rgba(255,255,255,0.6)"/>
              </svg>
            </div>
            <div className="font-bold text-base" style={{ color: coinFlipSide === "tails" ? "#627eea" : undefined }}>
              ETH
            </div>
          </button>
        </div>

        {/* Game Stats - Compact */}
        <div className="grid grid-cols-2 gap-2 mb-3">
          {/* Players */}
          <div className={`border rounded-lg p-2 ${coinFlipGame?.status === 'playing' ? 'bg-red-500/10 border-red-500/30' : 'bg-card border-border'}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-primary" />
                <span className="text-[10px] text-muted-foreground">Players</span>
              </div>
              <div className={`w-1.5 h-1.5 rounded-full ${coinFlipPlayerCount > 0 ? 'bg-green-500 animate-pulse' : 'bg-muted'}`} />
            </div>
            <div className="text-xl font-bold text-foreground mt-0.5">{coinFlipPlayerCount}/3</div>
          </div>

          {/* Timer */}
          <div className={`border rounded-lg p-2 ${coinFlipGame?.status === 'playing' ? 'bg-red-500/10 border-red-500/30' : 'bg-card border-border'}`}>
            <div className="flex items-center gap-1.5">
              <Timer className={`w-3.5 h-3.5 ${coinFlipGame?.status === 'playing' ? 'text-red-500' : 'text-amber-500'}`} />
              <span className="text-[10px] text-muted-foreground">
                {coinFlipGame?.status === 'playing' ? 'FLIP IN' : 'Timer'}
              </span>
            </div>
            <GamePhaseTimer 
              deadline={coinFlipGame?.status === 'playing' ? coinFlipGame.game_deadline : coinFlipGame?.matching_deadline || null} 
              isGamePhase={coinFlipGame?.status === 'playing'} 
              isJoined={coinFlipJoined} 
              joinedAt={coinFlipJoinedAt}
              onExpire={handleTimerExpire} 
            />
          </div>
        </div>

        {/* User's Personal Stats - Paid / Won / Profit */}
        <div className="border border-border rounded-lg p-2 mb-3 bg-secondary/20 py-0 px-0">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[9px] uppercase tracking-wider text-muted-foreground">Your Stats</span>
            <span className="text-[9px] text-muted-foreground">{userCoinFlipStats.gamesPlayed} games</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {/* PAID */}
            <div className="bg-background/50 rounded-md py-1.5 px-1">
              <div className="text-[9px] uppercase text-muted-foreground">Paid</div>
              <div className="text-sm font-bold text-destructive-foreground">${formatNumber(userCoinFlipStats.totalPaid, 0)}</div>
            </div>
            {/* WON */}
            <div className="bg-background/50 rounded-md py-1.5 px-1">
              <div className="text-[9px] uppercase text-muted-foreground">Won</div>
              <div className="text-sm font-bold text-green-400">${formatNumber(userCoinFlipStats.totalWon, 0)}</div>
            </div>
            {/* PROFIT */}
            <div className="bg-background/50 rounded-md py-1.5 px-1">
              <div className="text-[9px] uppercase text-muted-foreground">Profit</div>
              <div className={`text-sm font-bold ${userCoinFlipStats.profit >= 0 ? 'text-amber-400' : 'text-red-400'}`}>
                {userCoinFlipStats.profit >= 0 ? '+' : ''}${formatNumber(userCoinFlipStats.profit, 0)}
              </div>
            </div>
          </div>
        </div>

        {/* Current Game Info - Small */}
        

        {/* Action Button */}
        {coinFlipJoined ? <div className="space-y-3">
            <div className="w-full h-12 rounded-lg flex items-center justify-center gap-2 bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-500/30">
              {coinFlipGame?.status === 'playing' ? (
                <span className="text-amber-400 font-medium flex items-center gap-2">
                  ⚡ Select your side NOW! Auto-loss if you don't choose!
                </span>
              ) : (
                <span className="text-amber-400 font-medium flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Finding players... ({coinFlipPlayerCount}/3)
                </span>
              )}
            </div>
            <div className="text-center text-xs text-muted-foreground">
              {coinFlipGame?.status !== 'playing' && 
                '⏱️ If no match found, you\'ll be refunded automatically'}
            </div>
          </div> : <Button
            onClick={hasEnoughBalance ? handleJoinCoinFlip : undefined} 
            disabled={coinFlipJoining || !coinFlipSide} 
            className={`w-full font-semibold h-12 text-base rounded-lg transition-all duration-200 hover:brightness-110 disabled:opacity-50 ${
              !coinFlipSide ? 'animate-pulse' : ''
            }`}
            style={{
              background: hasEnoughBalance ? "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)" : "#71717a",
              color: "#18181b",
              boxShadow: hasEnoughBalance ? "0 0 20px rgba(245,158,11,0.4)" : "none",
            }}
          >
            <span className="flex items-center justify-center gap-2">
              {coinFlipJoining ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Joining...</span>
                </>
              ) : (
                <>
                  <Coins className="w-4 h-4" />
                  <span>{coinFlipSide ? `JOIN GAME ($${ENTRY_FEE})` : `SELECT A SIDE ($${ENTRY_FEE})`}</span>
                </>
              )}
            </span>
          </Button>}
      </div>

      {/* Coin Flip Result Dialog */}
      <Dialog open={showCoinFlipResult} onOpenChange={setShowCoinFlipResult}>
        <DialogContent className={`max-w-sm text-center ${coinFlipWon ? 'border-green-500/50' : 'border-red-500/50'}`}>
          <DialogTitle className="sr-only">Coin Flip Result</DialogTitle>
          <div className="py-6">
            <div className="flex justify-center mb-4">
              {coinFlipWon ? <div className="w-24 h-24 rounded-full bg-green-500/20 flex items-center justify-center">
                  <PartyPopper className="w-12 h-12 text-green-400" />
                </div> : <div className="w-24 h-24 rounded-full bg-red-500/20 flex items-center justify-center">
                  <AlertCircle className="w-12 h-12 text-red-400" />
                </div>}
            </div>
            <h2 className={`text-2xl font-bold mb-2 ${coinFlipWon ? 'text-green-400' : 'text-red-400'}`}>
              {coinFlipWon ? '🎉 You Won!' : '❌ You Lost'}
            </h2>
            <p className="text-muted-foreground mb-4">
              The winning side was <span className="font-bold text-foreground uppercase">{coinFlipGame?.winner_side}</span>
            </p>
            {coinFlipWon && <div className="bg-green-500/20 rounded-xl p-4 mb-4">
                <div className="text-sm text-muted-foreground mb-1">Your Winnings</div>
                <div className="text-3xl font-bold text-green-400">
                  +${coinFlipWinAmount.toFixed(2)}
                </div>
              </div>}
            {!coinFlipWon && <div className="bg-red-500/20 rounded-xl p-4 mb-4">
                <div className="text-sm text-muted-foreground mb-1">You Lost</div>
                <div className="text-3xl font-bold text-red-400">
                  -${ENTRY_FEE}
                </div>
              </div>}
            <Button onClick={() => {
            setShowCoinFlipResult(false);
            setCoinFlipSide(null);
            setCoinFlipJoined(false);
            setCoinFlipJoinedAt(null); // Reset timer
            loadCoinFlipStatus();
          }} className="w-full">
              Play Again
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Time's Up - Choose Next or Refund */}
      <Dialog open={showCoinFlipCancelled} onOpenChange={setShowCoinFlipCancelled}>
        <DialogContent className="max-w-sm text-center border-amber-500/50">
          <DialogTitle className="sr-only">Game Timeout</DialogTitle>
          <div className="py-6">
            <div className="flex justify-center mb-4">
              <div className="w-20 h-20 rounded-full bg-amber-500/20 flex items-center justify-center">
                <Clock className="w-10 h-10 text-amber-400" />
              </div>
            </div>
            <h2 className="text-2xl font-bold mb-2 text-amber-400">
              Time's Up!
            </h2>
            <p className="text-muted-foreground mb-4">
              No match found. Would you like to keep searching or get a refund?
            </p>
            <div className="flex gap-3">
              <Button 
                onClick={async () => {
                  cancelledShownRef.current = false;
                  setShowCoinFlipCancelled(false);
                  // Reset timer for new search
                  setCoinFlipJoinedAt(Date.now());
                  // Stay in queue - trigger new game search
                  await loadCoinFlipStatus();
                }} 
                className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 text-black font-semibold hover:brightness-110"
              >
                Keep Searching
              </Button>
              <Button 
                onClick={async () => {
                  cancelledShownRef.current = false;
                  setShowCoinFlipCancelled(false);
                  // Call leave action to get refund
                  try {
                    await supabase.functions.invoke('coin-flip-game', {
                      body: { action: 'leave' }
                    });
                    toast.success(`🔄 $${ENTRY_FEE} refunded to your balance!`);
                  } catch (err) {
                    console.error('Refund error:', err);
                  }
                  setCoinFlipSide(null);
                  setCoinFlipJoined(false);
                  setCoinFlipJoinedAt(null); // Reset timer
                  setCoinFlipGame(null);
                  // Refresh balance
                  if (userId) loadUserBalance(userId);
                }} 
                variant="outline"
                className="flex-1 border-muted-foreground/30"
              >
                Refund ${ENTRY_FEE}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Your Tickets Modal */}
      <Dialog open={showTicketsModal} onOpenChange={setShowTicketsModal}>
        <DialogContent className="max-w-sm border-purple-500/50 bg-gradient-to-b from-purple-900/90 to-background p-0 overflow-hidden">
          <DialogTitle className="sr-only">Your Lottery Tickets</DialogTitle>
          <div className="relative">
            {/* Header with glow effect */}
            <div className="relative p-6 pb-4 text-center">
              <div className="absolute inset-0 bg-gradient-to-b from-purple-500/20 to-transparent" />
              <div className="relative">
                <div className="flex justify-center mb-4">
                  <div className="relative">
                    <div className="w-20 h-20 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/50 animate-pulse">
                      <Ticket className="w-10 h-10 text-white" />
                    </div>
                    {userTickets > 0 && (
                      <div className="absolute -top-1 -right-1 w-8 h-8 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 flex items-center justify-center text-black font-bold text-sm shadow-lg">
                        {userTickets}
                      </div>
                    )}
                  </div>
                </div>
                <h2 className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent mb-1">
                  Your Tickets
                </h2>
                <p className="text-sm text-muted-foreground">
                  Round #{currentRound?.round_number || 1}
                </p>
              </div>
            </div>

            {/* Tickets Info */}
            <div className="px-6 pb-6">
              {userTickets === 0 ? (
                <div className="text-center py-6">
                  <div className="text-6xl mb-4">🎟️</div>
                  <p className="text-muted-foreground mb-2">You don't have any tickets yet</p>
                  <p className="text-xs text-muted-foreground">Buy tickets to increase your winning chances!</p>
                </div>
              ) : (
                <>
                  {/* Ticket Visual Grid */}
                  <div className="bg-black/30 rounded-xl p-4 mb-4">
                    <div className="flex flex-wrap gap-2 justify-center max-h-32 overflow-y-auto">
                      {Array.from({ length: Math.min(userTickets, 50) }).map((_, i) => (
                        <div 
                          key={i} 
                          className="w-8 h-10 rounded-md bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-[10px] font-bold text-white shadow-md hover:scale-110 transition-transform cursor-default"
                          style={{ animationDelay: `${i * 50}ms` }}
                        >
                          <Ticket className="w-4 h-4" />
                        </div>
                      ))}
                      {userTickets > 50 && (
                        <div className="w-8 h-10 rounded-md bg-muted flex items-center justify-center text-xs font-bold text-muted-foreground">
                          +{userTickets - 50}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Stats Cards */}
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="bg-black/20 rounded-lg p-3 text-center border border-purple-500/20">
                      <div className="text-2xl font-bold text-purple-400">{userTickets}</div>
                      <div className="text-xs text-muted-foreground">Your Tickets</div>
                    </div>
                    <div className="bg-black/20 rounded-lg p-3 text-center border border-green-500/20">
                      <div className="text-2xl font-bold text-green-400">{winChance}%</div>
                      <div className="text-xs text-muted-foreground">Win Chance</div>
                    </div>
                  </div>

                  {/* Win Chance Info */}
                  <div className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/30 rounded-lg p-3 mb-4">
                    <div className="flex items-start gap-2">
                      <Trophy className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-amber-400">More tickets = Higher chances!</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Each ticket increases your probability of winning. Buy more to boost your odds!
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Position in Leaderboard */}
                  {ticketHolders.length > 0 && (
                    <div className="bg-black/20 rounded-lg p-3 border border-muted/20">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">Your Position</span>
                        <span className="font-bold text-primary">
                          #{ticketHolders.findIndex(h => h.user_id === userId) + 1} of {ticketHolders.length}
                        </span>
                      </div>
                    </div>
                  )}
                </>
              )}

              <Button 
                onClick={() => setShowTicketsModal(false)} 
                className="w-full mt-4 bg-purple-500 hover:bg-purple-600"
              >
                {userTickets === 0 ? 'Buy Tickets' : 'Close'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Watch & Earn - $RAIN Section */}
      <div id="rain-section" className="relative overflow-hidden rounded-2xl p-5 mb-4" style={{
        background: "linear-gradient(180deg, #0f172a 0%, #1e293b 100%)",
        border: "1px solid rgba(16,185,129,0.3)",
        boxShadow: "0 10px 40px rgba(0,0,0,0.3), 0 0 60px rgba(16,185,129,0.1)",
      }}>
        {/* Liquid Fill Background - Rises as ads are watched */}
        <div 
          className="absolute inset-x-0 bottom-0 pointer-events-none"
          style={{
            height: `${(adsWatched / 10) * 100}%`,
            background: "linear-gradient(180deg, rgba(16,185,129,0.3) 0%, rgba(5,150,105,0.5) 50%, rgba(4,120,87,0.7) 100%)",
            transition: "height 0.8s cubic-bezier(0.4, 0, 0.2, 1)",
            borderTop: adsWatched > 0 ? "2px solid rgba(52,211,153,0.6)" : "none",
          }}
        >
          {/* Wave Effect on top of fill */}
          {adsWatched > 0 && (
            <div 
              className="absolute inset-x-0 -top-3 h-6 pointer-events-none opacity-60"
              style={{
                background: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 120'%3E%3Cpath d='M0,60 C200,100 400,20 600,60 C800,100 1000,20 1200,60' stroke='rgba(52,211,153,0.8)' stroke-width='3' fill='none'/%3E%3C/svg%3E\")",
                backgroundSize: "300px 100%",
                animation: "wave-flow 2s linear infinite",
              }}
            />
          )}
        </div>
        
        {/* Accumulated Dollar Display */}
        {adsWatched > 0 && (
          <div 
            className="absolute bottom-4 right-4 px-3 py-2 rounded-xl pointer-events-none z-20"
            style={{
              background: "rgba(0,0,0,0.6)",
              backdropFilter: "blur(8px)",
              border: "1px solid rgba(16,185,129,0.4)",
            }}
          >
            <div className="text-[10px] text-emerald-400/70 uppercase tracking-wider mb-0.5">Earned</div>
            <span className="text-xl font-black text-emerald-400">+${(adsWatched * 0.8).toFixed(2)}</span>
          </div>
        )}
        
        {/* Floating dollars */}
        {adsWatched > 0 && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {[...Array(Math.min(adsWatched, 4))].map((_, i) => (
              <div
                key={i}
                className="absolute text-emerald-300/30 font-bold text-lg"
                style={{
                  left: `${20 + i * 20}%`,
                  bottom: `${5 + Math.min((adsWatched / 10) * 50, 40)}%`,
                  animation: "float-gentle 3s ease-in-out infinite",
                  animationDelay: `${i * 0.7}s`,
                }}
              >
                $
              </div>
            ))}
          </div>
        )}
        
        <div className="relative z-10">
          {/* Header */}
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div 
                className="p-3 rounded-xl relative"
                style={{
                  background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                  boxShadow: "0 4px 20px rgba(16,185,129,0.4)",
                }}
              >
                <DollarSign className="w-7 h-7 text-white" />
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-yellow-400 rounded-full" 
                  style={{ animation: "pulse-glow 2s ease-in-out infinite" }} 
                />
              </div>
              <div>
                <h3 className="font-bold text-2xl text-white flex items-center gap-2">
                  $RAIN
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 font-medium uppercase tracking-wider">
                    Free
                  </span>
                </h3>
                
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-emerald-400/60 uppercase tracking-widest mb-1">Total Reward</div>
              <div 
                className="text-4xl font-black"
                style={{
                  background: "linear-gradient(135deg, #10b981 0%, #34d399 50%, #6ee7b7 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  textShadow: "0 0 30px rgba(16,185,129,0.3)",
                }}
              >
                $8
              </div>
            </div>
          </div>
          
          {/* Progress Section */}
          <div className="mb-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-emerald-300/80 font-medium">Progress</span>
              <span className="text-sm font-bold text-emerald-400">{adsWatched}/10 ads</span>
            </div>
            
            {/* Progress Bar */}
            <div className="relative h-3 rounded-full overflow-hidden" style={{ background: "rgba(0,0,0,0.4)" }}>
              <div 
                className="absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${(adsWatched / 10) * 100}%`,
                  background: "linear-gradient(90deg, #10b981 0%, #34d399 50%, #6ee7b7 100%)",
                  boxShadow: "0 0 15px rgba(16,185,129,0.5)",
                }}
              />
              {/* Shimmer effect */}
              <div 
                className="absolute inset-0"
                style={{
                  background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)",
                  animation: "shimmer-slide 2s infinite",
                }}
              />
            </div>
            
            {/* Progress Dots */}
            <div className="flex justify-between mt-3 px-1">
              {[...Array(10)].map((_, i) => (
                <div 
                  key={i}
                  className="relative transition-all duration-300"
                  style={{
                    width: 20,
                    height: 20,
                  }}
                >
                  <div 
                    className="w-full h-full rounded-full flex items-center justify-center text-[8px] font-bold transition-all duration-500"
                    style={{
                      background: i < adsWatched 
                        ? "linear-gradient(135deg, #10b981, #34d399)" 
                        : "rgba(0,0,0,0.3)",
                      border: i < adsWatched 
                        ? "2px solid rgba(52,211,153,0.5)" 
                        : "2px solid rgba(16,185,129,0.2)",
                      color: i < adsWatched ? "#fff" : "rgba(16,185,129,0.4)",
                      boxShadow: i < adsWatched ? "0 0 10px rgba(16,185,129,0.5)" : "none",
                      transform: i < adsWatched ? "scale(1.1)" : "scale(1)",
                    }}
                  >
                    {i < adsWatched ? "✓" : i + 1}
                  </div>
                </div>
              ))}
            </div>
          </div>

          
          {/* Watch Ad Button - with Enhanced States */}
          {earlyReturnDetected ? (
            // Early Return Error State
            <div 
              className="w-full rounded-xl p-5 text-center"
              style={{
                background: "linear-gradient(135deg, #450a0a 0%, #7f1d1d 100%)",
                border: "2px solid rgba(239,68,68,0.5)",
              }}
            >
              <div className="text-red-400 font-bold text-xl mb-2 flex items-center justify-center gap-2">
                <AlertCircle className="w-6 h-6" />
                NO REWARD EARNED
              </div>
              <p className="text-sm text-red-300/80 mb-4">
                You must watch the ad for at least 10 seconds.<br />
                Stay on the ad page until the timer completes!
              </p>
              <Button 
                onClick={handleRetryAd}
                className="bg-red-500 hover:bg-red-600 text-white font-bold px-8"
              >
                <Play className="w-4 h-4 mr-2" />
                TRY AGAIN
              </Button>
            </div>
          ) : isShowingAd && adTimerTarget ? (
            // Watching Ad - Large Timer Display
            <div 
              className="w-full rounded-xl p-6 text-center relative overflow-hidden"
              style={{
                background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
                border: "2px solid rgba(16,185,129,0.5)",
              }}
            >
              <div className="text-sm text-emerald-400/70 mb-3 flex items-center justify-center gap-2">
                <Timer className="w-4 h-4 animate-pulse" />
                WATCHING AD - STAY ON AD PAGE
              </div>
              
              {/* LARGE TIMER */}
              <div className="text-5xl font-mono font-black text-emerald-400 mb-4">
                <PrecisionTimer 
                  targetTime={adTimerTarget} 
                  format="ad" 
                  onComplete={() => {}} 
                />
              </div>
              
              <div className="text-xs text-emerald-300/60 mb-4">
                Return here after timer ends to claim +$0.80
              </div>
              
              {/* Progress bar */}
              <div className="h-2.5 rounded-full bg-black/40 overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400"
                  style={{ 
                    width: `${Math.min(100, ((Date.now() - (adDepartureTime || Date.now())) / MIN_WATCH_TIME) * 100)}%`,
                    transition: "width 100ms linear" 
                  }}
                />
              </div>
            </div>
          ) : isWatchingAd ? (
            // Success - Processing reward
            <Button 
              disabled
              className="w-full font-bold h-14 text-base relative overflow-hidden group rounded-xl"
              style={{
                background: "rgba(16,185,129,0.2)",
                border: "1px solid rgba(16,185,129,0.3)",
              }}
            >
              <span className="relative z-10 flex items-center justify-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                <span className="text-emerald-400 font-bold">PROCESSING REWARD...</span>
              </span>
            </Button>
          ) : cooldownUntil && cooldownUntil > Date.now() ? (
            // Cycle cooldown - 15 minute countdown (MM:SS:MMM format)
            <Button 
              disabled
              className="w-full font-bold h-14 text-base relative overflow-hidden group rounded-xl"
              style={{
                background: "rgba(16,185,129,0.2)",
                border: "1px solid rgba(16,185,129,0.3)",
              }}
            >
              <span className="relative z-10 flex items-center justify-center gap-3 text-amber-400">
                <Clock className="w-5 h-5" />
                <span>COOLDOWN </span>
                <PrecisionTimer 
                  targetTime={cooldownUntil} 
                  format="cooldown" 
                  onComplete={clearCooldown} 
                />
              </span>
            </Button>
          ) : (
            // Ready to watch
            <Button 
              onClick={handleWatchAd} 
              disabled={adProgressLoading || isShowingAd} 
              className="w-full font-bold h-14 text-base relative overflow-hidden group rounded-xl"
              style={{
                background: "linear-gradient(135deg, #10b981 0%, #059669 50%, #047857 100%)",
                boxShadow: "0 6px 30px rgba(16,185,129,0.4)",
                border: "1px solid rgba(16,185,129,0.3)",
              }}
            >
              {/* Button Shine Effect */}
              <div 
                className="absolute inset-0"
                style={{
                  background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.15) 50%, transparent 100%)",
                  animation: "button-shine 3s ease-in-out infinite",
                }}
              />
              <span className="relative z-10 flex items-center justify-center gap-3">
                <div 
                  className="w-10 h-10 rounded-full flex items-center justify-center"
                  style={{ 
                    background: "rgba(255,255,255,0.15)",
                    boxShadow: "0 0 15px rgba(255,255,255,0.1)",
                  }}
                >
                  <Play className="w-5 h-5 ml-0.5" fill="white" />
                </div>
                <span>WATCH AD ({adsWatched + 1}/10)</span>
              </span>
            </Button>
          )}
          
          {/* Completion hint */}
          {adsWatched > 0 && adsWatched < 10 && !isWatchingAd && !isShowingAd && !cooldownUntil && !earlyReturnDetected && (
            <p className="text-center text-xs text-emerald-400/60 mt-3">
              {10 - adsWatched} more ads to earn ${(8 - adsWatched * 0.8).toFixed(2)}
            </p>
          )}
        </div>
        
        {/* Custom Animations */}
        <style>{`
          @keyframes wave-flow {
            0% { background-position-x: 0; }
            100% { background-position-x: 300px; }
          }
          
          @keyframes float-gentle {
            0%, 100% { 
              transform: translateY(0) rotate(0deg); 
            }
            50% { 
              transform: translateY(-8px) rotate(5deg); 
            }
          }
          
          @keyframes pulse-glow {
            0%, 100% { 
              opacity: 1; 
              transform: scale(1);
              box-shadow: 0 0 5px rgba(250,204,21,0.5);
            }
            50% { 
              opacity: 0.7; 
              transform: scale(1.2);
              box-shadow: 0 0 15px rgba(250,204,21,0.8);
            }
          }
          
          @keyframes shimmer-slide {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(100%); }
          }
          
          @keyframes button-shine {
            0%, 100% { transform: translateX(-100%); opacity: 0; }
            50% { transform: translateX(100%); opacity: 1; }
          }
        `}</style>
      </div>

      {/* ==================== CARD WAR SECTION ==================== */}
      <div id="cardwar-section" className="relative overflow-hidden rounded-2xl p-5 mb-4" style={{
        background: "linear-gradient(180deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%)",
        border: "1px solid rgba(129,140,248,0.4)",
        boxShadow: "0 10px 40px rgba(0,0,0,0.3), 0 0 60px rgba(129,140,248,0.15)",
      }}>
        {/* Decorative card icons */}
        <div className="absolute top-2 right-2 text-4xl opacity-20">🃏</div>
        <div className="absolute bottom-2 left-2 text-3xl opacity-15 rotate-12">♠️</div>
        <div className="absolute top-1/2 right-8 text-2xl opacity-10">♥️</div>
        
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
              style={{ 
                background: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)",
                boxShadow: "0 4px 15px rgba(99,102,241,0.4)"
              }}>
              🎴
            </div>
            <div>
              <h3 className="font-bold text-lg text-white">Card War</h3>
              <p className="text-xs text-indigo-300/80">Highest card wins the pot!</p>
            </div>
          </div>
          
          {/* Player count badge */}
          {cardWarGame?.status === 'waiting' && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full"
              style={{ background: "rgba(99,102,241,0.2)", border: "1px solid rgba(99,102,241,0.4)" }}>
              <Users className="w-4 h-4 text-indigo-400" />
              <span className="text-sm font-bold text-indigo-300">{cardWarPlayerCount}/4</span>
            </div>
          )}
        </div>
        
        {/* Game Info */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="bg-black/30 rounded-xl p-3 text-center border border-indigo-500/20">
            <div className="text-xs text-indigo-300/70 mb-1">Entry Fee</div>
            <div className="text-xl font-bold text-indigo-400">${CARD_WAR_ENTRY_FEE}</div>
          </div>
          <div className="bg-black/30 rounded-xl p-3 text-center border border-green-500/20">
            <div className="text-xs text-green-300/70 mb-1">Current Pot</div>
            <div className="text-xl font-bold text-green-400">${cardWarGame?.total_pot || 0}</div>
          </div>
        </div>
        
        {/* How it works */}
        <div className="bg-black/20 rounded-lg p-3 mb-4 border border-indigo-500/10">
          <div className="text-xs text-indigo-300/80 space-y-1">
            <p>🎴 2-4 players join the game</p>
            <p>🃏 Each player draws a random card</p>
            <p>👑 Highest card wins the pot (minus 5% fee)</p>
          </div>
        </div>
        
        {/* Timer when joined */}
        {cardWarJoined && cardWarGame?.status === 'waiting' && (
          <div className="flex items-center justify-center gap-2 mb-4 py-2 px-4 rounded-lg bg-indigo-500/20 border border-indigo-400/30">
            <Timer className="w-4 h-4 text-indigo-400" />
            <span className="text-sm text-indigo-300">Waiting for players...</span>
            <GamePhaseTimer
              deadline={cardWarGame?.game_deadline || null}
              isGamePhase={false}
              isJoined={cardWarJoined}
              joinedAt={cardWarJoinedAt}
              onExpire={handleCardWarTimerExpire}
            />
          </div>
        )}
        
        {/* Action Button */}
        {!cardWarJoined ? (
          <Button
            onClick={handleJoinCardWar}
            disabled={cardWarJoining || userBalance < CARD_WAR_ENTRY_FEE}
            className="w-full font-semibold h-12 text-base rounded-lg transition-all duration-200 hover:brightness-110"
            style={{
              background: userBalance >= CARD_WAR_ENTRY_FEE 
                ? "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)" 
                : "#71717a",
              color: "white",
              boxShadow: userBalance >= CARD_WAR_ENTRY_FEE 
                ? "0 0 20px rgba(99,102,241,0.4)" 
                : "none",
            }}
          >
            {cardWarJoining ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Joining...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                🎴
                <span>JOIN CARD WAR (${CARD_WAR_ENTRY_FEE})</span>
              </span>
            )}
          </Button>
        ) : (
          <Button
            onClick={handleLeaveCardWar}
            variant="outline"
            className="w-full font-semibold h-12 text-base rounded-lg border-red-500/50 text-red-400 hover:bg-red-500/10"
          >
            Leave & Refund ${CARD_WAR_ENTRY_FEE}
          </Button>
        )}
      </div>

      {/* Card War Result Dialog */}
      <Dialog open={showCardWarResult} onOpenChange={setShowCardWarResult}>
        <DialogContent className={`max-w-sm text-center ${cardWarWon ? 'border-green-500/50' : 'border-red-500/50'}`}>
          <DialogTitle className="sr-only">Card War Result</DialogTitle>
          <div className="py-6">
            <div className="flex justify-center mb-4">
              {cardWarWon ? (
                <div className="w-24 h-24 rounded-full bg-green-500/20 flex items-center justify-center">
                  <PartyPopper className="w-12 h-12 text-green-400" />
                </div>
              ) : (
                <div className="w-24 h-24 rounded-full bg-red-500/20 flex items-center justify-center">
                  <AlertCircle className="w-12 h-12 text-red-400" />
                </div>
              )}
            </div>
            <h2 className={`text-2xl font-bold mb-2 ${cardWarWon ? 'text-green-400' : 'text-red-400'}`}>
              {cardWarWon ? '🎉 You Won!' : '❌ You Lost'}
            </h2>
            
            {/* Cards Display */}
            <div className="flex justify-center gap-4 my-4">
              <div className="text-center">
                <div className="text-5xl mb-2">{cardWarResultCard || '🃏'}</div>
                <div className="text-xs text-muted-foreground">Your Card</div>
              </div>
              {!cardWarWon && (
                <div className="text-center">
                  <div className="text-5xl mb-2">{cardWarWinnerCard || '🃏'}</div>
                  <div className="text-xs text-muted-foreground">Winning Card</div>
                </div>
              )}
            </div>
            
            {cardWarWon ? (
              <div className="bg-green-500/20 rounded-xl p-4 mb-4">
                <div className="text-sm text-muted-foreground mb-1">Your Winnings</div>
                <div className="text-3xl font-bold text-green-400">
                  +${cardWarWinAmount.toFixed(2)}
                </div>
              </div>
            ) : (
              <div className="bg-red-500/20 rounded-xl p-4 mb-4">
                <div className="text-sm text-muted-foreground mb-1">You Lost</div>
                <div className="text-3xl font-bold text-red-400">
                  -${CARD_WAR_ENTRY_FEE}
                </div>
              </div>
            )}
            
            <Button onClick={() => {
              setShowCardWarResult(false);
              setCardWarJoined(false);
              setCardWarJoinedAt(null);
              setCardWarEntry(null);
              loadCardWarStatus();
            }} className="w-full bg-indigo-500 hover:bg-indigo-600">
              Play Again
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Card War Time's Up Dialog */}
      <Dialog open={showCardWarCancelled} onOpenChange={setShowCardWarCancelled}>
        <DialogContent className="max-w-sm text-center border-indigo-500/50">
          <DialogTitle className="sr-only">Game Timeout</DialogTitle>
          <div className="py-6">
            <div className="flex justify-center mb-4">
              <div className="w-20 h-20 rounded-full bg-indigo-500/20 flex items-center justify-center text-4xl">
                🎴
              </div>
            </div>
            <h2 className="text-2xl font-bold mb-2 text-indigo-400">
              Time's Up!
            </h2>
            <p className="text-muted-foreground mb-4">
              Not enough players. Keep searching or get a refund?
            </p>
            <div className="flex gap-3">
              <Button 
                onClick={async () => {
                  cardWarCancelledRef.current = false;
                  setShowCardWarCancelled(false);
                  setCardWarJoinedAt(Date.now());
                  await loadCardWarStatus();
                }} 
                className="flex-1 bg-gradient-to-r from-indigo-500 to-purple-500 text-white font-semibold hover:brightness-110"
              >
                Keep Searching
              </Button>
              <Button 
                onClick={async () => {
                  cardWarCancelledRef.current = false;
                  setShowCardWarCancelled(false);
                  await handleLeaveCardWar();
                }} 
                variant="outline"
                className="flex-1 border-muted-foreground/30"
              >
                Refund ${CARD_WAR_ENTRY_FEE}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>;
};
export const EarnPage = memo(EarnPageComponent) as React.FC<EarnPageProps>;