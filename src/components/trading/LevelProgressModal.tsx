import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { LEVEL_TIERS, getLevelInfo, getTierColorClasses, formatXP } from "@/lib/levelSystem";
import { 
  Trophy, Zap, Gift, TrendingUp, Users, Calendar, 
  CheckCircle2, Lock, ArrowRight, Sparkles, Star, ChevronDown, ChevronUp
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

const TIER_RANGES = [
  { name: "Bronze", levels: [1, 10], color: "orange" },
  { name: "Silver", levels: [11, 20], color: "slate" },
  { name: "Gold", levels: [21, 30], color: "amber" },
  { name: "Platinum", levels: [31, 40], color: "cyan" },
  { name: "Diamond", levels: [41, 50], color: "blue" },
  { name: "Master", levels: [51, 60], color: "purple" },
  { name: "Grandmaster", levels: [61, 70], color: "pink" },
  { name: "Legend", levels: [71, 80], color: "rose" },
  { name: "Mythic", levels: [81, 90], color: "violet" },
  { name: "Immortal", levels: [91, 100], color: "yellow" },
];

export const LevelProgressModal = ({ 
  open, 
  onClose, 
  currentXP, 
  currentLevel 
}: LevelProgressModalProps) => {
  const levelInfo = getLevelInfo(currentXP);
  const [expandedTier, setExpandedTier] = useState<string | null>(levelInfo.tier);
  
  // Get current tier's levels
  const currentTierRange = TIER_RANGES.find(t => 
    currentLevel >= t.levels[0] && currentLevel <= t.levels[1]
  );
  
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md max-h-[90vh] p-0 gap-0 bg-background border-border overflow-hidden">
        <DialogHeader className="p-5 pb-4 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border-b border-border/50">
          <DialogTitle className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/10">
              <Trophy className="w-5 h-5 text-primary" />
            </div>
            <span className="text-lg font-bold">Level Progression</span>
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[calc(90vh-80px)]">
          <div className="p-5 space-y-5">
            {/* Current Level Card */}
            <div className={`p-4 rounded-2xl bg-gradient-to-br ${getTierColorClasses(levelInfo.tier).gradient} border ${getTierColorClasses(levelInfo.tier).border}`}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="text-3xl">{levelInfo.badge}</div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${getTierColorClasses(levelInfo.tier).bg} ${getTierColorClasses(levelInfo.tier).text} font-semibold`}>
                        {levelInfo.tier}
                      </span>
                    </div>
                    <p className="text-xl font-bold text-foreground mt-0.5">
                      Lv.{levelInfo.level} - {levelInfo.title}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-bold ${getTierColorClasses(levelInfo.tier).text}`}>
                    {levelInfo.feeDiscount}%
                  </p>
                  <p className="text-[10px] text-muted-foreground">Fee Discount</p>
                </div>
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-primary" />
                    {formatXP(currentXP)} XP
                  </span>
                  <span className="text-muted-foreground">
                    {formatXP(levelInfo.xpForNext)} XP
                  </span>
                </div>
                <Progress value={levelInfo.progress} className="h-2.5" />
                <p className="text-xs text-center text-muted-foreground">
                  {formatXP(Math.max(0, levelInfo.xpForNext - currentXP))} XP to Lv.{levelInfo.nextLevel} {levelInfo.nextTitle}
                </p>
              </div>
            </div>

            {/* Tier Roadmap - Collapsible */}
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                Tier Roadmap (100 Levels)
              </h3>
              
              <div className="space-y-2">
                {TIER_RANGES.map((tierRange) => {
                  const tierLevels = LEVEL_TIERS.filter(
                    t => t.level >= tierRange.levels[0] && t.level <= tierRange.levels[1]
                  );
                  const isCurrentTier = currentTierRange?.name === tierRange.name;
                  const isCompleted = currentLevel > tierRange.levels[1];
                  const isLocked = currentLevel < tierRange.levels[0];
                  const isExpanded = expandedTier === tierRange.name;
                  const colorClasses = getTierColorClasses(tierRange.name);
                  
                  return (
                    <div key={tierRange.name}>
                      {/* Tier Header */}
                      <button
                        onClick={() => setExpandedTier(isExpanded ? null : tierRange.name)}
                        className={`w-full p-3 rounded-xl bg-gradient-to-r ${colorClasses.gradient} border ${
                          isCurrentTier 
                            ? `${colorClasses.border} shadow-sm` 
                            : isCompleted 
                              ? "border-border/50" 
                              : "border-border/20"
                        } transition-all ${isLocked && !isExpanded ? "opacity-50" : ""}`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${
                              isCurrentTier 
                                ? `${colorClasses.bg} ring-2 ring-primary/50` 
                                : isCompleted 
                                  ? colorClasses.bg 
                                  : "bg-muted/30"
                            }`}>
                              {isCompleted ? (
                                <CheckCircle2 className="w-5 h-5 text-primary" />
                              ) : isLocked && !isExpanded ? (
                                <Lock className="w-4 h-4 text-muted-foreground/50" />
                              ) : (
                                <span>{tierLevels[0]?.badge}</span>
                              )}
                            </div>
                            
                            <div className="text-left">
                              <div className="flex items-center gap-2">
                                <span className={`font-bold ${isCurrentTier ? colorClasses.text : "text-foreground"}`}>
                                  {tierRange.name}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  Lv.{tierRange.levels[0]}-{tierRange.levels[1]}
                                </span>
                                {isCurrentTier && (
                                  <ArrowRight className="w-3.5 h-3.5 text-primary animate-pulse" />
                                )}
                              </div>
                              <p className="text-[10px] text-muted-foreground">
                                {formatXP(tierLevels[0]?.xpRequired || 0)} - {formatXP(tierLevels[tierLevels.length - 1]?.xpRequired || 0)} XP
                              </p>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            {isCurrentTier && (
                              <span className={`text-xs px-2 py-0.5 rounded-full ${colorClasses.bg} ${colorClasses.text}`}>
                                Current
                              </span>
                            )}
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-muted-foreground" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-muted-foreground" />
                            )}
                          </div>
                        </div>
                      </button>
                      
                      {/* Expanded Levels */}
                      {isExpanded && (
                        <div className="mt-2 ml-6 pl-4 border-l-2 border-border/30 space-y-1.5">
                          {tierLevels.map((tier) => {
                            const isCurrentLevel = currentLevel === tier.level;
                            const isLevelCompleted = currentLevel > tier.level;
                            const isLevelLocked = currentLevel < tier.level;
                            
                            return (
                              <div
                                key={tier.level}
                                className={`flex items-center gap-3 p-2.5 rounded-lg transition-all ${
                                  isCurrentLevel 
                                    ? `${colorClasses.bg} ${colorClasses.border} border` 
                                    : "hover:bg-muted/20"
                                } ${isLevelLocked ? "opacity-50" : ""}`}
                              >
                                <div className={`w-7 h-7 rounded-full flex items-center justify-center ${
                                  isCurrentLevel ? "bg-primary/20 ring-2 ring-primary/30" : ""
                                }`}>
                                  {isLevelCompleted ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                                  ) : isLevelLocked ? (
                                    <Lock className="w-3 h-3 text-muted-foreground/40" />
                                  ) : (
                                    <span className="text-sm">{tier.badge}</span>
                                  )}
                                </div>
                                
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className={`text-xs font-semibold ${isCurrentLevel ? colorClasses.text : "text-foreground"}`}>
                                      Lv.{tier.level}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                      {tier.title}
                                    </span>
                                  </div>
                                </div>
                                
                                <div className="text-right">
                                  <p className="text-[10px] text-muted-foreground">
                                    {formatXP(tier.xpRequired)} XP
                                  </p>
                                  <p className={`text-[10px] ${colorClasses.text}`}>
                                    {tier.feeDiscount}% off
                                  </p>
                                </div>
                              </div>
                            );
                          })}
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

            {/* Tier Benefits Overview */}
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Gift className="w-4 h-4 text-emerald-500" />
                Milestone Benefits
              </h3>
              <div className="space-y-1.5">
                {[
                  { level: 10, benefit: "Bronze profile badge", color: "orange" },
                  { level: 20, benefit: "Priority queue position", color: "slate" },
                  { level: 30, benefit: "Priority support queue", color: "amber" },
                  { level: 50, benefit: "VIP badge & border", color: "blue" },
                  { level: 70, benefit: "Exclusive events invite", color: "pink" },
                  { level: 90, benefit: "Premium profile themes", color: "violet" },
                  { level: 100, benefit: "Nexus God - All features", color: "yellow" },
                ].map((milestone) => {
                  const isUnlocked = currentLevel >= milestone.level;
                  return (
                    <div 
                      key={milestone.level}
                      className={`flex items-center justify-between p-2.5 rounded-lg border transition-all ${
                        isUnlocked 
                          ? `bg-${milestone.color}-500/10 border-${milestone.color}-500/30` 
                          : "bg-muted/20 border-border/30 opacity-50"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {isUnlocked ? (
                          <CheckCircle2 className={`w-4 h-4 text-${milestone.color}-500`} />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-muted-foreground/50" />
                        )}
                        <span className={`text-xs ${isUnlocked ? `text-${milestone.color}-500` : "text-muted-foreground"}`}>
                          Lv.{milestone.level}
                        </span>
                      </div>
                      <span className={`text-xs ${isUnlocked ? "text-foreground" : "text-muted-foreground/70"}`}>
                        {milestone.benefit}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
};
