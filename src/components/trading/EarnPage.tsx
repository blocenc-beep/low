import { useState, useEffect } from "react";
import { Ticket, Gift, Clock, Play, DollarSign, Trophy, Timer, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
}

interface RecentWinner {
  round_number: number;
  pot_amount: number;
  winner_id: string;
}

export const EarnPage = () => {
  const [watchingAd, setWatchingAd] = useState(false);
  const [adCooldown, setAdCooldown] = useState(false);
  const [currentRound, setCurrentRound] = useState<LotteryRound | null>(null);
  const [userTickets, setUserTickets] = useState(0);
  const [totalTickets, setTotalTickets] = useState(0);
  const [recentWinners, setRecentWinners] = useState<RecentWinner[]>([]);
  const [buyingTicket, setBuyingTicket] = useState(false);
  const [countdown, setCountdown] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [ticketAmount, setTicketAmount] = useState(1);

  // Load lottery data
  useEffect(() => {
    loadLotteryData();
    
    // Check session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUserId(session?.user?.id || null);
    });

    // Subscribe to realtime updates
    const roundsChannel = supabase
      .channel('lottery-rounds')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'lottery_rounds'
      }, loadLotteryData)
      .subscribe();

    const ticketsChannel = supabase
      .channel('lottery-tickets')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'lottery_tickets'
      }, loadLotteryData)
      .subscribe();

    return () => {
      supabase.removeChannel(roundsChannel);
      supabase.removeChannel(ticketsChannel);
    };
  }, []);

  // Update countdown timer
  useEffect(() => {
    if (!currentRound?.end_time) return;

    const updateCountdown = () => {
      const now = new Date().getTime();
      const end = new Date(currentRound.end_time).getTime();
      const diff = end - now;

      if (diff <= 0) {
        setCountdown("Drawing...");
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
  }, [currentRound?.end_time]);

  const loadLotteryData = async () => {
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
    }

    // Get recent winners
    const { data: winners } = await supabase
      .from('lottery_rounds')
      .select('round_number, pot_amount, winner_id')
      .eq('status', 'finished')
      .not('winner_id', 'is', null)
      .order('round_number', { ascending: false })
      .limit(5);

    if (winners) {
      setRecentWinners(winners as RecentWinner[]);
    }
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

    if (ticketAmount < 1) {
      toast.error("Minimum 1 ticket");
      return;
    }

    setBuyingTicket(true);

    try {
      const ticketPrice = currentRound.ticket_price;
      const totalCost = ticketPrice * ticketAmount;

      // Check balance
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

      // Deduct balance
      const newBalance = parseFloat(String(profile.balance)) - totalCost;
      await supabase
        .from('profiles')
        .update({ balance: newBalance })
        .eq('id', session.user.id);

      // Create tickets in bulk
      const ticketsToInsert = [];
      for (let i = 0; i < ticketAmount; i++) {
        ticketsToInsert.push({
          round_id: currentRound.id,
          user_id: session.user.id,
          ticket_number: totalTickets + i + 1
        });
      }

      await supabase
        .from('lottery_tickets')
        .insert(ticketsToInsert);

      // Update pot amount
      const newPot = parseFloat(String(currentRound.pot_amount)) + totalCost;
      await supabase
        .from('lottery_rounds')
        .update({ 
          pot_amount: newPot,
          total_tickets: totalTickets + ticketAmount
        })
        .eq('id', currentRound.id);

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
          
          const { error } = await supabase
            .from("profiles")
            .update({ balance: newBalance })
            .eq("id", session.user.id);
          
          if (error) throw error;
          
          toast.success("🎉 You earned $10!", {
            description: "Your balance has been updated"
          });
          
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

  const winChance = totalTickets > 0 && userTickets > 0 
    ? ((userTickets / totalTickets) * 100).toFixed(1) 
    : "0";

  const ticketPrice = currentRound?.ticket_price || 2;
  const totalCost = ticketPrice * ticketAmount;

  return (
    <div className="h-full flex flex-col bg-background p-4 pb-20">
      <h1 className="text-2xl font-bold mb-4">Earn</h1>
      
      {/* Lottery Card - Featured */}
      <div className="bg-gradient-to-r from-purple-500/20 to-pink-500/20 rounded-xl p-4 border border-purple-500/30 mb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-purple-500/20">
              <Ticket className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <h3 className="font-semibold text-lg">Hourly Lottery</h3>
              <p className="text-xs text-muted-foreground">
                Round #{currentRound?.round_number || 1}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Pot Amount</div>
            <div className="text-2xl font-bold text-purple-400">
              ${formatNumber(currentRound?.pot_amount || 0, 4)}
            </div>
          </div>
        </div>

        {/* Countdown Timer */}
        <div className="bg-black/30 rounded-lg p-3 mb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Next Draw</span>
            </div>
            <div className="text-xl font-mono font-bold text-white">
              {countdown || "--:--:--"}
            </div>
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
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10"
                onClick={() => setTicketAmount(Math.max(1, ticketAmount - 1))}
                disabled={ticketAmount <= 1}
              >
                <Minus className="w-4 h-4" />
              </Button>
              <Input
                type="number"
                value={ticketAmount}
                onChange={(e) => setTicketAmount(Math.max(1, parseInt(e.target.value) || 1))}
                className="text-center font-bold text-lg h-10"
                min={1}
              />
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10"
                onClick={() => setTicketAmount(ticketAmount + 1)}
              >
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            <div className="text-right min-w-[100px]">
              <div className="text-xl font-bold text-white font-mono">
                {totalCost.toFixed(4)}
              </div>
            </div>
          </div>
        </div>

        {/* Buy Ticket Button */}
        <Button 
          onClick={handleBuyTickets}
          disabled={buyingTicket}
          className="w-full bg-purple-500 hover:bg-purple-600 text-white font-semibold h-12"
        >
          {buyingTicket ? (
            <span className="flex items-center gap-2">
              <span className="animate-spin">⏳</span>
              Buying...
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <Ticket className="w-5 h-5" />
              Buy {ticketAmount} Ticket{ticketAmount > 1 ? 's' : ''} - ${totalCost.toFixed(4)}
            </span>
          )}
        </Button>

        <p className="text-xs text-center text-muted-foreground mt-2">
          Winner gets 90% of pot. More tickets = higher chance. No tickets = pot carries over.
        </p>
      </div>

      {/* Recent Winners */}
      {recentWinners.length > 0 && (
        <div className="bg-card rounded-xl p-4 border border-border mb-4">
          <div className="flex items-center gap-2 mb-3">
            <Trophy className="w-5 h-5 text-amber-500" />
            <span className="font-medium">Recent Winners</span>
          </div>
          <div className="space-y-2">
            {recentWinners.slice(0, 3).map((winner) => (
              <div key={winner.round_number} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Round #{winner.round_number}</span>
                <span className="font-semibold text-success">
                  ${formatNumber(parseFloat(String(winner.pot_amount)) * 0.9, 4)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      
      {/* Watch Ad to Earn Card */}
      <div className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 rounded-xl p-4 border border-amber-500/30 mb-4">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-lg bg-amber-500/20">
            <Play className="w-6 h-6 text-amber-500" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-semibold text-lg">Watch & Earn</h3>
              <div className="flex items-center gap-1 text-amber-500">
                <DollarSign className="w-4 h-4" />
                <span className="text-lg font-bold">+$10</span>
              </div>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              Watch a short ad and earn $10 instantly!
            </p>
            <Button 
              onClick={handleWatchAd}
              disabled={watchingAd || adCooldown}
              className="w-full bg-amber-500 hover:bg-amber-600 text-black font-semibold"
            >
              {watchingAd ? (
                <span className="flex items-center gap-2">
                  <span className="animate-spin">⏳</span>
                  Watching...
                </span>
              ) : adCooldown ? (
                "Wait 30s..."
              ) : (
                <span className="flex items-center gap-2">
                  <Play className="w-4 h-4" />
                  Watch Ad
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Referral Bonus */}
      <div className="bg-card rounded-xl p-4 border border-border">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-lg bg-amber-500/10">
            <Gift className="w-6 h-6 text-amber-500" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-semibold">Referral Bonus</h3>
              <span className="text-lg font-bold text-amber-500">5% APY</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Invite friends and earn commission
            </p>
          </div>
        </div>
        <Button className="w-full mt-4" variant="outline">
          Coming Soon
        </Button>
      </div>

      <div className="mt-6 bg-card rounded-xl p-4 border border-border">
        <div className="flex items-center gap-2 mb-3">
          <Clock className="w-5 h-5 text-muted-foreground" />
          <span className="font-medium">Coming Soon</span>
        </div>
        <p className="text-sm text-muted-foreground">
          More earning opportunities including yield farming, lending, and token launchpad rewards.
        </p>
      </div>
    </div>
  );
};
