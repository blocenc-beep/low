import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { LEVEL_TIERS, getLevelInfo } from "@/hooks/useReferral";
import { 
  Trophy, Zap, Gift, TrendingUp, Users, Calendar, 
  CheckCircle2, Lock, ArrowRight, Sparkles, Star
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";

interface LevelProgressModalProps {
  open: boolean;
  onClose: () => void;
  currentXP: number;
  currentLevel: number;
}

const XP_EARNING_METHODS = [
  { action: "Trade $10 volume", xp: 1, icon: TrendingUp },
  { action: "Invite a friend", xp: 50, icon: Users },
  { action: "Daily login", xp: 5, icon: Calendar },
  { action: "Complete profile", xp: 20, icon: CheckCircle2 },
  { action: "First deposit", xp: 30, icon: Gift },
  { action: "Win lottery", xp: 100, icon: Star },
  { action: "7-day trade streak", xp: 50, icon: Zap },
];

const getLevelGradient = (level: number, isCurrentOrPast: boolean) => {
  if (!isCurrentOrPast) return "from-muted/30 to-muted/20";
  
  const gradients: Record<number, string> = {
    1: "from-stone-500/20 to-stone-600/10",
    2: "from-slate-500/20 to-slate-600/10",
    3: "from-blue-500/20 to-blue-600/10",
    4: "from-violet-500/20 to-violet-600/10",
    5: "from-amber-500/20 to-amber-600/10",
    6: "from-orange-500/20 to-orange-600/10",
    7: "from-cyan-500/20 to-cyan-600/10",
    8: "from-purple-500/20 to-purple-600/10",
    9: "from-emerald-500/20 to-emerald-600/10",
    10: "from-yellow-500/20 to-yellow-600/10",
  };
  return gradients[level] || gradients[1];
};

const getLevelTextColor = (level: number) => {
  const colors: Record<number, string> = {
    1: "text-stone-500",
    2: "text-slate-500",
    3: "text-blue-500",
    4: "text-violet-500",
    5: "text-amber-500",
    6: "text-orange-500",
    7: "text-cyan-500",
    8: "text-purple-500",
    9: "text-emerald-500",
    10: "text-yellow-500",
  };
  return colors[level] || colors[1];
};

export const LevelProgressModal = ({ 
  open, 
  onClose, 
  currentXP, 
  currentLevel 
}: LevelProgressModalProps) => {
  const levelInfo = getLevelInfo(currentXP);
  
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md max-h-[85vh] p-0 gap-0 bg-background border-border overflow-hidden">
        <DialogHeader className="p-5 pb-4 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border-b border-border/50">
          <DialogTitle className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/10">
              <Trophy className="w-5 h-5 text-primary" />
            </div>
            <span className="text-lg font-bold">Level Progression</span>
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[calc(85vh-80px)]">
          <div className="p-5 space-y-5">
            {/* Current Level Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border border-primary/20">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="text-3xl">{levelInfo.badge}</div>
                  <div>
                    <p className="text-sm text-muted-foreground">Current Level</p>
                    <p className="text-xl font-bold text-foreground">
                      Lv.{levelInfo.level} - {levelInfo.title}
                    </p>
                  </div>
                </div>
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-primary" />
                    {currentXP.toLocaleString()} XP
                  </span>
                  <span className="text-muted-foreground">
                    {levelInfo.xpForNext.toLocaleString()} XP
                  </span>
                </div>
                <Progress value={levelInfo.progress} className="h-2.5" />
                <p className="text-xs text-center text-muted-foreground">
                  {Math.max(0, levelInfo.xpForNext - currentXP).toLocaleString()} XP to {levelInfo.nextTitle}
                </p>
              </div>
            </div>

            {/* Level Roadmap */}
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                Level Roadmap
              </h3>
              <div className="space-y-2">
                {LEVEL_TIERS.map((tier) => {
                  const isCompleted = currentLevel > tier.level;
                  const isCurrent = currentLevel === tier.level;
                  const isLocked = currentLevel < tier.level;
                  
                  return (
                    <div
                      key={tier.level}
                      className={`p-3 rounded-xl bg-gradient-to-r ${getLevelGradient(tier.level, isCompleted || isCurrent)} border transition-all ${
                        isCurrent 
                          ? "border-primary/40 shadow-sm shadow-primary/10" 
                          : isCompleted 
                            ? "border-border/50" 
                            : "border-border/20 opacity-60"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {/* Status Icon */}
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-lg ${
                          isCurrent 
                            ? "bg-primary/20 ring-2 ring-primary/50" 
                            : isCompleted 
                              ? "bg-primary/10" 
                              : "bg-muted/30"
                        }`}>
                          {isCompleted ? (
                            <CheckCircle2 className="w-4 h-4 text-primary" />
                          ) : isLocked ? (
                            <Lock className="w-3.5 h-3.5 text-muted-foreground/50" />
                          ) : (
                            <span>{tier.badge}</span>
                          )}
                        </div>
                        
                        {/* Level Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`font-semibold ${isCurrent ? "text-primary" : "text-foreground"}`}>
                              Lv.{tier.level}
                            </span>
                            <span className={`text-sm ${getLevelTextColor(tier.level)}`}>
                              {tier.title}
                            </span>
                            {isCurrent && (
                              <ArrowRight className="w-3.5 h-3.5 text-primary animate-pulse" />
                            )}
                          </div>
                          <p className="text-[10px] text-muted-foreground truncate">
                            {tier.xpRequired.toLocaleString()} XP • {tier.feeDiscount}% fee discount
                          </p>
                        </div>
                        
                        {/* Badge */}
                        {!isCompleted && !isCurrent && (
                          <span className="text-xl opacity-50">{tier.badge}</span>
                        )}
                      </div>
                      
                      {/* Benefits - Only show for current level */}
                      {isCurrent && tier.benefits.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-primary/10">
                          <div className="flex flex-wrap gap-1.5">
                            {tier.benefits.map((benefit, idx) => (
                              <span 
                                key={idx}
                                className="px-2 py-0.5 text-[10px] rounded-full bg-primary/10 text-primary border border-primary/20"
                              >
                                {benefit}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* How to Earn XP */}
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                How to Earn XP
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {XP_EARNING_METHODS.map((method, idx) => (
                  <div 
                    key={idx}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-muted/30 border border-border/50"
                  >
                    <div className="p-1.5 rounded-lg bg-primary/10">
                      <method.icon className="w-3.5 h-3.5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] text-foreground font-medium truncate">{method.action}</p>
                      <p className="text-[10px] text-amber-500 font-semibold">+{method.xp} XP</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Level Benefits Overview */}
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Gift className="w-4 h-4 text-emerald-500" />
                Level Benefits
              </h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20">
                  <span className="text-xs text-blue-400">Lv.3</span>
                  <span className="text-xs text-foreground">Priority withdrawal</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                  <span className="text-xs text-amber-400">Lv.5</span>
                  <span className="text-xs text-foreground">Priority support</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
                  <span className="text-xs text-cyan-400">Lv.7</span>
                  <span className="text-xs text-foreground">VIP badge & Early access</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
                  <span className="text-xs text-yellow-400">Lv.10</span>
                  <span className="text-xs text-foreground">All perks unlocked</span>
                </div>
              </div>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};
