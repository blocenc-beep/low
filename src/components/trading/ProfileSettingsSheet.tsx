import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { 
  User, Camera, ChevronRight, Shield, Bell, Globe, LogOut, 
  Wallet, Star, X, Pencil, Check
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

  // Mock level data
  const level = 1;
  const levelProgress = 0;

  const handleSaveName = () => {
    setUserName(tempName);
    setIsEditingName(false);
    toast.success("Profile updated");
  };

  const menuItems = [
    { icon: User, label: "Edit Profile", description: "Change your name & photo", onClick: () => setIsEditingName(true) },
    { icon: Shield, label: "Security", description: "Password & 2FA", onClick: () => toast.info("Coming soon") },
    { icon: Bell, label: "Notifications", description: "Push & email settings", onClick: () => toast.info("Coming soon") },
    { icon: Globe, label: "Language", description: "English", onClick: () => toast.info("Coming soon") },
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="h-[85vh] rounded-t-3xl px-0 pt-0 pb-6 bg-background border-border">
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Close button */}
        <button 
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 p-2 rounded-full hover:bg-muted/50 transition-colors"
        >
          <X className="w-5 h-5 text-muted-foreground" />
        </button>

        {/* Header with gradient */}
        <div className="relative px-6 pt-4 pb-6 bg-gradient-to-b from-primary/15 via-primary/5 to-transparent">
          {/* Rank badge */}
          <div className="absolute right-6 top-4 flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/30">
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span className="text-xs font-semibold text-amber-500">Bronze</span>
          </div>

          {/* Avatar */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center text-2xl font-bold text-primary-foreground border-2 border-primary/50">
                {userName.charAt(0).toUpperCase()}
              </div>
              <button className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-primary border-2 border-background">
                <Camera className="w-3 h-3 text-primary-foreground" />
              </button>
            </div>
            
            <div className="flex-1">
              {isEditingName ? (
                <div className="flex items-center gap-2">
                  <Input 
                    value={tempName}
                    onChange={(e) => setTempName(e.target.value)}
                    className="h-8 text-lg font-bold bg-muted/50 border-primary/30"
                    autoFocus
                  />
                  <button onClick={handleSaveName} className="p-1.5 rounded-full bg-primary text-primary-foreground">
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold">{userName}</h2>
                  <button onClick={() => { setTempName(userName); setIsEditingName(true); }}>
                    <Pencil className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground" />
                  </button>
                </div>
              )}
              
              {/* Level */}
              <div className="flex items-center gap-3 mt-1">
                <span className="text-sm font-semibold text-primary">Level {level}</span>
                <div className="flex-1 flex items-center gap-2">
                  <Progress value={levelProgress} className="h-1.5 flex-1 max-w-24" />
                  <span className="text-xs text-muted-foreground">Next level: {levelProgress}%</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Balance Card */}
        <div className="mx-6 -mt-2 mb-4">
          <div className="flex items-center justify-between p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <Wallet className="w-5 h-5 text-primary" />
              </div>
              <span className="font-medium">Balance</span>
            </div>
            <span className="text-xl font-bold text-primary tabular-nums">${formatNumber(balance)}</span>
          </div>
        </div>

        {/* Menu Items */}
        <div className="px-6 space-y-1">
          {menuItems.map((item, index) => (
            <button
              key={index}
              onClick={item.onClick}
              className="w-full flex items-center gap-4 p-4 rounded-xl hover:bg-muted/50 transition-colors text-left"
            >
              <div className="p-2 rounded-lg bg-muted/50">
                <item.icon className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="flex-1">
                <p className="font-medium">{item.label}</p>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
          ))}
        </div>

        {/* Log Out */}
        <div className="mt-8 px-6">
          <button
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="w-full flex items-center justify-center gap-2 p-4 text-danger font-medium hover:bg-danger/10 rounded-xl transition-colors"
          >
            <LogOut className="w-5 h-5" />
            Log Out
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
};
