import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Bell, MessageCircle, TrendingUp, Gift, Users, Volume2 } from "lucide-react";
import { toast } from "sonner";

interface NotificationSettingsProps {
  open: boolean;
  onClose: () => void;
}

interface NotificationPrefs {
  pushEnabled: boolean;
  soundEnabled: boolean;
  tradeAlerts: boolean;
  priceAlerts: boolean;
  messageNotifications: boolean;
  giftNotifications: boolean;
  friendRequests: boolean;
}

export const NotificationSettings = ({ open, onClose }: NotificationSettingsProps) => {
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => {
    const saved = localStorage.getItem('notification-prefs');
    return saved ? JSON.parse(saved) : {
      pushEnabled: true,
      soundEnabled: true,
      tradeAlerts: true,
      priceAlerts: true,
      messageNotifications: true,
      giftNotifications: true,
      friendRequests: true
    };
  });

  const updatePref = (key: keyof NotificationPrefs, value: boolean) => {
    const newPrefs = { ...prefs, [key]: value };
    setPrefs(newPrefs);
    localStorage.setItem('notification-prefs', JSON.stringify(newPrefs));
    toast.success("Setting updated");
  };

  const notificationItems = [
    {
      key: 'pushEnabled' as const,
      icon: Bell,
      label: "Push Notifications",
      description: "Receive push notifications"
    },
    {
      key: 'soundEnabled' as const,
      icon: Volume2,
      label: "Sound",
      description: "Play sound for notifications"
    },
    {
      key: 'tradeAlerts' as const,
      icon: TrendingUp,
      label: "Trade Alerts",
      description: "Order fills & trade updates"
    },
    {
      key: 'priceAlerts' as const,
      icon: TrendingUp,
      label: "Price Alerts",
      description: "Token price changes"
    },
    {
      key: 'messageNotifications' as const,
      icon: MessageCircle,
      label: "Messages",
      description: "New message notifications"
    },
    {
      key: 'giftNotifications' as const,
      icon: Gift,
      label: "Gifts",
      description: "Gift received notifications"
    },
    {
      key: 'friendRequests' as const,
      icon: Users,
      label: "Friend Requests",
      description: "New friend request alerts"
    }
  ];

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="bottom" className="h-[75vh] rounded-t-3xl">
        <SheetHeader className="pb-4 border-b border-border">
          <SheetTitle className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary" />
            Notifications
          </SheetTitle>
        </SheetHeader>

        <div className="py-4 space-y-2 overflow-y-auto max-h-[calc(75vh-100px)]">
          {notificationItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.key}
                className="flex items-center justify-between p-4 rounded-xl hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-muted">
                    <Icon className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  </div>
                </div>
                <Switch
                  checked={prefs[item.key]}
                  onCheckedChange={(checked) => updatePref(item.key, checked)}
                />
              </div>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
};
