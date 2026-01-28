import { useState, useEffect, useCallback, memo, useRef } from "react";
import { Ticket, Gift, Clock, Play, Trophy, Timer, Minus, Plus, Award, Crown, PartyPopper, ShieldCheck, TrendingUp, TrendingDown, Users, Check, Coins, Twitter, Send, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";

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

// Game Phase Timer Component
const GamePhaseTimer = memo(({ deadline, isGamePhase, onExpire }: { 
  deadline: string | null; 
  isGamePhase: boolean;
  onExpire?: () => void;
}) => {
  const [timeLeft, setTimeLeft] = useState(0);
  const expiredRef = useRef(false);
  
  useEffect(() => {
    if (!deadline) {
      setTimeLeft(isGamePhase ? 30 : 60);
      return;
    }

    expiredRef.current = false;

    const updateTimer = () => {
      const now = new Date().getTime();
      const end = new Date(deadline).getTime();
      const diff = Math.max(0, Math.floor((end - now) / 1000));
      setTimeLeft(diff);

      if (diff === 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpire?.();
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [deadline, isGamePhase, onExpire]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  return (
    <div className={`text-3xl font-bold font-mono ${isGamePhase ? 'text-red-500 animate-pulse' : 'text-amber-500'}`}>
      {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
    </div>
  );
});

GamePhaseTimer.displayName = 'GamePhaseTimer';

const EarnPageComponent = () => {
  const [watchingAd, setWatchingAd] = useState(false);
  const [adCooldown, setAdCooldown] = useState(false);
  const [currentRound, setCurrentRound] = useState<LotteryRound | null>(null);
  const [userTickets, setUserTickets] = useState(0);
  const [totalTickets, setTotalTickets] = useState(0);
  const [leaderboard, setLeaderboard] = useState<WinnerRecord[]>([]);
  const [buyingTicket, setBuyingTicket] = useState(false);
  const [countdown, setCountdown] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [ticketAmount, setTicketAmount] = useState(1);
  const [showWinPopup, setShowWinPopup] = useState(false);
  const [unclaimedPrize, setUnclaimedPrize] = useState<LotteryRound | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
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
  const [showCoinFlipCancelled, setShowCoinFlipCancelled] = useState(false);
  const [showCoinFlipResult, setShowCoinFlipResult] = useState(false);
  const [coinFlipWon, setCoinFlipWon] = useState(false);
  const [coinFlipWinAmount, setCoinFlipWinAmount] = useState(0);

  const ENTRY_FEE = 5;

  // Load lottery data
  const loadLotteryData = useCallback(async () => {
    // Get active round
    const {
      data: round
    } = await supabase.from('lottery_rounds').select('*').eq('status', 'active').order('round_number', {
      ascending: false
    }).limit(1).maybeSingle();
    if (round) {
      setCurrentRound(round as LotteryRound);

      // Get total tickets for this round
      const {
        count
      } = await supabase.from('lottery_tickets').select('*', {
        count: 'exact',
        head: true
      }).eq('round_id', round.id);
      setTotalTickets(count || 0);

      // Get user's tickets
      const {
        data: {
          session
        }
      } = await supabase.auth.getSession();
      if (session) {
        const {
          count: userCount
        } = await supabase.from('lottery_tickets').select('*', {
          count: 'exact',
          head: true
        }).eq('round_id', round.id).eq('user_id', session.user.id);
        setUserTickets(userCount || 0);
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
  useEffect(() => {
    loadLotteryData();
    loadPredictionData();
    supabase.auth.getSession().then(({
      data: {
        session
      }
    }) => {
      setUserId(session?.user?.id || null);
      if (session?.user?.id) {
        checkUnclaimedPrize(session.user.id);
        loadUnclaimedRewards(session.user.id);
      }
    });
    const roundsChannel = supabase.channel('lottery-rounds').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'lottery_rounds'
    }, () => {
      loadLotteryData();
      if (userId) checkUnclaimedPrize(userId);
    }).subscribe();
    const ticketsChannel = supabase.channel('lottery-tickets').on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'lottery_tickets'
    }, loadLotteryData).subscribe();
    const rewardsChannel = supabase.channel('user-rewards').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'user_rewards'
    }, () => {
      if (userId) loadUnclaimedRewards(userId);
    }).subscribe();
    const predictionChannel = supabase.channel('prediction-rounds').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'prediction_rounds'
    }, loadPredictionData).subscribe();
    return () => {
      supabase.removeChannel(roundsChannel);
      supabase.removeChannel(ticketsChannel);
      supabase.removeChannel(rewardsChannel);
      supabase.removeChannel(predictionChannel);
    };
  }, [userId, loadLotteryData, loadPredictionData]);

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
      const { data, error } = await supabase.functions.invoke('coin-flip-game', {
        body: { action: 'get_status' }
      });

      if (error) {
        console.error('Coin flip status error:', error);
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

    setCoinFlipJoining(true);

    try {
      const { data, error } = await supabase.functions.invoke('coin-flip-game', {
        body: { action: 'join', side: coinFlipSide }
      });

      if (error) {
        toast.error(error.message || 'Failed to join game');
        setCoinFlipJoining(false);
        return;
      }

      if (data?.error) {
        toast.error(data.error);
        setCoinFlipJoining(false);
        return;
      }

      toast.success(`Joined game! Waiting for ${3 - (data.playerCount || 1)} more player(s)...`);
      setCoinFlipJoined(true);
      setCoinFlipPlayerCount(data.playerCount || 1);
      loadCoinFlipStatus();
    } catch (err: any) {
      toast.error(err.message || 'Failed to join game');
    }

    setCoinFlipJoining(false);
  };

  // Leave Coin Flip Queue
  const handleLeaveCoinFlip = async () => {
    if (!userId) return;

    try {
      const { data, error } = await supabase.functions.invoke('coin-flip-game', {
        body: { action: 'leave' }
      });

      if (error) {
        toast.error(error.message || 'Failed to leave game');
        return;
      }

      toast.success('Left game, balance refunded!');
      setCoinFlipJoined(false);
      setCoinFlipSide(null);
      loadCoinFlipStatus();
    } catch (err: any) {
      toast.error(err.message || 'Failed to leave game');
    }
  };

  // Handle timer expire (for cancelled games)
  const handleTimerExpire = useCallback(() => {
    if (coinFlipGame?.status === 'waiting' && coinFlipJoined) {
      setShowCoinFlipCancelled(true);
      loadCoinFlipStatus();
    }
  }, [coinFlipGame, coinFlipJoined, loadCoinFlipStatus]);

  // Subscribe to coin flip realtime updates
  useEffect(() => {
    if (!userId) return;

    loadCoinFlipStatus();

    const gamesChannel = supabase
      .channel('coin-flip-games')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'coin_flip_games'
      }, () => {
        loadCoinFlipStatus();
      })
      .subscribe();

    const entriesChannel = supabase
      .channel('coin-flip-entries')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'coin_flip_entries'
      }, () => {
        loadCoinFlipStatus();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(gamesChannel);
      supabase.removeChannel(entriesChannel);
    };
  }, [userId, loadCoinFlipStatus]);

  // Update countdown timers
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
    if (ticketAmount < 1 || ticketAmount > 100) {
      toast.error("Buy 1-100 tickets at a time");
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

      // Create tickets in bulk (batch insert)
      const ticketsToInsert = Array.from({
        length: ticketAmount
      }, (_, i) => ({
        round_id: currentRound.id,
        user_id: session.user.id,
        ticket_number: totalTickets + i + 1
      }));
      await supabase.from('lottery_tickets').insert(ticketsToInsert);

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
    if (adCooldown) {
      toast.error("Please wait before watching another ad");
      return;
    }
    setWatchingAd(true);
    setTimeout(async () => {
      try {
        const {
          data: profile
        } = await supabase.from("profiles").select("balance").eq("id", session.user.id).single();
        if (profile) {
          const newBalance = parseFloat(String(profile.balance || 0)) + 10;
          await supabase.from("profiles").update({
            balance: newBalance
          }).eq("id", session.user.id);
          toast.success("🎉 You earned $10!");
          setAdCooldown(true);
          setTimeout(() => setAdCooldown(false), 30000);
        }
      } catch (error) {
        toast.error("Failed to add reward");
      } finally {
        setWatchingAd(false);
      }
    }, 3000);
  };
  const winChance = totalTickets > 0 && userTickets > 0 ? (userTickets / totalTickets * 100).toFixed(1) : "0";
  const ticketPrice = currentRound?.ticket_price || 2;
  const totalCost = ticketPrice * ticketAmount;

  // Calculate prediction odds
  const upOdds = predictionRound && predictionRound.up_pot > 0 ? (predictionRound.total_pot / predictionRound.up_pot * 0.95).toFixed(2) : "1.90";
  const downOdds = predictionRound && predictionRound.down_pot > 0 ? (predictionRound.total_pot / predictionRound.down_pot * 0.95).toFixed(2) : "1.90";
  return <div className="h-full flex flex-col bg-background p-4 pb-20 overflow-y-auto">
      {/* Winner Congratulations Popup */}
      <Dialog open={showWinPopup} onOpenChange={setShowWinPopup}>
        <DialogContent className="bg-gradient-to-b from-amber-900/90 to-background border-amber-500/50 max-w-sm text-center">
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

      {/* Reward Hub Card */}
      {unclaimedRewards.length > 0 && <div className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 rounded-xl p-4 border border-amber-500/30 mb-4">
          <div className="flex items-center gap-2 mb-4">
            <Gift className="w-6 h-6 text-amber-400" />
            <span className="font-semibold text-lg">Reward Hub</span>
            <span className="text-xs bg-amber-500/20 px-2 py-1 rounded text-amber-400 ml-auto">
              {unclaimedRewards.length} pending
            </span>
          </div>
          <div className="space-y-2">
            {unclaimedRewards.map(reward => <div key={reward.id} className="flex justify-between items-center p-3 bg-black/20 rounded-lg">
                <div>
                  <div className="font-medium capitalize">{reward.reward_type.replace('_', ' ')}</div>
                  <div className="text-sm text-amber-400 font-semibold">+${formatNumber(reward.amount, 2)}</div>
                </div>
                <Button size="sm" onClick={() => initiateClaimReward(reward.id)} className="bg-amber-500 hover:bg-amber-600 text-black" aria-label={`Claim ${reward.reward_type} reward`}>
                  Claim
                </Button>
              </div>)}
          </div>
        </div>}

      {/* Price Prediction Arena - NEW UNIQUE GAME */}
      

      {/* Lottery Card - FIRST */}
      <div className="bg-gradient-to-r from-purple-500/20 to-pink-500/20 rounded-xl p-4 border border-purple-500/30 mb-4">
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

        {/* Countdown Timer */}
        <div className="bg-black/30 rounded-lg p-3 mb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Next Draw</span>
            </div>
            <div className="text-xl font-mono font-bold text-white">{countdown || "--:--:--"}</div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2 mb-4 text-center">
          <div className="bg-black/20 rounded-lg p-2">
            <div className="text-lg font-bold">{totalTickets}</div>
            <div className="text-xs text-muted-foreground">Total Tickets</div>
          </div>
          <div className="bg-black/20 rounded-lg p-2">
            <div className="text-lg font-bold text-primary">{userTickets}</div>
            <div className="text-xs text-muted-foreground">Your Tickets</div>
          </div>
          <div className="bg-black/20 rounded-lg p-2">
            <div className="text-lg font-bold text-success">{winChance}%</div>
            <div className="text-xs text-muted-foreground">Win Chance</div>
          </div>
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
              <Input type="number" value={ticketAmount} onChange={e => setTicketAmount(Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))} className="text-center font-bold text-lg h-10" min={1} max={100} />
              <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setTicketAmount(Math.min(100, ticketAmount + 1))} aria-label="Increase ticket amount">
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            <div className="text-right min-w-[100px]">
              <div className="text-xl font-bold text-white font-mono">{totalCost.toFixed(4)}</div>
            </div>
          </div>
        </div>

        {/* Buy Ticket Button */}
        <Button onClick={handleBuyTickets} disabled={buyingTicket} className="w-full bg-purple-500 hover:bg-purple-600 text-white font-semibold h-12" aria-label="Buy lottery tickets">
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
      <div className="bg-card rounded-xl p-4 border border-border mb-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="text-sm text-muted-foreground uppercase tracking-widest font-semibold">
            {coinFlipGame?.status === 'playing' ? '🎮 GAME IN PROGRESS' : 'Coin Flip Battle'}
          </div>
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold">
            <Coins className="w-3 h-3" />
            ${ENTRY_FEE} Entry
          </div>
        </div>

        {/* Side Selection - Disabled if already joined */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <button
            onClick={() => !coinFlipJoined && setCoinFlipSide("heads")}
            disabled={coinFlipJoined}
            className={`p-5 rounded-xl border-2 transition-all flex flex-col items-center gap-3 ${
              coinFlipSide === "heads" 
                ? "border-foreground bg-foreground/10" 
                : "border-border bg-card hover:border-foreground/50"
            } ${coinFlipJoined ? 'opacity-60 cursor-not-allowed' : ''}`}
          >
            <Twitter className="w-10 h-10 text-foreground" />
            <div className="text-center">
              <div className="font-bold text-base">HEADS</div>
              <div className="text-xs text-muted-foreground">
                {coinFlipGame ? `${coinFlipGame.heads_players?.length || 0} player(s)` : 'X (Twitter)'}
              </div>
            </div>
          </button>
          <button
            onClick={() => !coinFlipJoined && setCoinFlipSide("tails")}
            disabled={coinFlipJoined}
            className={`p-5 rounded-xl border-2 transition-all flex flex-col items-center gap-3 ${
              coinFlipSide === "tails" 
                ? "border-cyan-500 bg-cyan-500/20" 
                : "border-border bg-card hover:border-cyan-500/50"
            } ${coinFlipJoined ? 'opacity-60 cursor-not-allowed' : ''}`}
          >
            <div className="w-10 h-10 rounded-full bg-cyan-500 flex items-center justify-center">
              <Send className="w-6 h-6 text-white" />
            </div>
            <div className="text-center">
              <div className="font-bold text-base">TAILS</div>
              <div className="text-xs text-muted-foreground">
                {coinFlipGame ? `${coinFlipGame.tails_players?.length || 0} player(s)` : 'Telegram'}
              </div>
            </div>
          </button>
        </div>

        {/* Game Stats */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {/* Players in Queue */}
          <div className={`border rounded-xl p-4 ${coinFlipGame?.status === 'playing' ? 'bg-red-500/10 border-red-500/30' : 'bg-card border-border'}`}>
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-4 h-4 text-primary" />
              <span className="text-xs text-muted-foreground">Players</span>
            </div>
            <div className="text-3xl font-bold text-foreground">
              {coinFlipPlayerCount}/3
            </div>
            <div className="flex items-center gap-1 mt-1">
              <div className={`w-2 h-2 rounded-full ${coinFlipPlayerCount > 0 ? 'bg-green-500' : 'bg-muted'} animate-pulse`} />
              <span className="text-xs text-muted-foreground">
                {coinFlipPlayerCount === 3 ? 'Game Starting!' : coinFlipPlayerCount > 0 ? 'Waiting...' : 'Queue Empty'}
              </span>
            </div>
          </div>

          {/* Timer */}
          <div className={`border rounded-xl p-4 ${coinFlipGame?.status === 'playing' ? 'bg-red-500/10 border-red-500/30' : 'bg-card border-border'}`}>
            <div className="flex items-center gap-2 mb-2">
              <Timer className={`w-4 h-4 ${coinFlipGame?.status === 'playing' ? 'text-red-500' : 'text-amber-500'}`} />
              <span className="text-xs text-muted-foreground">
                {coinFlipGame?.status === 'playing' ? 'FLIP IN' : 'Time Left'}
              </span>
            </div>
            <GamePhaseTimer 
              deadline={coinFlipGame?.status === 'playing' 
                ? coinFlipGame.game_deadline 
                : coinFlipGame?.matching_deadline || null}
              isGamePhase={coinFlipGame?.status === 'playing'}
              onExpire={handleTimerExpire}
            />
            <div className="text-xs text-muted-foreground mt-1">
              {coinFlipGame?.status === 'playing' ? 'Result soon!' : 'Finding players'}
            </div>
          </div>
        </div>

        {/* Pay / Win / Profit - Real-time Calculation */}
        <div className="border border-border rounded-xl p-3 mb-4 bg-secondary/20">
          <div className="grid grid-cols-3 gap-2 text-center">
            {/* PAY */}
            <div className="bg-background/50 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Pay</div>
              <div className="text-xl font-bold text-foreground">${ENTRY_FEE}</div>
            </div>
            
            {/* WIN - Dynamic based on player distribution */}
            <div className="bg-background/50 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Win</div>
              <div className="text-xl font-bold text-green-400">
                ${(() => {
                  const pot = coinFlipGame?.total_pot || 0;
                  const platformFee = 1;
                  const remaining = Math.max(0, pot - platformFee);
                  
                  // Calculate based on current side distribution
                  const headsCount = coinFlipGame?.heads_players?.length || 0;
                  const tailsCount = coinFlipGame?.tails_players?.length || 0;
                  
                  if (coinFlipPlayerCount < 3) {
                    // Default: assume 2 winners (most common)
                    return remaining > 0 ? (remaining / 2).toFixed(0) : '7';
                  }
                  
                  // Calculate potential win based on user's side
                  const userSideCount = coinFlipSide === 'heads' ? headsCount : tailsCount;
                  if (userSideCount > 0) {
                    return (remaining / userSideCount).toFixed(0);
                  }
                  return (remaining / 2).toFixed(0);
                })()}
              </div>
            </div>
            
            {/* PROFIT - Win minus Pay */}
            <div className="bg-background/50 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Profit</div>
              <div className="text-xl font-bold text-amber-400">
                +${(() => {
                  const pot = coinFlipGame?.total_pot || 0;
                  const platformFee = 1;
                  const remaining = Math.max(0, pot - platformFee);
                  
                  const headsCount = coinFlipGame?.heads_players?.length || 0;
                  const tailsCount = coinFlipGame?.tails_players?.length || 0;
                  
                  if (coinFlipPlayerCount < 3) {
                    return remaining > 0 ? ((remaining / 2) - ENTRY_FEE).toFixed(0) : '2';
                  }
                  
                  const userSideCount = coinFlipSide === 'heads' ? headsCount : tailsCount;
                  if (userSideCount > 0) {
                    const win = remaining / userSideCount;
                    return (win - ENTRY_FEE).toFixed(0);
                  }
                  return ((remaining / 2) - ENTRY_FEE).toFixed(0);
                })()}
              </div>
            </div>
          </div>
          
          {/* Pot Info - Smaller */}
          <div className="flex justify-between items-center mt-2 pt-2 border-t border-border/50 text-xs text-muted-foreground">
            <span>Total Pot: <span className="text-amber-400 font-medium">${coinFlipGame?.total_pot || 0}</span></span>
            <span>Fee: <span className="text-muted-foreground">$1</span></span>
          </div>
        </div>

        {/* Action Button */}
        {coinFlipJoined ? (
          <div className="space-y-3">
            {coinFlipGame?.status !== 'playing' && (
              <Button 
                onClick={handleLeaveCoinFlip}
                variant="outline"
                className="w-full h-12 border-red-500/50 text-red-400 hover:bg-red-500/10"
              >
                <AlertCircle className="w-4 h-4 mr-2" />
                Leave Queue (Refund ${ENTRY_FEE})
              </Button>
            )}
            <div className="text-center text-sm text-muted-foreground">
              {coinFlipGame?.status === 'playing' 
                ? '🎲 Flipping coin...' 
                : `✅ You're in! Waiting for ${3 - coinFlipPlayerCount} more player(s)...`}
            </div>
          </div>
        ) : (
          <Button 
            onClick={handleJoinCoinFlip} 
            disabled={coinFlipJoining || !coinFlipSide}
            className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black font-bold h-14 text-base"
          >
            {coinFlipJoining ? (
              <div className="flex items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                Joining...
              </div>
            ) : (
              <>
                <Coins className="w-5 h-5 mr-2" />
                JOIN GAME (${ENTRY_FEE})
              </>
            )}
          </Button>
        )}
      </div>

      {/* Coin Flip Result Dialog */}
      <Dialog open={showCoinFlipResult} onOpenChange={setShowCoinFlipResult}>
        <DialogContent className={`max-w-sm text-center ${coinFlipWon ? 'border-green-500/50' : 'border-red-500/50'}`}>
          <div className="py-6">
            <div className="flex justify-center mb-4">
              {coinFlipWon ? (
                <div className="w-24 h-24 rounded-full bg-green-500/20 flex items-center justify-center">
                  <PartyPopper className="w-12 h-12 text-green-400" />
                </div>
              ) : (
                <div className="w-24 h-24 rounded-full bg-red-500/20 flex items-center justify-center">
                  <AlertCircle className="w-12 h-12 text-red-400" />
                </div>
              )}
            </div>
            <h2 className={`text-2xl font-bold mb-2 ${coinFlipWon ? 'text-green-400' : 'text-red-400'}`}>
              {coinFlipWon ? '🎉 You Won!' : '❌ You Lost'}
            </h2>
            <p className="text-muted-foreground mb-4">
              The winning side was <span className="font-bold text-foreground uppercase">{coinFlipGame?.winner_side}</span>
            </p>
            {coinFlipWon && (
              <div className="bg-green-500/20 rounded-xl p-4 mb-4">
                <div className="text-sm text-muted-foreground mb-1">Your Winnings</div>
                <div className="text-3xl font-bold text-green-400">
                  +${coinFlipWinAmount.toFixed(2)}
                </div>
              </div>
            )}
            {!coinFlipWon && (
              <div className="bg-red-500/20 rounded-xl p-4 mb-4">
                <div className="text-sm text-muted-foreground mb-1">You Lost</div>
                <div className="text-3xl font-bold text-red-400">
                  -${ENTRY_FEE}
                </div>
              </div>
            )}
            <Button 
              onClick={() => {
                setShowCoinFlipResult(false);
                setCoinFlipSide(null);
                setCoinFlipJoined(false);
                loadCoinFlipStatus();
              }} 
              className="w-full"
            >
              Play Again
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Game Cancelled Dialog */}
      <Dialog open={showCoinFlipCancelled} onOpenChange={setShowCoinFlipCancelled}>
        <DialogContent className="max-w-sm text-center border-amber-500/50">
          <div className="py-6">
            <div className="flex justify-center mb-4">
              <div className="w-20 h-20 rounded-full bg-amber-500/20 flex items-center justify-center">
                <Clock className="w-10 h-10 text-amber-400" />
              </div>
            </div>
            <h2 className="text-2xl font-bold mb-2 text-amber-400">
              Game Cancelled
            </h2>
            <p className="text-muted-foreground mb-4">
              Not enough players joined in time. Your ${ENTRY_FEE} will be refunded shortly.
            </p>
            <Button 
              onClick={() => {
                setShowCoinFlipCancelled(false);
                setCoinFlipSide(null);
                setCoinFlipJoined(false);
              }} 
              className="w-full"
            >
              OK
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Watch & Earn Card */}
      <div className="bg-card rounded-xl p-4 border border-border mb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-green-500/20">
              <Play className="w-6 h-6 text-green-400" />
            </div>
            <div>
              <h3 className="font-semibold text-lg">Watch & Earn</h3>
              <p className="text-xs text-muted-foreground">Watch ads to earn USDT</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Reward</div>
            <div className="text-2xl font-bold text-green-400">$10</div>
          </div>
        </div>
        <Button onClick={handleWatchAd} disabled={watchingAd || adCooldown} className="w-full bg-green-500 hover:bg-green-600 text-white font-semibold h-12" aria-label="Watch ad to earn">
          {watchingAd ? "Watching..." : adCooldown ? "Please Wait (30s)" : <><Play className="w-5 h-5 mr-2" />Watch Ad</>}
        </Button>
      </div>

      {/* Coming Soon Section */}
      <div className="bg-secondary/30 rounded-xl p-4 border border-border">
        <h3 className="font-semibold mb-3 flex items-center gap-2">
          <Gift className="w-5 h-5 text-primary" />
          More Ways to Earn
        </h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 bg-black/20 rounded-lg opacity-60">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-500/20">
                <Check className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <div className="font-medium">Referral Bonus</div>
                <div className="text-xs text-muted-foreground">Invite friends</div>
              </div>
            </div>
            <span className="text-xs px-2 py-1 rounded text-blue-400 bg-secondary">Coming Soon</span>
          </div>
          <div className="flex items-center justify-between p-3 bg-black/20 rounded-lg opacity-60">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-background text-primary">
                <Clock className="w-5 h-5 text-purple-400" />
              </div>
              <div>
                <div className="font-medium">Staking Rewards</div>
                <div className="text-xs text-muted-foreground">Stake tokens</div>
              </div>
            </div>
            <span className="text-xs px-2 py-1 rounded text-primary bg-slate-900">Coming Soon</span>
          </div>
        </div>
      </div>
    </div>;
};
export const EarnPage = memo(EarnPageComponent);