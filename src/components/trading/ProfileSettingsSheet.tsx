import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { compressImage, getLevelColor, getLevelGlow, getLevelTier, extractDominantColor } from "@/lib/imageCompression";
import { 
  User, Camera, ChevronRight, Shield, Bell, Globe, LogOut, 
  Wallet, Star, X, Pencil, Check, Zap, Lock, TrendingUp,
  Briefcase, Settings, Sparkles, Trophy, Users, Ticket, Gift,
  Loader2
} from "lucide-react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { useReferral } from "@/hooks/useReferral";
import { getLevelInfo, getTierColorClasses, formatXP } from "@/lib/levelSystem";
import { LevelProgressModal } from "./LevelProgressModal";
import { awardDailyLoginXP, awardProfileXP } from "@/hooks/useXPSystem";

interface ProfileSettingsSheetProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  balance: number;
  onLogout: () => void;
  onAvatarChange?: (url: string | null) => void;
}

export const ProfileSettingsSheet = ({ 
  open, 
  setOpen, 
  userId, 
  balance,
  onLogout,
  onAvatarChange
}: ProfileSettingsSheetProps) => {
  const [userName, setUserName] = useState("User");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(userName);
  const [holdingsCount, setHoldingsCount] = useState(0);
  const [totalProfit, setTotalProfit] = useState(0);
  const [tradesCount, setTradesCount] = useState(0);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [showLevelModal, setShowLevelModal] = useState(false);
  const [avatarBgColor, setAvatarBgColor] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Use real referral/XP data
  const { xp, levelInfo } = useReferral(userId);

  // Load user stats and avatar, award daily login XP
  useEffect(() => {
    const loadStats = async () => {
      if (!userId) return;
      
      // Award daily login XP
      awardDailyLoginXP(userId);
      
      // Load profile with avatar, username, full_name, bio
      const { data: profile } = await supabase
        .from("profiles")
        .select("avatar_url, username, full_name, bio, email")
        .eq("id", userId)
        .single();
      
      if (profile) {
        if (profile.avatar_url) {
          setAvatarUrl(profile.avatar_url);
          // Extract dominant color from avatar
          const color = await extractDominantColor(profile.avatar_url);
          if (color) {
            setAvatarBgColor(`rgb(${color.r}, ${color.g}, ${color.b})`);
          }
        }
        // Set user name from full_name or email prefix
        const displayName = profile.full_name || profile.email?.split('@')[0] || 'User';
        setUserName(displayName);
        setTempName(displayName);
        setUsername(profile.username || '');
        setBio(profile.bio || '');
      }
      
      const { data: holdings } = await supabase
        .from("holdings")
        .select("id")
        .eq("user_id", userId);
      
      setHoldingsCount(holdings?.length || 0);

      const { count: trades } = await supabase
        .from("trades")
        .select("id", { count: "exact", head: true })
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);
      
      setTradesCount(trades || 0);
    };
    
    loadStats();
  }, [userId]);

  // Handle avatar upload with compression
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userId) return;

    // Validate file type
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error("Please upload a JPG, PNG or WebP image");
      return;
    }

    setIsUploadingAvatar(true);
    try {
      // Compress image to ~20-50KB (200x200, 60% quality, webp)
      const compressedBlob = await compressImage(file, {
        maxWidth: 200,
        maxHeight: 200,
        quality: 0.6,
        outputType: 'image/webp'
      });

      const fileName = `${userId}/avatar.webp`;

      // Delete old avatar if exists
      await supabase.storage.from('avatars').remove([fileName]);

      // Upload compressed image
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, compressedBlob, {
          contentType: 'image/webp',
          upsert: true
        });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      // Add cache-busting timestamp
      const urlWithTimestamp = `${publicUrl}?t=${Date.now()}`;

      // Update profile with upsert to handle both new and existing profiles
      const { data: userData } = await supabase.auth.getUser();
      const userEmail = userData?.user?.email || '';
      
      const { error: updateError } = await supabase
        .from('profiles')
        .upsert({ 
          id: userId, 
          avatar_url: urlWithTimestamp,
          email: userEmail
        }, { 
          onConflict: 'id' 
        });

      if (updateError) throw updateError;

      setAvatarUrl(urlWithTimestamp);
      onAvatarChange?.(urlWithTimestamp);
      
      // Extract dominant color and award XP
      const color = await extractDominantColor(urlWithTimestamp);
      if (color) {
        setAvatarBgColor(`rgb(${color.r}, ${color.g}, ${color.b})`);
      }
      
      // Award XP for completing profile
      awardProfileXP(userId);
      
      toast.success("Profile picture updated!");
    } catch (error) {
      console.error('Avatar upload error:', error);
      toast.error("Failed to upload image");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveName = async () => {
    if (!userId) return;
    
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: tempName })
        .eq('id', userId);
      
      if (error) throw error;
      
      setUserName(tempName);
      setIsEditingName(false);
      toast.success("Profile updated");
    } catch (error) {
      console.error('Error updating name:', error);
      toast.error("Failed to update name");
    }
  };

  const accountItems = [
    { 
      icon: User, 
      label: "Edit Profile", 
      description: "Update your name & photo", 
      onClick: () => fileInputRef.current?.click() 
    },
    { 
      icon: Shield, 
      label: "Security", 
      description: "Password, 2FA & biometrics", 
      onClick: () => toast.info("Security settings coming soon!", { icon: "🔒" }) 
    },
  ];

  const preferenceItems = [
    { 
      icon: Bell, 
      label: "Notifications", 
      description: "Push, email & alerts", 
      onClick: () => toast.info("Notification settings coming soon!", { icon: "🔔" }) 
    },
    { 
      icon: Globe, 
      label: "Language", 
      description: "English", 
      value: "EN", 
      onClick: () => toast.info("Language settings coming soon!", { icon: "🌍" }) 
    },
    { 
      icon: Settings, 
      label: "Preferences", 
      description: "Theme & display settings", 
      onClick: () => toast.info("Preference settings coming soon!", { icon: "⚙️" }) 
    },
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent 
        side="bottom" 
        className="h-[92vh] rounded-t-[2.5rem] px-0 pt-0 pb-10 bg-background border-t border-border/30 overflow-y-auto"
      >
        <SheetTitle className="sr-only">Profile Settings</SheetTitle>
        {/* Handle bar */}
        <div className="flex justify-center pt-4 pb-2 sticky top-0 bg-background/95 backdrop-blur-xl z-10">
          <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Close button - Minimal */}
        <button 
          onClick={() => setOpen(false)}
          className="absolute right-5 top-5 p-2 rounded-full bg-muted/50 hover:bg-muted transition-colors z-20"
        >
          <X className="w-5 h-5 text-muted-foreground" />
        </button>

        {/* Header - Premium Professional Design with Dynamic Avatar Background */}
        <div className="relative px-6 pt-2 pb-8 overflow-hidden">
          {/* Dynamic background from avatar color */}
          {avatarBgColor && avatarUrl && (
            <div 
              className="absolute inset-0 opacity-40 blur-3xl transition-all duration-500"
              style={{ 
                background: `radial-gradient(ellipse at center top, ${avatarBgColor}, transparent 70%)` 
              }} 
            />
          )}
          {/* Fallback gradient background */}
          <div className={`absolute inset-0 bg-gradient-to-b ${avatarUrl ? 'from-transparent' : 'from-primary/10'} via-primary/5 to-transparent`} />
          <div className={`absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] ${avatarUrl ? 'from-transparent' : 'from-primary/8'} via-transparent to-transparent`} />
          
          {/* Avatar & Info */}
          <div className="relative flex flex-col items-center">
            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarUpload}
              className="hidden"
            />
            
            {/* Enhanced Avatar with animated level ring & glow from avatar color */}
            <div className="relative">
              {/* Dynamic color glow when avatar exists */}
              {avatarBgColor && avatarUrl && (
                <div 
                  className="absolute -inset-3 rounded-full opacity-50 blur-xl animate-pulse"
                  style={{ backgroundColor: avatarBgColor }}
                />
              )}
              {/* Outer glow ring */}
              <div className={`absolute -inset-1.5 rounded-full bg-gradient-to-br ${getLevelColor(levelInfo.level)} opacity-30 blur-md animate-pulse`} />
              
              {/* Main avatar container with level-based gradient ring */}
              <div className={`relative p-1 rounded-full bg-gradient-to-br ${getLevelColor(levelInfo.level)} shadow-xl ${getLevelGlow(levelInfo.level)}`}>
                <div className="w-28 h-28 rounded-full bg-background p-0.5 overflow-hidden">
                  <div className="w-full h-full rounded-full overflow-hidden bg-muted">
                    {avatarUrl ? (
                      <img 
                        src={avatarUrl} 
                        alt="Profile" 
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-primary via-primary/80 to-primary/60 flex items-center justify-center text-4xl font-bold text-primary-foreground">
                        {userName.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Camera button - enhanced */}
              <button 
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingAvatar}
                className="absolute -bottom-1 -right-1 p-2.5 rounded-full bg-card border-2 border-background shadow-lg hover:scale-110 transition-all disabled:opacity-50"
              >
                {isUploadingAvatar ? (
                  <Loader2 className="w-4 h-4 text-primary animate-spin" />
                ) : (
                  <Camera className="w-4 h-4 text-primary" />
                )}
              </button>
              
              {/* Level tier badge - top left */}
              <div className={`absolute -top-2 -left-2 px-2 py-1 rounded-full bg-gradient-to-r ${getLevelColor(levelInfo.level)} text-[10px] font-bold text-white shadow-lg border border-white/20`}>
                {getLevelTier(levelInfo.level)}
              </div>
            </div>
            
            {/* Name section */}
            <div className="mt-5 text-center">
              {isEditingName ? (
                <div className="flex items-center gap-2 justify-center">
                  <Input 
                    value={tempName}
                    onChange={(e) => setTempName(e.target.value)}
                    className="h-10 text-base font-semibold bg-card border-border text-center max-w-[160px]"
                    autoFocus
                  />
                  <button 
                    onClick={handleSaveName} 
                    className="p-2.5 rounded-lg bg-primary text-primary-foreground shadow-md"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2">
                  <h2 className="text-2xl font-bold text-foreground">{userName}</h2>
                  <button 
                    onClick={() => { setTempName(userName); setIsEditingName(true); }}
                    className="p-1.5 rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <Pencil className="w-4 h-4 text-muted-foreground" />
                  </button>
                </div>
              )}
            </div>

            {/* XP Progress Card - Enhanced */}
            <div className="mt-4 w-full max-w-xs">
              <div className={`p-4 rounded-2xl bg-gradient-to-br ${getTierColorClasses(levelInfo.tier).gradient} border ${getTierColorClasses(levelInfo.tier).border}`}>
                {/* Level Header */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="text-3xl">{levelInfo.badge}</div>
                    <div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${getTierColorClasses(levelInfo.tier).bg} ${getTierColorClasses(levelInfo.tier).text}`}>
                        {levelInfo.tier}
                      </span>
                      <p className="text-base font-bold text-foreground mt-0.5">
                        Lv.{levelInfo.level} {levelInfo.title}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={`text-lg font-bold ${getTierColorClasses(levelInfo.tier).text}`}>
                      {levelInfo.feeDiscount}%
                    </p>
                    <p className="text-[10px] text-muted-foreground">Fee Off</p>
                  </div>
                </div>
                
                {/* XP Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-500" />
                      {formatXP(xp)} XP
                    </span>
                    <span className="text-muted-foreground">
                      {formatXP(levelInfo.xpForNext)} XP
                    </span>
                  </div>
                  <Progress value={levelInfo.progress} className="h-2" />
                  <p className="text-[10px] text-center text-muted-foreground">
                    {formatXP(Math.max(0, levelInfo.xpForNext - xp))} XP to next level
                  </p>
                </div>
              </div>
              
              {/* View All Levels Button */}
              <button 
                onClick={() => setShowLevelModal(true)}
                className="mt-2 w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-muted/40 hover:bg-muted/60 transition-colors text-sm text-muted-foreground hover:text-foreground"
              >
                <Trophy className="w-4 h-4" />
                View All 100 Levels
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Status Pills - Redesigned */}
            <div className="flex items-center gap-2 mt-4 flex-wrap justify-center">
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full ${getTierColorClasses(levelInfo.tier).bg} border ${getTierColorClasses(levelInfo.tier).border}`}>
                <Trophy className={`w-3.5 h-3.5 ${getTierColorClasses(levelInfo.tier).text}`} />
                <span className={`text-[11px] font-semibold ${getTierColorClasses(levelInfo.tier).text}`}>{levelInfo.tier}</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-primary/10 to-violet-500/10 border border-primary/20">
                <Zap className="w-3.5 h-3.5 text-primary" />
                <span className="text-[11px] font-semibold text-primary">Active</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-blue-500/10 to-cyan-500/10 border border-blue-500/20">
                <Shield className="w-3.5 h-3.5 text-blue-500" />
                <span className="text-[11px] font-semibold text-blue-500">Verified</span>
              </div>
            </div>
          </div>
        </div>

        {/* Balance Card - Clean Design */}
        <div className="mx-5">
          <div className="p-4 rounded-2xl bg-card border border-border">
            {/* Balance Header */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-primary/10">
                  <Wallet className="w-5 h-5 text-primary" />
                </div>
                <span className="text-sm text-muted-foreground">Total Balance</span>
              </div>
              <span className="text-2xl font-bold text-foreground tabular-nums">${formatNumber(balance)}</span>
            </div>
            
            {/* Stats Grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="flex flex-col items-center p-3 rounded-xl bg-muted/40">
                <span className="text-lg font-bold text-foreground tabular-nums">{holdingsCount}</span>
                <span className="text-[10px] text-muted-foreground mt-0.5">Holdings</span>
              </div>
              <div className="flex flex-col items-center p-3 rounded-xl bg-primary/5 border border-primary/10">
                <span className="text-lg font-bold text-primary tabular-nums">+${formatNumber(totalProfit)}</span>
                <span className="text-[10px] text-muted-foreground mt-0.5">Profit</span>
              </div>
              <div className="flex flex-col items-center p-3 rounded-xl bg-muted/40">
                <span className="text-lg font-bold text-foreground tabular-nums">{tradesCount}</span>
                <span className="text-[10px] text-muted-foreground mt-0.5">Trades</span>
              </div>
            </div>
          </div>
        </div>

        {/* Menu Sections */}
        <div className="px-5 mt-5 space-y-5">
          {/* Account Section */}
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2.5 px-1">Account</p>
            <div className="rounded-xl bg-card border border-border overflow-hidden divide-y divide-border">
              {accountItems.map((item, index) => (
                <button
                  key={index}
                  onClick={item.onClick}
                  className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-muted/30 transition-colors"
                >
                  <div className="p-2 rounded-lg bg-primary/10">
                    <item.icon className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium text-foreground">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                </button>
              ))}
            </div>
          </div>

          {/* Preferences Section */}
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2.5 px-1">Preferences</p>
            <div className="rounded-xl bg-card border border-border overflow-hidden divide-y divide-border">
              {preferenceItems.map((item, index) => (
                <button
                  key={index}
                  onClick={item.onClick}
                  className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-muted/30 transition-colors"
                >
                  <div className="p-2 rounded-lg bg-muted">
                    <item.icon className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium text-foreground">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  {item.value && (
                    <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-md mr-1">
                      {item.value}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                </button>
              ))}
            </div>
          </div>

          {/* Danger Zone */}
          <div>
            <p className="text-[11px] font-semibold text-destructive/70 uppercase tracking-wider mb-2.5 px-1">Danger Zone</p>
            <button
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="w-full flex items-center justify-center gap-2.5 p-3.5 rounded-xl bg-destructive/5 border border-destructive/20 hover:bg-destructive/10 transition-colors"
            >
              <LogOut className="w-4 h-4 text-destructive" />
              <span className="text-sm font-medium text-destructive">Log Out</span>
            </button>
          </div>
        </div>

        {/* Bottom spacing for safe area */}
        <div className="h-10" />

        {/* Level Progress Modal */}
        <LevelProgressModal
          open={showLevelModal}
          onClose={() => setShowLevelModal(false)}
          currentXP={xp}
          currentLevel={levelInfo.level}
        />
      </SheetContent>
    </Sheet>
  );
};
