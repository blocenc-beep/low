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
    <nav className="fixed bottom-0 left-0 right-0 bg-background border-t border-border z-50 lg:hidden">
      <div className="flex items-center justify-around py-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === "home" 
            ? activeTab === "exchange" || activeTab === "home"
            : activeTab === tab.id;
          
          return (
            <button
              key={tab.id}
              onClick={tab.onClick}
              className={`flex flex-col items-center gap-0.5 py-1 transition-colors ${
                isActive 
                  ? "text-primary" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 1.5} />
                {tab.id === "earn" && (
                  <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-primary rounded-full" />
                )}
              </div>
              <span className="text-[10px] font-medium">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
