import { X, User, Settings, HelpCircle, LogOut, PlusCircle, Send, History, Shield, MessageCircle, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useState, useEffect } from "react";

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
  onLogout: () => void;
  onCreateToken: () => void;
  onSendMoney: () => void;
  onOpenProfile: () => void;
  onTokenAdmin?: () => void;
  isLoggedIn: boolean;
  hasOwnedTokens?: boolean;
}

export const MobileMenu = ({
  open,
  onClose,
  onLogout,
  onCreateToken,
  onSendMoney,
  onOpenProfile,
  onTokenAdmin,
  isLoggedIn,
  hasOwnedTokens = false
}: MobileMenuProps) => {
  const [chatEnabled, setChatEnabled] = useState(() => {
    return localStorage.getItem('chat-enabled') !== 'false';
  });

  const handleChatToggle = (enabled: boolean) => {
    setChatEnabled(enabled);
    localStorage.setItem('chat-enabled', enabled ? 'true' : 'false');
    // Emit custom event to notify ChatBubble
    window.dispatchEvent(new CustomEvent('chat-toggle', { detail: enabled }));
  };

  if (!open) return null;

  const menuItems = [
    { icon: User, label: "Profile", onClick: onOpenProfile, auth: true, show: true },
    { icon: PlusCircle, label: "Create Token", onClick: onCreateToken, auth: true, show: true },
    { icon: Send, label: "Send Money", onClick: onSendMoney, auth: true, show: true },
    { icon: Wrench, label: "Token Admin", onClick: onTokenAdmin, auth: true, show: hasOwnedTokens },
    { icon: History, label: "Trade History", onClick: () => {}, auth: true, show: true },
    { icon: Shield, label: "Security", onClick: () => {}, auth: true, show: true },
    { icon: Settings, label: "Settings", onClick: () => {}, auth: false, show: true },
    { icon: HelpCircle, label: "Help Center", onClick: () => {}, auth: false, show: true },
  ];

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Menu Panel */}
      <div className="absolute right-0 top-0 bottom-0 w-72 bg-card border-l border-border animate-slide-in-right">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-lg font-semibold">Menu</h2>
          <button 
            onClick={onClose}
            aria-label="Close menu"
            className="p-2 hover:bg-secondary rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-2 space-y-1">
          {menuItems.map((item) => {
            if (item.auth && !isLoggedIn) return null;
            if (!item.show) return null;
            
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => {
                  item.onClick();
                  onClose();
                }}
                aria-label={item.label}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-foreground hover:bg-secondary/80 transition-colors"
              >
                <Icon className="w-5 h-5 text-muted-foreground" />
                <span className="text-sm font-medium">{item.label}</span>
              </button>
            );
          })}

          {/* Chat Toggle */}
          <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-secondary/30">
            <div className="flex items-center gap-3">
              <MessageCircle className="w-5 h-5 text-muted-foreground" />
              <span className="text-sm font-medium">Chat</span>
            </div>
            <Switch 
              checked={chatEnabled} 
              onCheckedChange={handleChatToggle}
              aria-label="Toggle chat"
            />
          </div>
        </div>

        {isLoggedIn && (
          <div className="absolute bottom-20 left-0 right-0 p-4">
            <Button 
              variant="outline" 
              className="w-full gap-2 text-danger border-danger/30 hover:bg-danger/10"
              onClick={() => {
                onLogout();
                onClose();
              }}
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </Button>
          </div>
        )}

        {!isLoggedIn && (
          <div className="absolute bottom-20 left-0 right-0 p-4">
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
  );
};