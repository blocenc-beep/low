import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatNumber } from "@/lib/formatNumber";
import { compressImage, extractDominantColor } from "@/lib/imageCompression";
import { getTierColorClasses, formatXP } from "@/lib/levelSystem";
import { useProfileStats } from "@/hooks/useProfileStats";
import { FollowersModal } from "@/components/social/FollowersModal";
import { FollowingModal } from "@/components/social/FollowingModal";
import { LevelProgressModal } from "./LevelProgressModal";
import { awardProfileXP } from "@/hooks/useXPSystem";
import { 
  Camera, ChevronRight, Shield, Bell, Globe, LogOut, 
  Wallet, X, Pencil, Check, Zap, Settings, Trophy,
  Loader2, ChevronDown
} from "lucide-react";
import { toast } from "sonner";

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
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState("");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [showLevelModal, setShowLevelModal] = useState(false);
  const [showFollowers, setShowFollowers] = useState(false);
  const [showFollowing, setShowFollowing] = useState(false);
  const [isBalanceOpen, setIsBalanceOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Use optimized cached hook
  const {
    userName,
    username,
    bio,
    avatarUrl,
    avatarBgColor,
    xp,
    levelInfo,
    holdingsCount,
    tradesCount,
    followersCount,
    followingCount,
    isLoading,
    refreshStats,
    updateAvatarColor,
  } = useProfileStats(userId, open);

  // Handle avatar upload with compression
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userId) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error("Please upload a JPG, PNG or WebP image");
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const compressedBlob = await compressImage(file, {
        maxWidth: 200,
        maxHeight: 200,
        quality: 0.6,
        outputType: 'image/webp'
      });

      const fileName = `${userId}/avatar.webp`;
      await supabase.storage.from('avatars').remove([fileName]);

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, compressedBlob, {
          contentType: 'image/webp',
          upsert: true
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      const urlWithTimestamp = `${publicUrl}?t=${Date.now()}`;

      const { data: userData } = await supabase.auth.getUser();
      const userEmail = userData?.user?.email || '';
      
      const { error: updateError } = await supabase
        .from('profiles')
        .upsert({ 
          id: userId, 
          avatar_url: urlWithTimestamp,
          email: userEmail
        }, { onConflict: 'id' });

      if (updateError) throw updateError;

      onAvatarChange?.(urlWithTimestamp);
      
      // Extract and cache color
      const color = await extractDominantColor(urlWithTimestamp);
      if (color) {
        updateAvatarColor(`rgb(${color.r}, ${color.g}, ${color.b})`);
      }
      
      awardProfileXP(userId);
      refreshStats();
      toast.success("Profile picture updated!");
    } catch (error) {
      console.error('Avatar upload error:', error);
      toast.error("Failed to upload image");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveName = async () => {
    if (!userId || !tempName.trim()) return;
    
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: tempName.trim() })
        .eq('id', userId);
      
      if (error) throw error;
      
      setIsEditingName(false);
      refreshStats();
      toast.success("Profile updated");
    } catch (error) {
      console.error('Error updating name:', error);
      toast.error("Failed to update name");
    }
  };

  const startEditing = () => {
    setTempName(userName);
    setIsEditingName(true);
  };

  const menuItems = [
    { icon: Settings, label: "Settings", description: "Preferences & security" },
    { icon: Bell, label: "Notifications", description: "Manage alerts" },
    { icon: Globe, label: "Language", description: "English", value: "EN" },
  ];

  return (
    <>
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

          {/* Close button */}
          <button 
            onClick={() => setOpen(false)}
            className="absolute right-5 top-5 p-2 rounded-full bg-muted/50 hover:bg-muted transition-colors z-20"
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>

          {/* Profile Header - Instagram Style */}
          <div className="px-5 pt-2 pb-4">
            {/* Avatar Row */}
            <div className="flex items-start gap-5">
              {/* Avatar */}
              <div className="relative flex-shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                
                <div 
                  className="relative"
                  style={avatarBgColor ? { 
                    boxShadow: `0 0 20px ${avatarBgColor}40`
                  } : undefined}
                >
                  <Avatar className="w-20 h-20 border-2 border-primary/20">
                    <AvatarImage src={avatarUrl || undefined} className="object-cover" />
                    <AvatarFallback className="bg-gradient-to-br from-primary to-primary/60 text-2xl font-bold text-primary-foreground">
                      {userName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingAvatar}
                    className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-primary text-primary-foreground shadow-lg hover:scale-110 transition-transform disabled:opacity-50"
                  >
                    {isUploadingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Name & Username */}
              <div className="flex-1 min-w-0 pt-1">
                {isEditingName ? (
                  <div className="flex items-center gap-2">
                    <Input 
                      value={tempName}
                      onChange={(e) => setTempName(e.target.value)}
                      className="h-9 text-base font-semibold"
                      autoFocus
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                    />
                    <button 
                      onClick={handleSaveName} 
                      className="p-2 rounded-lg bg-primary text-primary-foreground"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-foreground truncate">{userName}</h2>
                    <button 
                      onClick={startEditing}
                      className="p-1 rounded hover:bg-muted/50 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                    </button>
                  </div>
                )}
                
                {username && (
                  <p className="text-sm text-muted-foreground">@{username}</p>
                )}
                
                {bio && (
                  <p className="text-sm text-foreground/80 mt-1 line-clamp-2">{bio}</p>
                )}

                {/* Edit Profile Button */}
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 h-8 text-xs"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Edit Profile
                </Button>
              </div>
            </div>

            {/* Instagram Stats Row */}
            <div className="flex justify-around py-4 mt-4 border-y border-border">
              <button 
                className="flex flex-col items-center"
                onClick={() => setShowLevelModal(true)}
              >
                <span className="text-lg font-bold text-foreground">{tradesCount}</span>
                <span className="text-xs text-muted-foreground">Trades</span>
              </button>
              
              <button 
                className="flex flex-col items-center"
                onClick={() => setShowFollowers(true)}
              >
                <span className="text-lg font-bold text-foreground">{followersCount}</span>
                <span className="text-xs text-muted-foreground">Followers</span>
              </button>
              
              <button 
                className="flex flex-col items-center"
                onClick={() => setShowFollowing(true)}
              >
                <span className="text-lg font-bold text-foreground">{followingCount}</span>
                <span className="text-xs text-muted-foreground">Following</span>
              </button>
            </div>
          </div>

          {/* Compact Level Card */}
          <div className="px-5 mb-4">
            <button 
              onClick={() => setShowLevelModal(true)}
              className={`w-full p-3 rounded-xl bg-gradient-to-br ${getTierColorClasses(levelInfo.tier).gradient} border ${getTierColorClasses(levelInfo.tier).border} transition-transform active:scale-[0.98]`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{levelInfo.badge}</span>
                  <div>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${getTierColorClasses(levelInfo.tier).bg} ${getTierColorClasses(levelInfo.tier).text}`}>
                      {levelInfo.tier}
                    </span>
                    <p className="text-sm font-bold text-foreground">
                      Lv.{levelInfo.level} {levelInfo.title}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-muted-foreground">
                  <Trophy className="w-4 h-4" />
                  <ChevronRight className="w-4 h-4" />
                </div>
              </div>
              
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-500" />
                    {formatXP(xp)} XP
                  </span>
                  <span>{formatXP(levelInfo.xpForNext)} XP</span>
                </div>
                <Progress value={levelInfo.progress} className="h-1.5" />
              </div>
            </button>
          </div>

          {/* Collapsible Balance Card */}
          <div className="px-5 mb-4">
            <Collapsible open={isBalanceOpen} onOpenChange={setIsBalanceOpen}>
              <CollapsibleTrigger className="w-full">
                <div className="flex items-center justify-between p-3 rounded-xl bg-card border border-border">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <Wallet className="w-4 h-4 text-primary" />
                    </div>
                    <div className="text-left">
                      <p className="text-xs text-muted-foreground">Balance</p>
                      <p className="text-lg font-bold text-foreground tabular-nums">
                        ${formatNumber(balance)}
                      </p>
                    </div>
                  </div>
                  <ChevronDown className={`w-5 h-5 text-muted-foreground transition-transform ${isBalanceOpen ? 'rotate-180' : ''}`} />
                </div>
              </CollapsibleTrigger>
              
              <CollapsibleContent>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div className="flex flex-col items-center p-3 rounded-xl bg-muted/40">
                    <span className="text-base font-bold text-foreground">{holdingsCount}</span>
                    <span className="text-[10px] text-muted-foreground">Holdings</span>
                  </div>
                  <div className="flex flex-col items-center p-3 rounded-xl bg-muted/40">
                    <span className="text-base font-bold text-foreground">{tradesCount}</span>
                    <span className="text-[10px] text-muted-foreground">Trades</span>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>

          {/* Menu List */}
          <div className="px-5 space-y-4">
            {/* Settings Section */}
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">
                Settings
              </p>
              <div className="rounded-xl bg-card border border-border overflow-hidden divide-y divide-border">
                {menuItems.map((item, index) => (
                  <button
                    key={index}
                    onClick={() => toast.info(`${item.label} coming soon!`)}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors"
                  >
                    <div className="p-1.5 rounded-lg bg-muted">
                      <item.icon className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium text-foreground">{item.label}</p>
                      <p className="text-xs text-muted-foreground">{item.description}</p>
                    </div>
                    {item.value && (
                      <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded mr-1">
                        {item.value}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                  </button>
                ))}
              </div>
            </div>

            {/* Logout */}
            <button
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-destructive/5 border border-destructive/20 hover:bg-destructive/10 transition-colors"
            >
              <LogOut className="w-4 h-4 text-destructive" />
              <span className="text-sm font-medium text-destructive">Log Out</span>
            </button>
          </div>

          <div className="h-10" />
        </SheetContent>
      </Sheet>

      {/* Level Progress Modal */}
      <LevelProgressModal
        open={showLevelModal}
        onClose={() => setShowLevelModal(false)}
        currentXP={xp}
        currentLevel={levelInfo.level}
      />

      {/* Followers Modal */}
      <FollowersModal
        open={showFollowers}
        onClose={() => setShowFollowers(false)}
        userId={userId}
      />

      {/* Following Modal */}
      <FollowingModal
        open={showFollowing}
        onClose={() => setShowFollowing(false)}
        userId={userId}
        onUnfollow={refreshStats}
      />
    </>
  );
};
