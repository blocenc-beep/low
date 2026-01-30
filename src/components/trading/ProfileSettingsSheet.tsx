import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { 
  User, Camera, ChevronRight, Shield, Bell, Globe, LogOut, 
  Wallet, Star, X, Pencil, Check, Zap, Lock, TrendingUp,
  Briefcase, Settings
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
      <SheetContent side="bottom" className="h-[90vh] rounded-t-3xl px-0 pt-0 pb-6 bg-background border-border overflow-y-auto">
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-2 sticky top-0 bg-background z-10">
          <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Close button */}
        <button 
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 p-2.5 rounded-full bg-muted/50 hover:bg-muted transition-colors z-20"
        >
          <X className="w-5 h-5 text-muted-foreground" />
        </button>

        {/* Premium Header with Radial Glow */}
        <div className="relative px-6 pt-6 pb-8 bg-gradient-to-b from-primary/20 via-primary/10 to-transparent overflow-hidden">
          {/* Radial glow effect like Savings Vault */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.15)_0%,transparent_70%)]" />
          
          {/* Centered Avatar with Glowing Ring */}
          <div className="relative flex flex-col items-center">
            <div className="relative">
              {/* Outer glow ring */}
              <div className="absolute -inset-3 rounded-full bg-primary/20 blur-xl" />
              {/* Inner border ring */}
              <div className="absolute -inset-1 rounded-full border-2 border-primary/30" />
              {/* Avatar */}
              <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-3xl font-bold text-primary-foreground shadow-xl shadow-primary/25">
                {userName.charAt(0).toUpperCase()}
              </div>
              {/* Camera button */}
              <button className="absolute -bottom-1 -right-1 p-2 rounded-full bg-primary border-3 border-background shadow-lg hover:scale-110 transition-transform">
                <Camera className="w-4 h-4 text-primary-foreground" />
              </button>
            </div>
            
            {/* Name & Level */}
            <div className="mt-4 text-center">
              {isEditingName ? (
                <div className="flex items-center gap-2 justify-center">
                  <Input 
                    value={tempName}
                    onChange={(e) => setTempName(e.target.value)}
                    className="h-9 text-lg font-bold bg-card/80 border-primary/30 text-center max-w-[160px]"
                    autoFocus
                  />
                  <button onClick={handleSaveName} className="p-2 rounded-full bg-primary text-primary-foreground shadow-lg">
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2">
                  <h2 className="text-2xl font-bold text-foreground">{userName}</h2>
                  <button 
                    onClick={() => { setTempName(userName); setIsEditingName(true); }}
                    className="p-1.5 rounded-full hover:bg-muted/50 transition-colors"
                  >
                    <Pencil className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                  </button>
                </div>
              )}
              
              {/* Level Progress */}
              <div className="flex items-center justify-center gap-3 mt-2">
                <span className="text-sm font-bold text-primary">Level {level}</span>
                <div className="flex items-center gap-2">
                  <Progress value={levelProgress} className="h-2 w-20" />
                  <span className="text-xs text-muted-foreground">{levelProgress}%</span>
                </div>
              </div>
            </div>

            {/* Status Badges */}
            <div className="flex items-center gap-2 mt-4">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/25">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span className="text-xs font-semibold text-amber-500">Bronze</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/15 border border-primary/25">
                <Zap className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-semibold text-primary">Active</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-500/15 border border-blue-500/25">
                <Lock className="w-3.5 h-3.5 text-blue-500" />
                <span className="text-xs font-semibold text-blue-500">Verified</span>
              </div>
            </div>
          </div>
        </div>

        {/* Premium Balance Card */}
        <div className="mx-5 -mt-2">
          <div className="p-5 rounded-2xl bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border border-primary/20 backdrop-blur-sm shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-primary/15">
                  <Wallet className="w-5 h-5 text-primary" />
                </div>
                <span className="text-sm font-medium text-muted-foreground uppercase tracking-wide">Total Balance</span>
              </div>
              <span className="text-2xl font-bold text-foreground tabular-nums">${formatNumber(balance)}</span>
            </div>
            
            {/* Stats Divider */}
            <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mb-4" />
            
            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1.5 mb-1">
                  <Briefcase className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="text-lg font-bold text-foreground">{holdingsCount}</span>
                </div>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wide">Holdings</span>
              </div>
              <div className="flex flex-col items-center border-x border-border/50">
                <div className="flex items-center gap-1.5 mb-1">
                  <TrendingUp className="w-3.5 h-3.5 text-primary" />
                  <span className="text-lg font-bold text-primary">+${formatNumber(totalProfit)}</span>
                </div>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wide">Profit</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-lg font-bold text-foreground mb-1">{tradesCount}</span>
                <span className="text-[10px] text-muted-foreground uppercase tracking-wide">Trades</span>
              </div>
            </div>
          </div>
        </div>

        {/* Menu Sections */}
        <div className="px-5 mt-6 space-y-5">
          {/* Account Section */}
          <div>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 px-1">Account</p>
            <div className="space-y-2">
              {accountItems.map((item, index) => (
                <button
                  key={index}
                  onClick={item.onClick}
                  className="group w-full flex items-center gap-4 p-4 rounded-xl bg-card/60 border border-border/50 hover:bg-card hover:border-border transition-all"
                >
                  <div className="p-2.5 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 group-hover:scale-110 transition-transform">
                    <item.icon className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-semibold text-foreground">{item.label}</p>
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
            </div>
          </div>

          {/* Preferences Section */}
          <div>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 px-1">Preferences</p>
            <div className="space-y-2">
              {preferenceItems.map((item, index) => (
                <button
                  key={index}
                  onClick={item.onClick}
                  className="group w-full flex items-center gap-4 p-4 rounded-xl bg-card/60 border border-border/50 hover:bg-card hover:border-border transition-all"
                >
                  <div className="p-2.5 rounded-xl bg-gradient-to-br from-muted to-muted/50 group-hover:scale-110 transition-transform">
                    <item.icon className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-semibold text-foreground">{item.label}</p>
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  </div>
                  {item.value && (
                    <span className="text-xs font-medium text-muted-foreground bg-muted/50 px-2 py-1 rounded-md mr-1">
                      {item.value}
                    </span>
                  )}
                  <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
            </div>
          </div>

          {/* Danger Zone - Log Out */}
          <div className="pt-4">
            <p className="text-xs font-bold text-danger/70 uppercase tracking-wider mb-2 px-1">Danger Zone</p>
            <button
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="w-full flex items-center justify-center gap-3 p-4 rounded-xl bg-danger/10 border border-danger/20 hover:bg-danger/15 hover:border-danger/30 transition-all"
            >
              <LogOut className="w-5 h-5 text-danger" />
              <span className="font-semibold text-danger">Log Out</span>
            </button>
          </div>
        </div>

        {/* Bottom spacing */}
        <div className="h-8" />
      </SheetContent>
    </Sheet>
  );
};
