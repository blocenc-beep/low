import { Gift, Copy, Share2, Users, Link, ExternalLink } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { useReferral } from "@/hooks/useReferral";
import { toast } from "sonner";

interface ReferralCardProps {
  userId: string | null;
}

export const ReferralCard = ({ userId }: ReferralCardProps) => {
  const { 
    referralCode, 
    totalReferrals, 
    referralEarnings, 
    levelInfo,
    copyReferralCode, 
    copyReferralLink,
    shareReferral,
    isLoading 
  } = useReferral(userId);

  if (!userId) {
    return (
      <div className="mx-4 mt-4 relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500/10 via-purple-500/5 to-pink-500/10 border border-violet-500/20 p-5">
        <div className="text-center py-4">
          <Gift className="w-10 h-10 text-violet-400 mx-auto mb-3 opacity-50" />
          <p className="text-sm text-muted-foreground">Login to get your referral code</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-4 mt-4 relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500/15 via-purple-500/10 to-pink-500/15 border border-violet-500/25 p-5">
      {/* Animated glow backgrounds */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,rgba(139,92,246,0.2)_0%,transparent_50%)]" />
      <div className="absolute top-0 right-0 w-40 h-40 bg-pink-500/15 rounded-full blur-3xl" />
      <div className="absolute bottom-0 left-0 w-32 h-32 bg-violet-500/15 rounded-full blur-2xl" />
      
      <div className="relative">
        {/* Header */}
        <div className="flex items-start gap-4">
          {/* Animated Icon */}
          <div className="relative flex-shrink-0">
            <div className="absolute inset-0 rounded-2xl bg-violet-500/30 blur-xl animate-pulse" />
            <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-400 to-pink-500 flex items-center justify-center shadow-lg shadow-violet-500/30">
              <Gift className="w-7 h-7 text-white" />
            </div>
            {/* Pulse indicator */}
            <div className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-background">
              <span className="absolute inset-0 bg-emerald-500 rounded-full animate-ping opacity-75" />
            </div>
          </div>
          
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-bold text-foreground">Invite & Earn $50</h3>
            <p className="text-sm text-muted-foreground mt-0.5">Get $10 for each friend who joins!</p>
          </div>
        </div>
        
        {/* Referral Code Box */}
        <div className="mt-4 flex items-stretch gap-2">
          <div className="flex-1 flex items-center gap-3 px-4 py-3 rounded-xl bg-background/60 backdrop-blur-sm border border-border/60">
            <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Code</span>
            <span className="text-sm font-bold text-foreground tracking-wider truncate">
              {isLoading ? "..." : referralCode}
            </span>
          </div>
          <button 
            onClick={copyReferralCode}
            className="p-3 rounded-xl bg-violet-500/20 border border-violet-500/30 hover:bg-violet-500/30 transition-all active:scale-95"
            title="Copy code"
          >
            <Copy className="w-5 h-5 text-violet-400" />
          </button>
        </div>

        {/* Referral Link */}
        <div className="mt-2 flex items-stretch gap-2">
          <button 
            onClick={copyReferralLink}
            className="flex-1 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-background/40 backdrop-blur-sm border border-border/40 hover:bg-background/60 hover:border-border/60 transition-all group"
          >
            <Link className="w-4 h-4 text-muted-foreground group-hover:text-violet-400 transition-colors" />
            <span className="text-xs text-muted-foreground group-hover:text-foreground transition-colors truncate">
              {typeof window !== 'undefined' ? `${window.location.origin}/auth?ref=${referralCode}` : '...'}
            </span>
            <ExternalLink className="w-3 h-3 text-muted-foreground/50 ml-auto flex-shrink-0" />
          </button>
        </div>
        
        {/* Share Button */}
        <button 
          onClick={shareReferral}
          className="w-full mt-3 py-3.5 rounded-xl bg-gradient-to-r from-violet-500 via-purple-500 to-pink-500 text-white font-bold shadow-lg shadow-violet-500/25 hover:shadow-xl hover:shadow-violet-500/35 transition-all active:scale-[0.98]"
        >
          <div className="flex items-center justify-center gap-2">
            <Share2 className="w-5 h-5" />
            Share & Earn
          </div>
        </button>
        
        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-3 mt-4">
          <div className="text-center p-3 rounded-xl bg-background/40 backdrop-blur-sm border border-border/40">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <Users className="w-4 h-4 text-violet-400" />
              <p className="text-lg font-bold text-violet-400 tabular-nums">{totalReferrals}</p>
            </div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">Referrals</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-background/40 backdrop-blur-sm border border-border/40">
            <p className="text-lg font-bold text-emerald-400 tabular-nums mb-1">${formatNumber(referralEarnings)}</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">Earned</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-background/40 backdrop-blur-sm border border-border/40">
            <p className="text-lg font-bold text-amber-400 mb-1">{levelInfo.badge} Lv.{levelInfo.level}</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">Rank</p>
          </div>
        </div>
      </div>
    </div>
  );
};
