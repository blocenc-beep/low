import { useState, useEffect } from 'react';
import { Activity, Users, TrendingUp, Clock, Zap, DollarSign } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import type { InvestmentPayout, InvestmentPool } from './types';
import { formatHashRate } from './types';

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

  // Anonymize email
  const anonymizeEmail = (email: string) => {
    if (!email) return 'user***';
    const [name] = email.split('@');
    if (name.length <= 3) return name + '***';
    return name.substring(0, 3) + '***';
  };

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
            email: emailMap.get(p.recipient_id) || 'user***',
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
    : 'No payouts yet';

  return (
    <div className="space-y-6 pb-24">
      {/* Live Stats Banner */}
      <div className="bg-gradient-to-r from-emerald-500/10 via-primary/10 to-blue-500/10 border border-primary/20 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
          <span className="font-medium text-foreground">Live Activity</span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-sm text-muted-foreground mb-1">Active Queue</div>
            <div className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              {queueCount}
            </div>
          </div>
          <div>
            <div className="text-sm text-muted-foreground mb-1">Last Payout</div>
            <div className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-400" />
              {timeSinceLastPayout}
            </div>
          </div>
        </div>
      </div>

      {/* Global Hash Rate */}
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-400" />
            <span className="font-medium text-foreground">Global Hash Rate</span>
          </div>
          <div className="text-xl font-bold text-foreground">
            {formatHashRate(poolStats?.global_hash_rate || 0)}
          </div>
        </div>
      </div>

      {/* Pool Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <TrendingUp className="w-4 h-4" />
            <span className="text-sm">Total Invested</span>
          </div>
          <div className="text-xl font-bold text-foreground">
            ${(poolStats?.total_invested || 0).toLocaleString()}
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            <DollarSign className="w-4 h-4" />
            <span className="text-sm">Total Paid Out</span>
          </div>
          <div className="text-xl font-bold text-emerald-400">
            ${(poolStats?.total_paid_out || 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Recent Payouts Feed */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
          <Activity className="w-4 h-4" />
          Recent Payouts
        </h3>

        {payoutsWithEmails.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No payouts yet. Be the first to invest!
          </div>
        ) : (
          <div className="space-y-2">
            {payoutsWithEmails.map((payout, index) => (
              <div
                key={payout.id}
                className={cn(
                  "flex items-center justify-between p-3 rounded-xl transition-all",
                  "bg-card border border-border",
                  index === 0 && "bg-emerald-500/10 border-emerald-500/30"
                )}
                style={{
                  animationDelay: `${index * 0.1}s`,
                }}
              >
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center",
                    index === 0 ? "bg-emerald-500/20" : "bg-muted"
                  )}>
                    <span className="text-sm">🟢</span>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-foreground">
                      {anonymizeEmail(payout.email || '')} received
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatTimeAgo(payout.created_at)}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-emerald-400">
                    +${payout.amount.toFixed(2)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Social Proof */}
      <div className="text-center py-4 text-sm text-muted-foreground">
        <span className="text-foreground font-medium">{queueCount}</span> investors in queue •{' '}
        <span className="text-emerald-400 font-medium">
          ${(poolStats?.total_paid_out || 0).toLocaleString()}
        </span>{' '}
        paid out
      </div>
    </div>
  );
};
