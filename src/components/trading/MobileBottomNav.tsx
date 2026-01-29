import { Wallet, BarChart2, Gift, Menu, Home } from "lucide-react";

interface MobileBottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onMenuClick: () => void;
  balance?: number;
}

export const MobileBottomNav = ({
  activeTab,
  onTabChange,
  onMenuClick,
  balance = 0
}: MobileBottomNavProps) => {
  
  const handleHomeClick = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onTabChange("home");
  };

  const tabs = [
    { id: "home", label: "Home", icon: Home, onClick: handleHomeClick },
    { id: "wallet", label: "Wallet", icon: Wallet, onClick: () => onTabChange("wallet") },
    { id: "exchange", label: "Trade", icon: BarChart2, onClick: () => onTabChange("exchange") },
    { id: "earn", label: "Earn", icon: Gift, onClick: () => onTabChange("earn") },
    { id: "menu", label: "More", icon: Menu, onClick: onMenuClick },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 lg:hidden">
      {/* Gradient blur background for premium feel */}
      <div className="absolute inset-0 bg-background/95 backdrop-blur-sm border-t border-border/50" />
      
      <div className="relative flex items-center justify-around py-2 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          
          return (
            <button
              key={tab.id}
              onClick={tab.onClick}
              className={`relative flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl transition-all duration-150 ${
                isActive 
                  ? "text-primary" 
                  : "text-muted-foreground hover:text-foreground active:scale-95"
              }`}
            >
              {/* Active indicator pill */}
              {isActive && (
                <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-8 h-1 bg-primary rounded-full" />
              )}
              
              <div className="relative">
                <Icon 
                  className={`w-5 h-5 transition-transform duration-150 ${isActive ? 'scale-105' : ''}`} 
                  strokeWidth={isActive ? 2.5 : 1.8} 
                />
                {/* Notification dot for Earn */}
                {tab.id === "earn" && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-accent rounded-full animate-pulse-soft" />
                )}
              </div>
              
              <span className={`text-[10px] font-medium transition-colors ${
                isActive ? 'text-primary' : ''
              }`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
      
      {/* Safe area padding for iOS */}
      <div className="h-[env(safe-area-inset-bottom)]" />
    </nav>
  );
};
