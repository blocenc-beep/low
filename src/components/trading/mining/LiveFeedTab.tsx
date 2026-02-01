import { useState, useEffect, useRef } from 'react';
import { Activity, Users, TrendingUp, Clock, Zap, DollarSign, Radio, Server } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import type { InvestmentPayout, InvestmentPool } from './types';
import { formatHashRate } from './types';
import { MiningParticles, AnimatedHashRate } from './MiningVisuals';

interface LiveFeedTabProps {
  poolStats: InvestmentPool | null;
  recentPayouts: InvestmentPayout[];
  queueCount: number;
}

interface PayoutWithEmail extends InvestmentPayout {
  email?: string;
}

export const LiveFeedTab = ({ poolStats, recentPayouts, queueCount }: LiveFeedTabProps) => {
  const [payoutsWithEmails, setPayoutsWithEmails] = useState<PayoutWithEmail[]>([]);
  const [liveBlocks, setLiveBlocks] = useState<{ id: number; hash: string; reward: number }[]>([]);
  const blockIdRef = useRef(0);

  // Anonymize email
  const anonymizeEmail = (email: string) => {
    if (!email) return 'miner***';
    const [name] = email.split('@');
    if (name.length <= 3) return name + '***';
    return name.substring(0, 3) + '***';
  };

  // Generate fake live blocks
  useEffect(() => {
    const interval = setInterval(() => {
      blockIdRef.current += 1;
      const newBlock = {
        id: blockIdRef.current,
        hash: `0x${Math.random().toString(16).substr(2, 8)}...`,
        reward: Math.random() * 0.5 + 0.1,
      };
      setLiveBlocks(prev => [newBlock, ...prev.slice(0, 4)]);
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  // Fetch emails for payouts
  useEffect(() => {
    const fetchEmails = async () => {
      if (recentPayouts.length === 0) return;

      const recipientIds = [...new Set(recentPayouts.map(p => p.recipient_id))];
      
      const { data } = await supabase
        .from('profiles')
        .select('id, email')
        .in('id', recipientIds);

      if (data) {
        const emailMap = new Map(data.map(p => [p.id, p.email]));
        setPayoutsWithEmails(
          recentPayouts.map(p => ({
            ...p,
            email: emailMap.get(p.recipient_id) || 'miner***',
          }))
        );
      }
    };

    fetchEmails();
  }, [recentPayouts]);

  const formatTimeAgo = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);

    if (diffMins > 0) return `${diffMins}m ago`;
    if (diffSecs > 0) return `${diffSecs}s ago`;
    return 'Just now';
  };

  const timeSinceLastPayout = poolStats?.last_payout_at
    ? formatTimeAgo(poolStats.last_payout_at)
    : 'Awaiting...';

  return (
    <div className="space-y-6 pb-24">
      {/* Live Mining Status */}
      <div className="relative bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-700 rounded-2xl p-5 overflow-hidden">
        <MiningParticles isActive={true} intensity={0.6} />
        
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-4">
            <div className="relative">
              <Radio className="w-5 h-5 text-emerald-400" />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-400 rounded-full animate-ping" />
            </div>
            <span className="font-semibold text-emerald-400">Live Mining Pool</span>
            <span className="ml-auto text-xs text-muted-foreground">Real-time</span>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-black/30 rounded-xl p-3 text-center">
              <div className="text-xs text-zinc-400 mb-1">Global Hash Rate</div>
              <AnimatedHashRate 
                value={poolStats?.global_hash_rate || 0} 
                className="text-xl font-bold text-amber-400" 
              />
            </div>
            <div className="bg-black/30 rounded-xl p-3 text-center">
              <div className="text-xs text-zinc-400 mb-1">Active Miners</div>
              <div className="text-xl font-bold text-foreground flex items-center justify-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                {queueCount}
              </div>
            </div>
          </div>

          {/* Live Blocks */}
          <div className="bg-black/30 rounded-xl p-3">
            <div className="flex items-center gap-2 text-xs text-zinc-400 mb-2">
              <Server className="w-3 h-3" />
              Recent Blocks
            </div>
            <div className="space-y-1">
              {liveBlocks.length === 0 ? (
                <div className="text-xs text-zinc-500 text-center py-2">Searching for blocks...</div>
              ) : (
                liveBlocks.map((block, i) => (
                  <div 
                    key={block.id} 
                    className={cn(
                      "flex items-center justify-between text-xs py-1 px-2 rounded",
                      i === 0 ? "bg-emerald-500/20 text-emerald-400" : "text-zinc-400"
                    )}
                  >
                    <span className="font-mono">{block.hash}</span>
                    <span className="text-amber-400">+{block.reward.toFixed(3)} ETH</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Pool Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <TrendingUp className="w-4 h-4" />
            <span className="text-xs">Total Invested</span>
          </div>
          <div className="text-xl font-bold text-foreground">
            ${(poolStats?.total_invested || 0).toLocaleString()}
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            <span className="text-xs">Total Mined</span>
          </div>
          <div className="text-xl font-bold text-emerald-400">
            ${(poolStats?.total_paid_out || 0).toLocaleString()}
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <span className="text-xs">Last Payout</span>
          </div>
          <div className="text-lg font-bold text-foreground">
            {timeSinceLastPayout}
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <Zap className="w-4 h-4 text-purple-400" />
            <span className="text-xs">Pool Balance</span>
          </div>
          <div className="text-lg font-bold text-foreground">
            ${(poolStats?.pool_balance || 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Recent Payouts Feed */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          Recent Mining Payouts
        </h3>

        {payoutsWithEmails.length === 0 ? (
          <div className="text-center py-12 bg-muted/20 rounded-2xl border border-dashed border-muted">
            <DollarSign className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <div className="text-muted-foreground">No payouts yet</div>
            <div className="text-sm text-muted-foreground">Be the first to mine!</div>
          </div>
        ) : (
          <div className="space-y-2">
            {payoutsWithEmails.map((payout, index) => (
              <div
                key={payout.id}
                className={cn(
                  "flex items-center justify-between p-4 rounded-xl transition-all animate-fade-in",
                  "bg-card border border-border",
                  index === 0 && "bg-emerald-500/10 border-emerald-500/30"
                )}
                style={{
                  animationDelay: `${index * 0.05}s`,
                }}
              >
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center",
                    index === 0 ? "bg-emerald-500/20" : "bg-muted"
                  )}>
                    <Zap className={cn(
                      "w-5 h-5",
                      index === 0 ? "text-emerald-400" : "text-muted-foreground"
                    )} />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-foreground">
                      {anonymizeEmail(payout.email || '')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Mining reward • {formatTimeAgo(payout.created_at)}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-emerald-400 text-lg">
                    +${payout.amount.toFixed(2)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Social Proof Footer */}
      <div className="bg-gradient-to-r from-primary/10 via-emerald-500/10 to-amber-500/10 rounded-xl p-4 text-center">
        <div className="text-2xl font-bold text-foreground mb-1">
          ${(poolStats?.total_paid_out || 0).toLocaleString()}
        </div>
        <div className="text-sm text-muted-foreground">
          Total mined by <span className="text-foreground font-medium">{queueCount}</span> miners
        </div>
      </div>
    </div>
  );
};
