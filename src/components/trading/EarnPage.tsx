import { useState, useEffect, useCallback, memo } from "react";
import { Ticket, Gift, Clock, Play, DollarSign, Trophy, Timer, Minus, Plus, Award, Crown, PartyPopper, ShieldCheck, Dice1, Coins } from "lucide-react";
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
  const [currentCaptcha, setCurrentCaptcha] = useState({ question: "", answer: 0 });
  const [claimingRewardId, setClaimingRewardId] = useState<string | null>(null);
  // Mini-games state
  const [diceResult, setDiceResult] = useState<number | null>(null);
  const [diceGuess, setDiceGuess] = useState<"high" | "low" | null>(null);
  const [diceBet, setDiceBet] = useState("");
  const [playingDice, setPlayingDice] = useState(false);
  const [coinResult, setCoinResult] = useState<"heads" | "tails" | null>(null);
  const [coinGuess, setCoinGuess] = useState<"heads" | "tails" | null>(null);
  const [coinBet, setCoinBet] = useState("");
  const [flippingCoin, setFlippingCoin] = useState(false);

  // Load lottery data
  const loadLotteryData = useCallback(async () => {
    // Get active round
    const { data: round } = await supabase
      .from('lottery_rounds')
      .select('*')
      .eq('status', 'active')
      .order('round_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (round) {
      setCurrentRound(round as LotteryRound);

      // Get total tickets for this round
      const { count } = await supabase
        .from('lottery_tickets')
        .select('*', { count: 'exact', head: true })
        .eq('round_id', round.id);
      setTotalTickets(count || 0);

      // Get user's tickets
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { count: userCount } = await supabase
          .from('lottery_tickets')
          .select('*', { count: 'exact', head: true })
          .eq('round_id', round.id)
          .eq('user_id', session.user.id);
        setUserTickets(userCount || 0);
      }
    } else {
      // No active round - trigger creation
      await supabase.functions.invoke('lottery-draw');
      // Reload after triggering
      setTimeout(loadLotteryData, 1000);
    }

    // Get leaderboard
    const { data: winners } = await supabase
      .from('lottery_rounds')
      .select('round_number, pot_amount, winner_id, prize_amount, total_tickets')
      .eq('status', 'finished')
      .not('winner_id', 'is', null)
      .order('prize_amount', { ascending: false })
      .limit(20);

    if (winners) {
      setLeaderboard(winners as WinnerRecord[]);
    }
  }, []);

  useEffect(() => {
    loadLotteryData();

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUserId(session?.user?.id || null);
      if (session?.user?.id) {
        checkUnclaimedPrize(session.user.id);
        loadUnclaimedRewards(session.user.id);
      }
    });

    const roundsChannel = supabase.channel('lottery-rounds')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lottery_rounds' }, () => {
        loadLotteryData();
        if (userId) checkUnclaimedPrize(userId);
      })
      .subscribe();

    const ticketsChannel = supabase.channel('lottery-tickets')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lottery_tickets' }, loadLotteryData)
      .subscribe();

    const rewardsChannel = supabase.channel('user-rewards')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_rewards' }, () => {
        if (userId) loadUnclaimedRewards(userId);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(roundsChannel);
      supabase.removeChannel(ticketsChannel);
      supabase.removeChannel(rewardsChannel);
    };
  }, [userId, loadLotteryData]);

  // Load unclaimed rewards
  const loadUnclaimedRewards = async (uid: string) => {
    const { data } = await supabase
      .from('user_rewards')
      .select('*')
      .eq('user_id', uid)
      .eq('claimed', false)
      .order('created_at', { ascending: false });

    if (data) {
      setUnclaimedRewards(data as UserReward[]);
    }
  };

  // Generate CAPTCHA
  const generateCaptcha = () => {
    const a = Math.floor(Math.random() * 20) + 1;
    const b = Math.floor(Math.random() * 20) + 1;
    setCurrentCaptcha({ question: `${a} + ${b} = ?`, answer: a + b });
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
      const { data: profile } = await supabase
        .from('profiles')
        .select('balance')
        .eq('id', userId)
        .single();

      if (!profile) throw new Error("Profile not found");

      // Add reward to balance
      const newBalance = parseFloat(String(profile.balance || 0)) + reward.amount;
      await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);

      // Mark reward as claimed
      await supabase.from('user_rewards').update({ claimed: true }).eq('id', claimingRewardId);

      toast.success(`🎁 Claimed $${formatNumber(reward.amount, 2)}!`);
      setShowCaptcha(false);
      setClaimingRewardId(null);
      loadUnclaimedRewards(userId);
    } catch (error) {
      toast.error("Failed to claim reward");
    }
    setClaiming(false);
  };

  // Dice game
  const playDice = async () => {
    if (!userId) {
      toast.error("Please login to play");
      return;
    }
    const bet = parseFloat(diceBet);
    if (!bet || bet < 1) {
      toast.error("Minimum bet is $1");
      return;
    }

    // Get balance
    const { data: profile } = await supabase.from('profiles').select('balance').eq('id', userId).single();
    if (!profile || parseFloat(String(profile.balance)) < bet) {
      toast.error("Insufficient balance");
      return;
    }

    setPlayingDice(true);
    
    // Roll dice (1-6)
    const roll = Math.floor(Math.random() * 6) + 1;
    setDiceResult(roll);
    
    // High = 4,5,6 | Low = 1,2,3
    const isHigh = roll >= 4;
    const won = (diceGuess === "high" && isHigh) || (diceGuess === "low" && !isHigh);
    
    setTimeout(async () => {
      if (won) {
        const winnings = bet * 1.9; // 1.9x payout (5% house edge)
        const newBalance = parseFloat(String(profile.balance)) + winnings - bet;
        await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);
        toast.success(`🎲 You won $${formatNumber(winnings - bet, 2)}!`);
      } else {
        const newBalance = parseFloat(String(profile.balance)) - bet;
        await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);
        toast.error(`🎲 You lost $${formatNumber(bet, 2)}`);
      }
      setPlayingDice(false);
      setDiceResult(null);
      setDiceGuess(null);
      setDiceBet("");
    }, 1500);
  };

  // Coin flip game
  const playCoinFlip = async () => {
    if (!userId) {
      toast.error("Please login to play");
      return;
    }
    const bet = parseFloat(coinBet);
    if (!bet || bet < 1) {
      toast.error("Minimum bet is $1");
      return;
    }

    const { data: profile } = await supabase.from('profiles').select('balance').eq('id', userId).single();
    if (!profile || parseFloat(String(profile.balance)) < bet) {
      toast.error("Insufficient balance");
      return;
    }

    setFlippingCoin(true);
    
    const result = Math.random() < 0.5 ? "heads" : "tails";
    setCoinResult(result);
    
    setTimeout(async () => {
      const won = coinGuess === result;
      if (won) {
        const winnings = bet * 1.95; // 1.95x payout (2.5% house edge)
        const newBalance = parseFloat(String(profile.balance)) + winnings - bet;
        await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);
        toast.success(`🪙 ${result.toUpperCase()}! You won $${formatNumber(winnings - bet, 2)}!`);
      } else {
        const newBalance = parseFloat(String(profile.balance)) - bet;
        await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);
        toast.error(`🪙 ${result.toUpperCase()}! You lost $${formatNumber(bet, 2)}`);
      }
      setFlippingCoin(false);
      setCoinResult(null);
      setCoinGuess(null);
      setCoinBet("");
    }, 1500);
  };

  // Update countdown timer
  useEffect(() => {
    if (!currentRound?.end_time) return;

    const updateCountdown = async () => {
      const now = new Date().getTime();
      const end = new Date(currentRound.end_time).getTime();
      const diff = end - now;

      if (diff <= 0) {
        setCountdown("Drawing...");
        // Trigger lottery draw
        await supabase.functions.invoke('lottery-draw');
        // Reload data after a short delay
        setTimeout(loadLotteryData, 2000);
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setCountdown(`${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [currentRound?.end_time, loadLotteryData]);

  const checkUnclaimedPrize = async (uid: string) => {
    const { data: unclaimedRound } = await supabase
      .from('lottery_rounds')
      .select('*')
      .eq('winner_id', uid)
      .eq('prize_claimed', false)
      .eq('status', 'finished')
      .order('round_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (unclaimedRound) {
      setUnclaimedPrize(unclaimedRound as LotteryRound);
      setShowWinPopup(true);
    }
  };

  const handleClaimPrize = async () => {
    if (!unclaimedPrize || !userId) return;
    setClaiming(true);
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('balance')
        .eq('id', userId)
        .single();

      if (!profile) throw new Error('Profile not found');

      const prizeAmount = parseFloat(String(unclaimedPrize.prize_amount || 0));
      const newBalance = parseFloat(String(profile.balance || 0)) + prizeAmount;

      await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);
      await supabase.from('lottery_rounds').update({ prize_claimed: true }).eq('id', unclaimedPrize.id);

      toast.success(`🎉 $${formatNumber(prizeAmount, 4)} claimed to your balance!`);
      setShowWinPopup(false);
      setUnclaimedPrize(null);
    } catch (error) {
      toast.error('Failed to claim prize');
    }
    setClaiming(false);
  };

  const handleBuyTickets = async () => {
    const { data: { session } } = await supabase.auth.getSession();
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

      const { data: profile } = await supabase
        .from('profiles')
        .select('balance')
        .eq('id', session.user.id)
        .single();

      if (!profile || parseFloat(String(profile.balance)) < totalCost) {
        toast.error(`Insufficient balance. Need $${totalCost.toFixed(4)}`);
        setBuyingTicket(false);
        return;
      }

      // Deduct balance first
      const newBalance = parseFloat(String(profile.balance)) - totalCost;
      await supabase.from('profiles').update({ balance: newBalance }).eq('id', session.user.id);

      // Create tickets in bulk (batch insert)
      const ticketsToInsert = Array.from({ length: ticketAmount }, (_, i) => ({
        round_id: currentRound.id,
        user_id: session.user.id,
        ticket_number: totalTickets + i + 1,
      }));

      await supabase.from('lottery_tickets').insert(ticketsToInsert);

      // Update pot amount
      const newPot = parseFloat(String(currentRound.pot_amount)) + totalCost;
      await supabase.from('lottery_rounds').update({
        pot_amount: newPot,
        total_tickets: totalTickets + ticketAmount,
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
    const { data: { session } } = await supabase.auth.getSession();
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
        const { data: profile } = await supabase
          .from("profiles")
          .select("balance")
          .eq("id", session.user.id)
          .single();

        if (profile) {
          const newBalance = parseFloat(String(profile.balance || 0)) + 10;
          await supabase.from("profiles").update({ balance: newBalance }).eq("id", session.user.id);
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

  const winChance = totalTickets > 0 && userTickets > 0 ? ((userTickets / totalTickets) * 100).toFixed(1) : "0";
  const ticketPrice = currentRound?.ticket_price || 2;
  const totalCost = ticketPrice * ticketAmount;

  return (
    <div className="h-full flex flex-col bg-background p-4 pb-20 overflow-y-auto">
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
            <Button onClick={handleClaimPrize} disabled={claiming} className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold h-12 text-lg">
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
            <Input
              type="number"
              placeholder="Your answer"
              value={captchaAnswer}
              onChange={(e) => setCaptchaAnswer(e.target.value)}
              className="text-center text-lg mb-4"
            />
            <Button onClick={verifyCaptchaAndClaim} disabled={claiming} className="w-full">
              {claiming ? "Claiming..." : "Verify & Claim"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reward Hub Card */}
      {unclaimedRewards.length > 0 && (
        <div className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 rounded-xl p-4 border border-amber-500/30 mb-4">
          <div className="flex items-center gap-2 mb-4">
            <Gift className="w-6 h-6 text-amber-400" />
            <span className="font-semibold text-lg">Reward Hub</span>
            <span className="text-xs bg-amber-500/20 px-2 py-1 rounded text-amber-400 ml-auto">
              {unclaimedRewards.length} pending
            </span>
          </div>
          <div className="space-y-2">
            {unclaimedRewards.map(reward => (
              <div key={reward.id} className="flex justify-between items-center p-3 bg-black/20 rounded-lg">
                <div>
                  <div className="font-medium capitalize">{reward.reward_type.replace('_', ' ')}</div>
                  <div className="text-sm text-amber-400 font-semibold">+${formatNumber(reward.amount, 2)}</div>
                </div>
                <Button size="sm" onClick={() => initiateClaimReward(reward.id)} className="bg-amber-500 hover:bg-amber-600 text-black">
                  Claim
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lottery Card */}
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
              <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setTicketAmount(Math.max(1, ticketAmount - 1))} disabled={ticketAmount <= 1}>
                <Minus className="w-4 h-4" />
              </Button>
              <Input
                type="number"
                value={ticketAmount}
                onChange={(e) => setTicketAmount(Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))}
                className="text-center font-bold text-lg h-10"
                min={1}
                max={100}
              />
              <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setTicketAmount(Math.min(100, ticketAmount + 1))}>
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            <div className="text-right min-w-[100px]">
              <div className="text-xl font-bold text-white font-mono">{totalCost.toFixed(4)}</div>
            </div>
          </div>
        </div>

        {/* Buy Ticket Button */}
        <Button onClick={handleBuyTickets} disabled={buyingTicket} className="w-full bg-purple-500 hover:bg-purple-600 text-white font-semibold h-12">
          {buyingTicket ? "Buying..." : <><Ticket className="w-5 h-5 mr-2" />Buy {ticketAmount} Ticket{ticketAmount > 1 ? 's' : ''} - ${totalCost.toFixed(4)}</>}
        </Button>

        {/* Leaderboard Button */}
        <Button variant="outline" className="w-full mt-3" onClick={() => setShowLeaderboard(!showLeaderboard)}>
          <Award className="w-4 h-4 mr-2" />
          {showLeaderboard ? 'Hide' : 'View'} Winner Leaderboard
        </Button>
      </div>

      {/* Winner Leaderboard */}
      {showLeaderboard && leaderboard.length > 0 && (
        <div className="bg-card rounded-xl p-4 border border-border mb-4">
          <div className="flex items-center gap-2 mb-4">
            <Crown className="w-5 h-5 text-amber-500" />
            <span className="font-semibold">Winner Leaderboard</span>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {leaderboard.map((winner, index) => (
              <div key={winner.round_number} className={`flex items-center justify-between p-3 rounded-lg ${
                index === 0 ? 'bg-amber-500/20 border border-amber-500/30' :
                index === 1 ? 'bg-gray-400/20 border border-gray-400/30' :
                index === 2 ? 'bg-orange-700/20 border border-orange-700/30' : 'bg-black/20'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                    index === 0 ? 'bg-amber-500 text-black' :
                    index === 1 ? 'bg-gray-400 text-black' :
                    index === 2 ? 'bg-orange-700 text-white' : 'bg-muted text-muted-foreground'
                  }`}>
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
              </div>
            ))}
          </div>
        </div>
      )}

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
        <Button onClick={handleWatchAd} disabled={watchingAd || adCooldown} className="w-full bg-green-500 hover:bg-green-600 text-white font-semibold h-12">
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
                <DollarSign className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <div className="font-medium">Referral Bonus</div>
                <div className="text-xs text-muted-foreground">Invite friends</div>
              </div>
            </div>
            <span className="text-xs bg-blue-500/20 px-2 py-1 rounded text-blue-400">Coming Soon</span>
          </div>
          <div className="flex items-center justify-between p-3 bg-black/20 rounded-lg opacity-60">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-purple-500/20">
                <Clock className="w-5 h-5 text-purple-400" />
              </div>
              <div>
                <div className="font-medium">Staking Rewards</div>
                <div className="text-xs text-muted-foreground">Stake tokens</div>
              </div>
            </div>
            <span className="text-xs bg-purple-500/20 px-2 py-1 rounded text-purple-400">Coming Soon</span>
          </div>
        </div>
      </div>

      {/* Mini Games Section */}
      <div className="bg-card rounded-xl p-4 border border-border mb-4">
        <h3 className="font-semibold mb-4 flex items-center gap-2">
          <Dice1 className="w-5 h-5 text-primary" />
          Mini Games
        </h3>
        
        {/* Dice Game */}
        <div className="bg-secondary/30 rounded-lg p-3 mb-3">
          <div className="flex items-center justify-between mb-3">
            <span className="font-medium">🎲 Dice Roll</span>
            <span className="text-xs text-muted-foreground">1.9x payout</span>
          </div>
          <div className="flex gap-2 mb-3">
            <Button 
              variant={diceGuess === "low" ? "default" : "outline"} 
              size="sm" 
              onClick={() => setDiceGuess("low")}
              className="flex-1"
            >
              Low (1-3)
            </Button>
            <Button 
              variant={diceGuess === "high" ? "default" : "outline"} 
              size="sm" 
              onClick={() => setDiceGuess("high")}
              className="flex-1"
            >
              High (4-6)
            </Button>
          </div>
          <div className="flex gap-2">
            <Input
              type="number"
              placeholder="Bet amount"
              value={diceBet}
              onChange={(e) => setDiceBet(e.target.value)}
              className="flex-1"
            />
            <Button 
              onClick={playDice} 
              disabled={!diceGuess || playingDice}
              className="bg-primary"
            >
              {playingDice ? (
                <span className="text-2xl animate-spin">🎲</span>
              ) : diceResult ? (
                <span className="text-xl">{diceResult}</span>
              ) : (
                "Roll"
              )}
            </Button>
          </div>
        </div>

        {/* Coin Flip Game */}
        <div className="bg-secondary/30 rounded-lg p-3">
          <div className="flex items-center justify-between mb-3">
            <span className="font-medium">🪙 Coin Flip</span>
            <span className="text-xs text-muted-foreground">1.95x payout</span>
          </div>
          <div className="flex gap-2 mb-3">
            <Button 
              variant={coinGuess === "heads" ? "default" : "outline"} 
              size="sm" 
              onClick={() => setCoinGuess("heads")}
              className="flex-1"
            >
              Heads
            </Button>
            <Button 
              variant={coinGuess === "tails" ? "default" : "outline"} 
              size="sm" 
              onClick={() => setCoinGuess("tails")}
              className="flex-1"
            >
              Tails
            </Button>
          </div>
          <div className="flex gap-2">
            <Input
              type="number"
              placeholder="Bet amount"
              value={coinBet}
              onChange={(e) => setCoinBet(e.target.value)}
              className="flex-1"
            />
            <Button 
              onClick={playCoinFlip} 
              disabled={!coinGuess || flippingCoin}
              className="bg-primary"
            >
              {flippingCoin ? (
                <span className="text-xl animate-spin">🪙</span>
              ) : coinResult ? (
                <span className="capitalize">{coinResult}</span>
              ) : (
                "Flip"
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const EarnPage = memo(EarnPageComponent);
