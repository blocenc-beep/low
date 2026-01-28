import { Wallet, BarChart2, Gift, Menu, Home } from "lucide-react";

interface MobileBottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onWalletClick: () => void;
  onMenuClick: () => void;
  balance?: number;
}

export const MobileBottomNav = ({
  activeTab,
  onTabChange,
  onWalletClick,
  onMenuClick,
  balance = 0
}: MobileBottomNavProps) => {
  
  const handleHomeClick = () => {
    // Scroll to top and switch to exchange tab (main trading view)
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onTabChange("exchange");
  };

  const tabs = [
    { id: "home", label: "Home", icon: Home, onClick: handleHomeClick },
    { id: "wallet", label: "Wallet", icon: Wallet, onClick: onWalletClick },
    { id: "exchange", label: "Exchange", icon: BarChart2, onClick: () => onTabChange("exchange") },
    { id: "earn", label: "Earn", icon: Gift, onClick: () => onTabChange("earn") },
    { id: "menu", label: "Menu", icon: Menu, onClick: onMenuClick },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-[hsl(0,0%,6%)] border-t border-border/50 z-50 lg:hidden">
      <div className="flex items-center justify-around py-2.5 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          // Home is active when on exchange tab (main view)
          const isActive = tab.id === "home" 
            ? activeTab === "exchange" || activeTab === "home"
            : activeTab === tab.id;
          
          return (
            <button
              key={tab.id}
              onClick={tab.onClick}
              className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-lg transition-all min-w-[55px] ${
                isActive 
                  ? "text-primary" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <div className="relative">
                <div className={`p-1.5 rounded-lg ${isActive ? "bg-primary/20" : ""}`}>
                  <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
                </div>
                {tab.id === "earn" && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-[hsl(142,76%,36%)] rounded-full animate-pulse" />
                )}
              </div>
              <span className={`text-[10px] font-medium ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
      
      {/* Safe area padding for iOS */}
      <div className="h-[env(safe-area-inset-bottom)] bg-[hsl(0,0%,6%)]" />
    </nav>
  );
};
