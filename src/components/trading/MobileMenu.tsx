import { useState, useEffect } from "react";
import { 
  X, User, Settings, HelpCircle, LogOut, PlusCircle, Send, 
  History, Shield, MessageCircle, Wrench, ChevronRight, 
  Bell, Globe, Palette, UserPlus, Users, ArrowLeft
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { FriendRequestsPanel } from "@/components/social/FriendRequestsPanel";
import { SecuritySettings } from "@/components/settings/SecuritySettings";
import { NotificationSettings } from "@/components/settings/NotificationSettings";
import { LanguageSettings } from "@/components/settings/LanguageSettings";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { HelpCenter } from "@/components/settings/HelpCenter";

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
  onLogout: () => void;
  onCreateToken: () => void;
  onSendMoney: () => void;
  onOpenProfile: () => void;
  onTokenAdmin?: () => void;
  onOpenMessages?: () => void;
  onViewProfile?: (userId: string) => void;
  isLoggedIn: boolean;
  hasOwnedTokens?: boolean;
  userId?: string;
}

type MenuView = 'main' | 'settings';

export const MobileMenu = ({
  open,
  onClose,
  onLogout,
  onCreateToken,
  onSendMoney,
  onOpenProfile,
  onTokenAdmin,
  onOpenMessages,
  onViewProfile,
  isLoggedIn,
  hasOwnedTokens = false,
  userId
}: MobileMenuProps) => {
  const [chatEnabled, setChatEnabled] = useState(() => {
    return localStorage.getItem('chat-enabled') !== 'false';
  });
  const [menuView, setMenuView] = useState<MenuView>('main');
  const [userProfile, setUserProfile] = useState<{
    avatar_url: string | null;
    full_name: string | null;
    email: string;
    username: string | null;
  } | null>(null);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  
  // Settings modals state
  const [securityOpen, setSecurityOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (open && userId) {
      loadUserProfile();
      loadPendingRequestsCount();
    }
    // Reset view when opening
    if (open) {
      setMenuView('main');
    }
  }, [open, userId]);

  const loadUserProfile = async () => {
    if (!userId) return;
    const { data } = await supabase
      .from('profiles')
      .select('avatar_url, full_name, email, username')
      .eq('id', userId)
      .single();
    
    if (data) {
      setUserProfile(data);
    }
  };

  const loadPendingRequestsCount = async () => {
    if (!userId) return;
    const { count } = await supabase
      .from('friendships')
      .select('*', { count: 'exact', head: true })
      .eq('addressee_id', userId)
      .eq('status', 'pending');
    
    setPendingRequestsCount(count || 0);
  };

  const handleChatToggle = (enabled: boolean) => {
    setChatEnabled(enabled);
    localStorage.setItem('chat-enabled', enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('chat-toggle', { detail: enabled }));
  };

  if (!open) return null;

  const getInitials = () => {
    if (userProfile?.full_name) {
      return userProfile.full_name.slice(0, 2).toUpperCase();
    }
    if (userProfile?.email) {
      return userProfile.email.slice(0, 2).toUpperCase();
    }
    return 'U';
  };

  // Main menu items (logged in)
  const mainMenuItems = [
    { 
      icon: MessageCircle, 
      label: "Messages", 
      description: "Private conversations",
      onClick: () => { onOpenMessages?.(); onClose(); },
      badge: null,
      auth: true, 
      show: true 
    },
    { 
      icon: PlusCircle, 
      label: "Create Token", 
      description: "Launch your own token",
      onClick: () => { onCreateToken(); onClose(); },
      auth: true, 
      show: true 
    },
    { 
      icon: Send, 
      label: "Send Money", 
      description: "Transfer funds to users",
      onClick: () => { onSendMoney(); onClose(); },
      auth: true, 
      show: true 
    },
    { 
      icon: Wrench, 
      label: "Token Admin", 
      description: "Manage your tokens",
      onClick: () => { onTokenAdmin?.(); onClose(); },
      auth: true, 
      show: hasOwnedTokens 
    },
    { 
      icon: History, 
      label: "Trade History", 
      description: "View past transactions",
      onClick: () => { onClose(); },
      auth: true, 
      show: true 
    },
  ];

  // Settings sub-menu items
  const settingsItems = [
    { 
      icon: User, 
      label: "Edit Profile", 
      description: "Update your information",
      onClick: () => { onOpenProfile(); onClose(); }
    },
    { 
      icon: Shield, 
      label: "Security", 
      description: "Password & 2FA",
      onClick: () => { setSecurityOpen(true); }
    },
    { 
      icon: Bell, 
      label: "Notifications", 
      description: "Push & email alerts",
      onClick: () => { setNotificationsOpen(true); }
    },
    { 
      icon: Globe, 
      label: "Language", 
      description: "English",
      onClick: () => { setLanguageOpen(true); }
    },
    { 
      icon: Palette, 
      label: "Appearance", 
      description: "Theme & display",
      onClick: () => { setAppearanceOpen(true); }
    },
    { 
      icon: HelpCircle, 
      label: "Help Center", 
      description: "FAQ & support",
      onClick: () => { setHelpOpen(true); }
    },
  ];

  return (
    <>
    <div className="fixed inset-0 z-50 lg:hidden">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Menu Panel */}
      <div className="absolute right-0 top-0 bottom-0 w-[85%] max-w-xs bg-card border-l border-border animate-slide-in-right flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          {menuView === 'settings' ? (
            <button 
              onClick={() => setMenuView('main')}
              className="flex items-center gap-2 text-sm font-medium hover:text-primary transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          ) : (
            <h2 className="text-lg font-semibold">Menu</h2>
          )}
          <button 
            onClick={onClose}
            aria-label="Close menu"
            className="p-2 hover:bg-secondary rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content - Scrollable */}
        <div className="flex-1 overflow-y-auto">
          {menuView === 'main' ? (
            <div className="p-3 space-y-2">
              {/* User Profile Card */}
              {isLoggedIn && userProfile && (
                <button
                  onClick={() => { onOpenProfile(); onClose(); }}
                  className="w-full flex items-center gap-3 p-3 rounded-xl bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/20 hover:border-primary/40 transition-all mb-4"
                >
                  <Avatar className="w-12 h-12 border-2 border-primary/30">
                    {userProfile.avatar_url ? (
                      <AvatarImage src={userProfile.avatar_url} />
                    ) : null}
                    <AvatarFallback className="bg-gradient-to-br from-primary to-primary/60 text-primary-foreground font-bold">
                      {getInitials()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 text-left min-w-0">
                    <p className="font-semibold truncate">
                      {userProfile.full_name || userProfile.email?.split('@')[0]}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      @{userProfile.username || 'user'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              )}

              {/* Friend Requests Section */}
              {isLoggedIn && userId && pendingRequestsCount > 0 && (
                <div className="mb-4 p-3 rounded-xl bg-muted/30 border border-border/50">
                  <FriendRequestsPanel 
                    userId={userId} 
                    onViewProfile={(id) => {
                      onViewProfile?.(id);
                      onClose();
                    }}
                  />
                </div>
              )}

              {/* Main Menu Items */}
              {mainMenuItems.map((item) => {
                if (item.auth && !isLoggedIn) return null;
                if (!item.show) return null;
                
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    onClick={item.onClick}
                    aria-label={item.label}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-foreground hover:bg-secondary/80 transition-colors group"
                  >
                    <div className="p-2 rounded-lg bg-muted group-hover:bg-muted/80 transition-colors">
                      <Icon className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </div>
                    <div className="flex-1 text-left">
                      <span className="text-sm font-medium block">{item.label}</span>
                      {item.description && (
                        <span className="text-[11px] text-muted-foreground">{item.description}</span>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                );
              })}

              {/* Settings Button */}
              <button
                onClick={() => setMenuView('settings')}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-foreground hover:bg-secondary/80 transition-colors group"
              >
                <div className="p-2 rounded-lg bg-muted group-hover:bg-muted/80 transition-colors">
                  <Settings className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                </div>
                <div className="flex-1 text-left">
                  <span className="text-sm font-medium block">Settings</span>
                  <span className="text-[11px] text-muted-foreground">Preferences & security</span>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </button>

              {/* Chat Toggle */}
              <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-muted/30 mt-2">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-muted">
                    <MessageCircle className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div>
                    <span className="text-sm font-medium block">Global Chat</span>
                    <span className="text-[11px] text-muted-foreground">Show chat bubble</span>
                  </div>
                </div>
                <Switch 
                  checked={chatEnabled} 
                  onCheckedChange={handleChatToggle}
                  aria-label="Toggle chat"
                />
              </div>
            </div>
          ) : (
            // Settings View
            <div className="p-3 space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground px-2 mb-3">Settings</h3>
              
              {settingsItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    onClick={item.onClick}
                    aria-label={item.label}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-foreground hover:bg-secondary/80 transition-colors group"
                  >
                    <div className="p-2 rounded-lg bg-muted group-hover:bg-muted/80 transition-colors">
                      <Icon className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </div>
                    <div className="flex-1 text-left">
                      <span className="text-sm font-medium block">{item.label}</span>
                      {item.description && (
                        <span className="text-[11px] text-muted-foreground">{item.description}</span>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                );
              })}

              {/* Logout in Settings - at bottom with red styling */}
              {isLoggedIn && (
                <div className="pt-4 mt-4 border-t border-border">
                  <Button 
                    variant="ghost" 
                    className="w-full justify-start gap-3 px-4 py-3 h-auto text-danger hover:text-danger hover:bg-danger/10 rounded-xl"
                    onClick={() => {
                      onLogout();
                      onClose();
                    }}
                    aria-label="Logout"
                  >
                    <div className="p-2 rounded-lg bg-danger/10">
                      <LogOut className="w-4 h-4" />
                    </div>
                    <div className="text-left">
                      <span className="text-sm font-medium block">Logout</span>
                      <span className="text-[11px] opacity-70">Sign out of your account</span>
                    </div>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer for non-logged in users */}
        {!isLoggedIn && (
          <div className="p-4 border-t border-border">
            <Button 
              className="w-full bg-primary hover:bg-primary/90"
              onClick={() => {
                window.location.href = "/auth";
              }}
              aria-label="Login or Sign Up"
            >
              Login / Sign Up
            </Button>
          </div>
        )}
      </div>
    </div>
    
    {/* Settings Modals */}
    <SecuritySettings open={securityOpen} onClose={() => setSecurityOpen(false)} />
    <NotificationSettings open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    <LanguageSettings open={languageOpen} onClose={() => setLanguageOpen(false)} />
    <AppearanceSettings open={appearanceOpen} onClose={() => setAppearanceOpen(false)} />
    <HelpCenter open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
};
