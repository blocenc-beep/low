import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { 
  User, Camera, ChevronRight, Shield, Bell, Globe, LogOut, 
  Wallet, Star, X, Pencil, Check, Zap, Lock, TrendingUp,
  Briefcase, Settings, Sparkles
} from "lucide-react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";

interface ProfileSettingsSheetProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  balance: number;
  onLogout: () => void;
}

export const ProfileSettingsSheet = ({ 
  open, 
  setOpen, 
  userId, 
  balance,
  onLogout 
}: ProfileSettingsSheetProps) => {
  const [userName, setUserName] = useState("User");
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(userName);

  // Mock stats
  const level = 1;
  const levelProgress = 45;
  const holdingsCount = 5;
  const totalProfit = 450;
  const tradesCount = 23;

  const handleSaveName = () => {
    setUserName(tempName);
    setIsEditingName(false);
    toast.success("Profile updated");
  };

  const accountItems = [
    { icon: User, label: "Edit Profile", description: "Update your name & photo", onClick: () => setIsEditingName(true) },
    { icon: Shield, label: "Security", description: "Password, 2FA & biometrics", onClick: () => toast.info("Coming soon") },
  ];

  const preferenceItems = [
    { icon: Bell, label: "Notifications", description: "Push, email & alerts", onClick: () => toast.info("Coming soon") },
    { icon: Globe, label: "Language", description: "English", value: "EN", onClick: () => toast.info("Coming soon") },
    { icon: Settings, label: "Preferences", description: "Theme & display settings", onClick: () => toast.info("Coming soon") },
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent 
        side="bottom" 
        className="h-[92vh] rounded-t-[2rem] px-0 pt-0 pb-8 bg-background/95 backdrop-blur-xl border-t border-border/50 overflow-y-auto animate-slide-in-right"
      >
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-2 sticky top-0 bg-background/80 backdrop-blur-md z-10">
          <div className="w-10 h-1 rounded-full bg-muted-foreground/20" />
        </div>

        {/* Close button - Glass style */}
        <button 
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 p-2.5 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 hover:bg-card hover:border-border hover:shadow-lg hover:shadow-black/10 transition-all duration-200 z-20 group"
        >
          <X className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
        </button>

        {/* Premium Header with Enhanced Radial Glow */}
        <div className="relative px-6 pt-4 pb-10 overflow-hidden">
          {/* Multi-layer glow effect */}
          <div className="absolute inset-0 bg-gradient-to-b from-primary/15 via-primary/5 to-transparent" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,hsl(var(--primary)/0.2)_0%,transparent_60%)]" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
          
          {/* Centered Avatar with Premium Glowing Ring */}
          <div className="relative flex flex-col items-center">
            <div className="relative group">
              {/* Outer animated glow */}
              <div className="absolute -inset-4 rounded-full bg-gradient-to-br from-primary/30 via-primary/20 to-primary/10 blur-2xl opacity-75 group-hover:opacity-100 transition-opacity" />
              {/* Middle ring */}
              <div className="absolute -inset-2 rounded-full bg-gradient-to-br from-primary/40 to-primary/20 blur-md" />
              {/* Inner border ring with gradient */}
              <div className="absolute -inset-1 rounded-full bg-gradient-to-br from-primary via-primary/70 to-primary/50 p-[2px]">
                <div className="w-full h-full rounded-full bg-background" />
              </div>
              {/* Avatar */}
              <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center text-3xl font-bold text-primary-foreground shadow-2xl shadow-primary/30 group-hover:scale-[1.02] transition-transform">
                {userName.charAt(0).toUpperCase()}
              </div>
              {/* Camera button - Glass style */}
              <button className="absolute -bottom-1 -right-1 p-2.5 rounded-xl bg-card/90 backdrop-blur-sm border border-border/60 shadow-lg hover:bg-card hover:scale-110 hover:shadow-xl transition-all duration-200">
                <Camera className="w-4 h-4 text-primary" />
              </button>
            </div>
            
            {/* Name & Level */}
            <div className="mt-5 text-center">
              {isEditingName ? (
                <div className="flex items-center gap-2 justify-center animate-scale-in">
                  <Input 
                    value={tempName}
                    onChange={(e) => setTempName(e.target.value)}
                    className="h-10 text-lg font-bold bg-card/80 backdrop-blur-sm border-primary/40 text-center max-w-[160px] focus:border-primary focus:ring-2 focus:ring-primary/20"
                    autoFocus
                  />
                  <button 
                    onClick={handleSaveName} 
                    className="p-2.5 rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 hover:scale-105 transition-all"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 group">
                  <h2 className="text-2xl font-bold text-foreground">{userName}</h2>
                  <button 
                    onClick={() => { setTempName(userName); setIsEditingName(true); }}
                    className="p-2 rounded-lg hover:bg-muted/50 transition-colors opacity-50 group-hover:opacity-100"
                  >
                    <Pencil className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                  </button>
                </div>
              )}
              
              {/* Level Progress - Enhanced */}
              <div className="flex items-center justify-center gap-3 mt-3">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary/10 border border-primary/20">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span className="text-sm font-bold text-primary">Level {level}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Progress value={levelProgress} className="h-2 w-24" />
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">{levelProgress}%</span>
                </div>
              </div>
            </div>

            {/* Status Badges - Enhanced Glass Style */}
            <div className="flex items-center gap-2 mt-5">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 backdrop-blur-sm border border-amber-500/20 shadow-sm">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span className="text-xs font-semibold text-amber-500">Bronze</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 backdrop-blur-sm border border-primary/20 shadow-sm">
                <Zap className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-semibold text-primary">Active</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-500/10 backdrop-blur-sm border border-blue-500/20 shadow-sm">
                <Lock className="w-3.5 h-3.5 text-blue-500" />
                <span className="text-xs font-semibold text-blue-500">Verified</span>
              </div>
            </div>
          </div>
        </div>

        {/* Premium Balance Card - Enhanced Glass-Morphism */}
        <div className="mx-5 -mt-4">
          <div className="relative p-5 rounded-2xl bg-card/80 backdrop-blur-md border border-border/60 shadow-xl shadow-black/5 overflow-hidden">
            {/* Subtle inner glow */}
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent" />
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
            
            <div className="relative">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-gradient-to-br from-primary/20 to-primary/10 border border-primary/20 shadow-inner">
                    <Wallet className="w-5 h-5 text-primary" />
                  </div>
                  <span className="text-sm font-medium text-muted-foreground uppercase tracking-wide">Total Balance</span>
                </div>
                <span className="text-2xl font-bold text-foreground tabular-nums">${formatNumber(balance)}</span>
              </div>
              
              {/* Stats Divider - Enhanced */}
              <div className="h-px bg-gradient-to-r from-transparent via-border/80 to-transparent mb-4" />
              
              {/* Stats Row - Enhanced */}
              <div className="grid grid-cols-3 gap-4">
                <div className="flex flex-col items-center p-3 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Briefcase className="w-4 h-4 text-muted-foreground" />
                    <span className="text-lg font-bold text-foreground tabular-nums">{holdingsCount}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">Holdings</span>
                </div>
                <div className="flex flex-col items-center p-3 rounded-xl bg-primary/5 border border-primary/10 hover:bg-primary/10 transition-colors">
                  <div className="flex items-center gap-1.5 mb-1">
                    <TrendingUp className="w-4 h-4 text-primary" />
                    <span className="text-lg font-bold text-primary tabular-nums">+${formatNumber(totalProfit)}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">Profit</span>
                </div>
                <div className="flex flex-col items-center p-3 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors">
                  <span className="text-lg font-bold text-foreground mb-1 tabular-nums">{tradesCount}</span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide font-medium">Trades</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Menu Sections - Enhanced */}
        <div className="px-5 mt-6 space-y-6">
          {/* Account Section */}
          <div>
            <p className="text-xs font-bold text-muted-foreground/70 uppercase tracking-wider mb-3 px-1 flex items-center gap-2">
              <span className="w-4 h-px bg-border" />
              Account
              <span className="flex-1 h-px bg-border" />
            </p>
            <div className="space-y-2">
              {accountItems.map((item, index) => (
                <button
                  key={index}
                  onClick={item.onClick}
                  className="group w-full flex items-center gap-4 p-4 rounded-xl bg-card/60 backdrop-blur-sm border border-border/50 hover:bg-card hover:border-border hover:shadow-md hover:shadow-black/5 transition-all duration-200"
                >
                  <div className="p-2.5 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 border border-primary/10 group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-primary/10 transition-all">
                    <item.icon className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-semibold text-foreground">{item.label}</p>
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-1 transition-all" />
                </button>
              ))}
            </div>
          </div>

          {/* Preferences Section */}
          <div>
            <p className="text-xs font-bold text-muted-foreground/70 uppercase tracking-wider mb-3 px-1 flex items-center gap-2">
              <span className="w-4 h-px bg-border" />
              Preferences
              <span className="flex-1 h-px bg-border" />
            </p>
            <div className="space-y-2">
              {preferenceItems.map((item, index) => (
                <button
                  key={index}
                  onClick={item.onClick}
                  className="group w-full flex items-center gap-4 p-4 rounded-xl bg-card/60 backdrop-blur-sm border border-border/50 hover:bg-card hover:border-border hover:shadow-md hover:shadow-black/5 transition-all duration-200"
                >
                  <div className="p-2.5 rounded-xl bg-muted/50 border border-border/50 group-hover:scale-110 group-hover:bg-muted transition-all">
                    <item.icon className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-semibold text-foreground">{item.label}</p>
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  </div>
                  {item.value && (
                    <span className="text-xs font-medium text-muted-foreground bg-muted/50 px-2.5 py-1 rounded-lg border border-border/50 mr-1">
                      {item.value}
                    </span>
                  )}
                  <ChevronRight className="w-5 h-5 text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-1 transition-all" />
                </button>
              ))}
            </div>
          </div>

          {/* Danger Zone - Log Out */}
          <div className="pt-2">
            <p className="text-xs font-bold text-danger/60 uppercase tracking-wider mb-3 px-1 flex items-center gap-2">
              <span className="w-4 h-px bg-danger/30" />
              Danger Zone
              <span className="flex-1 h-px bg-danger/30" />
            </p>
            <button
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="group w-full flex items-center justify-center gap-3 p-4 rounded-xl bg-danger/5 border border-danger/20 hover:bg-danger/10 hover:border-danger/30 hover:shadow-md hover:shadow-danger/5 transition-all duration-200"
            >
              <LogOut className="w-5 h-5 text-danger group-hover:scale-110 transition-transform" />
              <span className="font-semibold text-danger">Log Out</span>
            </button>
          </div>
        </div>

        {/* Bottom spacing for safe area */}
        <div className="h-10" />
      </SheetContent>
    </Sheet>
  );
};
