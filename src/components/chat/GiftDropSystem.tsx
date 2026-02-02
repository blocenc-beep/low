import { useState, useEffect, useCallback } from "react";
import { Gift, Users, Clock, Sparkles, X, Plus, Minus, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";

interface GiftDrop {
  id: string;
  sender_id: string;
  total_amount: number;
  amount_per_person: number;
  max_claimers: number;
  claimed_count: number;
  expires_at: string;
  status: string;
  message: string | null;
  created_at: string;
}

interface GiftDropSystemProps {
  userId: string | null;
  userBalance: number;
  onBalanceUpdate: (newBalance: number) => void;
}

// Timer component for countdown
const CountdownTimer = ({ expiresAt }: { expiresAt: string }) => {
  const [timeLeft, setTimeLeft] = useState("");
  
  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date().getTime();
      const expiry = new Date(expiresAt).getTime();
      const diff = expiry - now;
      
      if (diff <= 0) {
        setTimeLeft("Expired");
        return;
      }
      
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      
      if (hours > 0) {
        setTimeLeft(`${hours}h ${minutes}m`);
      } else if (minutes > 0) {
        setTimeLeft(`${minutes}m ${seconds}s`);
      } else {
        setTimeLeft(`${seconds}s`);
      }
    };
    
    calculateTimeLeft();
    const interval = setInterval(calculateTimeLeft, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);
  
  return <span className="tabular-nums">{timeLeft}</span>;
};

export const GiftDropSystem = ({ userId, userBalance, onBalanceUpdate }: GiftDropSystemProps) => {
  const [activeDrops, setActiveDrops] = useState<GiftDrop[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);
  const [claiming, setClaiming] = useState<string | null>(null);
  const [claimedDrops, setClaimedDrops] = useState<Set<string>>(new Set());
  
  // Form state
  const [dropAmount, setDropAmount] = useState("5");
  const [maxClaimers, setMaxClaimers] = useState(5);
  const [durationMinutes, setDurationMinutes] = useState(5);
  const [dropMessage, setDropMessage] = useState("");
  const [creating, setCreating] = useState(false);
  
  // Load active drops
  const loadActiveDrops = useCallback(async () => {
    const { data } = await supabase
      .from('gift_drops')
      .select('*')
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    
    if (data) {
      setActiveDrops(data as GiftDrop[]);
    }
  }, []);
  
  // Check which drops user already claimed
  const loadClaimedDrops = useCallback(async () => {
    if (!userId) return;
    
    const { data } = await supabase
      .from('gift_claims')
      .select('gift_drop_id')
      .eq('claimer_id', userId);
    
    if (data) {
      setClaimedDrops(new Set(data.map(c => c.gift_drop_id)));
    }
  }, [userId]);
  
  useEffect(() => {
    loadActiveDrops();
    loadClaimedDrops();
    
    // Subscribe to realtime updates
    const channel = supabase
      .channel('gift-drops-realtime')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'gift_drops'
      }, () => {
        loadActiveDrops();
      })
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'gift_claims'
      }, (payload) => {
        // Update claimed count locally for faster UI
        const claim = payload.new as { gift_drop_id: string; claimer_id: string };
        if (claim.claimer_id === userId) {
          setClaimedDrops(prev => new Set([...prev, claim.gift_drop_id]));
        }
        loadActiveDrops();
      })
      .subscribe();
    
    // Auto-refresh every 10 seconds to check expiry
    const interval = setInterval(loadActiveDrops, 10000);
    
    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [loadActiveDrops, loadClaimedDrops, userId]);
  
  // Create gift drop
  const handleCreateDrop = async () => {
    if (!userId) {
      toast.error("Please login to create gift drop");
      return;
    }
    
    const amount = parseFloat(dropAmount);
    if (!amount || amount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    
    if (maxClaimers < 1 || maxClaimers > 100) {
      toast.error("Max claimers must be between 1-100");
      return;
    }
    
    const totalNeeded = amount;
    if (userBalance < totalNeeded) {
      toast.error(`Insufficient balance. Need $${formatNumber(totalNeeded, 2)}`);
      return;
    }
    
    setCreating(true);
    try {
      const amountPerPerson = amount / maxClaimers;
      const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString();
      
      // Deduct from sender
      const newBalance = userBalance - amount;
      await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);
      onBalanceUpdate(newBalance);
      
      // Create gift drop
      const { error } = await supabase.from('gift_drops').insert({
        sender_id: userId,
        total_amount: amount,
        amount_per_person: amountPerPerson,
        max_claimers: maxClaimers,
        expires_at: expiresAt,
        message: dropMessage.trim() || null
      });
      
      if (error) throw error;
      
      setShowCreateForm(false);
      setDropAmount("5");
      setMaxClaimers(5);
      setDurationMinutes(5);
      setDropMessage("");
      toast.success(`🎁 Gift drop created! $${formatNumber(amountPerPerson, 2)} x ${maxClaimers} people`);
    } catch (error) {
      toast.error("Failed to create gift drop");
    }
    setCreating(false);
  };
  
  // Claim gift drop
  const handleClaim = async (drop: GiftDrop) => {
    if (!userId) {
      toast.error("Please login to claim");
      return;
    }
    
    if (drop.sender_id === userId) {
      toast.error("Cannot claim your own gift drop");
      return;
    }
    
    if (claimedDrops.has(drop.id)) {
      toast.error("You already claimed this gift");
      return;
    }
    
    if (drop.claimed_count >= drop.max_claimers) {
      toast.error("Gift drop is full");
      return;
    }
    
    setClaiming(drop.id);
    try {
      // Insert claim first
      const { error: claimError } = await supabase.from('gift_claims').insert({
        gift_drop_id: drop.id,
        claimer_id: userId,
        amount_received: drop.amount_per_person
      });
      
      if (claimError) {
        if (claimError.code === '23505') { // Unique violation
          toast.error("You already claimed this gift");
        } else {
          throw claimError;
        }
        setClaiming(null);
        return;
      }
      
      // Update claimed count
      const newClaimedCount = drop.claimed_count + 1;
      const newStatus = newClaimedCount >= drop.max_claimers ? 'completed' : 'active';
      
      await supabase.from('gift_drops')
        .update({ claimed_count: newClaimedCount, status: newStatus })
        .eq('id', drop.id);
      
      // Get current balance from database (not from prop - it may be stale)
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('balance')
        .eq('id', userId)
        .single();
      
      if (profileError) {
        console.error("Failed to fetch current balance:", profileError);
        throw profileError;
      }
      
      const currentBalance = parseFloat(String(profileData?.balance || 0));
      const newBalance = currentBalance + drop.amount_per_person;
      
      // Update balance in database
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ balance: newBalance })
        .eq('id', userId);
      
      if (updateError) {
        console.error("Failed to update balance:", updateError);
        throw updateError;
      }
      
      // Update local state
      onBalanceUpdate(newBalance);
      
      setClaimedDrops(prev => new Set([...prev, drop.id]));
      toast.success(`🎁 Claimed $${formatNumber(drop.amount_per_person, 2)}!`);
      console.log(`[GiftDrop] Claimed ${drop.amount_per_person}, old balance: ${currentBalance}, new balance: ${newBalance}`);
    } catch (error) {
      console.error("Failed to claim gift:", error);
      toast.error("Failed to claim gift");
    }
    setClaiming(null);
  };
  
  if (activeDrops.length === 0 && !showCreateForm) {
    return (
      <div className="px-2 py-1.5 border-b border-amber-500/20 bg-gradient-to-r from-amber-500/5 to-orange-500/5">
        <button
          onClick={() => {
            if (!userId) {
              toast.error("Please login to create gift drop");
              return;
            }
            setShowCreateForm(true);
          }}
          className="w-full flex items-center justify-center gap-2 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span className="text-[11px] font-medium text-amber-500">Create Gift Drop</span>
        </button>
      </div>
    );
  }
  
  return (
    <div className="border-b border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-amber-500/10">
      {/* Header */}
      <div 
        className="flex items-center justify-between px-3 py-1.5 cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span className="text-[11px] font-semibold text-amber-500">
            Gift Drops ({activeDrops.length})
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (!userId) {
                toast.error("Please login to create gift drop");
                return;
              }
              setShowCreateForm(!showCreateForm);
            }}
            className="w-5 h-5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 flex items-center justify-center"
          >
            {showCreateForm ? <X className="w-3 h-3 text-amber-500" /> : <Plus className="w-3 h-3 text-amber-500" />}
          </button>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-amber-500/60" />
          ) : (
            <ChevronDown className="w-4 h-4 text-amber-500/60" />
          )}
        </div>
      </div>
      
      {isExpanded && (
        <div className="px-2 pb-2 space-y-2">
          {/* Create Form */}
          {showCreateForm && (
            <div className="p-2 rounded-lg bg-card/50 border border-amber-500/20 space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <label className="text-[9px] text-muted-foreground mb-0.5 block">Total Amount</label>
                  <Input
                    type="number"
                    value={dropAmount}
                    onChange={(e) => setDropAmount(e.target.value)}
                    placeholder="$5"
                    className="h-7 text-[11px] bg-muted/30"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-[9px] text-muted-foreground mb-0.5 block">Max Claimers</label>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setMaxClaimers(Math.max(1, maxClaimers - 1))}
                      className="w-6 h-7 rounded bg-muted/50 hover:bg-muted flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-8 text-center text-[11px] font-medium">{maxClaimers}</span>
                    <button
                      onClick={() => setMaxClaimers(Math.min(100, maxClaimers + 1))}
                      className="w-6 h-7 rounded bg-muted/50 hover:bg-muted flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
              
              <div>
                <label className="text-[9px] text-muted-foreground mb-0.5 block">Duration: {durationMinutes} min</label>
                <Slider
                  value={[durationMinutes]}
                  onValueChange={(v) => setDurationMinutes(v[0])}
                  min={1}
                  max={60}
                  step={1}
                  className="w-full"
                />
              </div>
              
              <Input
                value={dropMessage}
                onChange={(e) => setDropMessage(e.target.value)}
                placeholder="Optional message..."
                className="h-7 text-[11px] bg-muted/30"
              />
              
              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-muted-foreground">
                  ${formatNumber(parseFloat(dropAmount) / maxClaimers || 0, 2)} each
                </span>
                <Button
                  onClick={handleCreateDrop}
                  disabled={creating}
                  size="sm"
                  className="h-6 px-3 text-[10px] bg-amber-500 hover:bg-amber-600 text-white"
                >
                  {creating ? "Creating..." : "Drop Gift 🎁"}
                </Button>
              </div>
            </div>
          )}
          
          {/* Active Drops */}
          {activeDrops.map((drop) => {
            const alreadyClaimed = claimedDrops.has(drop.id);
            const isMine = drop.sender_id === userId;
            const isFull = drop.claimed_count >= drop.max_claimers;
            const isExpired = new Date(drop.expires_at) <= new Date();
            const canClaim = userId && !alreadyClaimed && !isMine && !isFull && !isExpired;
            
            return (
              <div 
                key={drop.id}
                className={`p-2 rounded-lg border transition-all ${
                  canClaim 
                    ? 'bg-gradient-to-r from-amber-500/15 to-orange-500/10 border-amber-500/40 hover:border-amber-500/60' 
                    : 'bg-card/30 border-border/30 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-1">
                      <Gift className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                      <span className="text-[12px] font-bold text-amber-500">
                        ${formatNumber(drop.amount_per_person, 2)}
                      </span>
                      <span className="text-[10px] text-muted-foreground">each</span>
                    </div>
                    
                    {drop.message && (
                      <p className="text-[10px] text-foreground/80 mb-1 truncate">
                        "{drop.message}"
                      </p>
                    )}
                    
                    <div className="flex items-center gap-2 text-[9px] text-muted-foreground">
                      <div className="flex items-center gap-0.5">
                        <Users className="w-3 h-3" />
                        <span>{drop.claimed_count}/{drop.max_claimers}</span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <Clock className="w-3 h-3" />
                        <CountdownTimer expiresAt={drop.expires_at} />
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex-shrink-0">
                    {alreadyClaimed ? (
                      <span className="px-2 py-1 rounded text-[9px] bg-emerald-500/20 text-emerald-500 font-medium">
                        ✓ Claimed
                      </span>
                    ) : isMine ? (
                      <span className="px-2 py-1 rounded text-[9px] bg-muted text-muted-foreground font-medium">
                        Your Drop
                      </span>
                    ) : isFull || isExpired ? (
                      <span className="px-2 py-1 rounded text-[9px] bg-muted text-muted-foreground font-medium">
                        {isFull ? 'Full' : 'Expired'}
                      </span>
                    ) : (
                      <Button
                        onClick={() => handleClaim(drop)}
                        disabled={claiming === drop.id}
                        size="sm"
                        className="h-7 px-3 text-[10px] bg-amber-500 hover:bg-amber-600 text-white animate-pulse"
                      >
                        {claiming === drop.id ? "..." : "Claim 🎁"}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
