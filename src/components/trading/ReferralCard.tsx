import { Gift, Copy, Share2, Users, Link, ExternalLink, Trophy, ChevronRight } from "lucide-react";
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
      <div className="text-center py-8">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-violet-500/10 flex items-center justify-center mb-4">
          <Gift className="w-8 h-8 text-violet-400" />
        </div>
        <h3 className="text-lg font-bold text-foreground mb-1">Invite & Earn</h3>
        <p className="text-sm text-muted-foreground">Login to get your referral code</p>
      </div>
    );
  }

  return (
    <div className="py-2">
      {/* Header */}
      <div className="text-center mb-6">
        <div className="relative inline-block">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500 flex items-center justify-center shadow-xl shadow-violet-500/25">
            <Gift className="w-8 h-8 text-white" />
          </div>
          {/* Active indicator */}
          <div className="absolute -top-1 -right-1 w-5 h-5 bg-primary rounded-full border-2 border-background flex items-center justify-center">
            <span className="text-[10px] font-bold text-primary-foreground">$</span>
          </div>
        </div>
        <h2 className="text-xl font-bold text-foreground mt-4">Invite & Earn $50</h2>
        <p className="text-sm text-muted-foreground mt-1">Get $10 for each friend who joins!</p>
      </div>
      
      {/* Referral Code */}
      <div className="rounded-2xl bg-card border border-border p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Your Code</span>
          <button 
            onClick={copyReferralCode}
            className="flex items-center gap-1.5 text-xs text-primary font-medium hover:text-primary/80 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy
          </button>
        </div>
        <p className="text-xl font-bold text-foreground tracking-wider tabular-nums">
          {isLoading ? "Loading..." : referralCode}
        </p>
      </div>

      {/* Referral Link */}
      <button 
        onClick={copyReferralLink}
        className="w-full flex items-center gap-3 p-4 rounded-2xl bg-card border border-border hover:bg-muted/30 transition-colors mb-4"
      >
        <div className="p-2 rounded-xl bg-violet-500/10">
          <Link className="w-4 h-4 text-violet-500" />
        </div>
        <div className="flex-1 text-left min-w-0">
          <p className="text-sm font-medium text-foreground">Referral Link</p>
          <p className="text-xs text-muted-foreground truncate">
            {typeof window !== 'undefined' ? `${window.location.origin}/auth?ref=${referralCode}` : '...'}
          </p>
        </div>
        <ExternalLink className="w-4 h-4 text-muted-foreground" />
      </button>
      
      {/* Share Button */}
      <button 
        onClick={shareReferral}
        className="w-full py-4 rounded-2xl bg-gradient-to-r from-violet-500 via-purple-500 to-pink-500 text-white font-bold text-base shadow-lg shadow-violet-500/25 hover:shadow-xl hover:shadow-violet-500/35 active:scale-[0.98] transition-all"
      >
        <div className="flex items-center justify-center gap-2.5">
          <Share2 className="w-5 h-5" />
          Share & Earn
        </div>
      </button>
      
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mt-5">
        <div className="text-center p-4 rounded-2xl bg-card border border-border">
          <div className="flex items-center justify-center gap-1.5 mb-1.5">
            <Users className="w-4 h-4 text-violet-500" />
            <span className="text-xl font-bold text-foreground tabular-nums">{totalReferrals}</span>
          </div>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">Referrals</p>
        </div>
        <div className="text-center p-4 rounded-2xl bg-primary/5 border border-primary/10">
          <span className="text-xl font-bold text-primary tabular-nums">${formatNumber(referralEarnings)}</span>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium mt-1.5">Earned</p>
        </div>
        <div className="text-center p-4 rounded-2xl bg-card border border-border">
          <div className="flex items-center justify-center gap-1">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span className="text-xl font-bold text-amber-500">{levelInfo.level}</span>
          </div>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium mt-1.5">Level</p>
        </div>
      </div>

      {/* How it works */}
      <div className="mt-6 p-4 rounded-2xl bg-muted/30 border border-border">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">How It Works</p>
        <div className="space-y-3">
          {[
            { step: "1", text: "Share your unique code with friends" },
            { step: "2", text: "They sign up using your code" },
            { step: "3", text: "You both get $10 bonus!" },
          ].map((item) => (
            <div key={item.step} className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-xs font-bold text-primary">{item.step}</span>
              </div>
              <span className="text-sm text-foreground">{item.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
