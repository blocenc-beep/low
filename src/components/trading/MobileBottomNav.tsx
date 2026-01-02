import { useState } from "react";
import { Wallet, BarChart2, Gift, Menu, X } from "lucide-react";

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
  const tabs = [
    { id: "wallet", label: "Wallet", icon: Wallet, onClick: onWalletClick },
    { id: "exchange", label: "Exchange", icon: BarChart2, onClick: () => onTabChange("exchange") },
    { id: "earn", label: "Earn", icon: Gift, onClick: () => onTabChange("earn") },
    { id: "menu", label: "Menu", icon: Menu, onClick: onMenuClick },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-card border-t border-border z-50 lg:hidden">
      <div className="flex items-center justify-around py-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          
          return (
            <button
              key={tab.id}
              onClick={tab.onClick}
              className={`flex flex-col items-center gap-1 px-4 py-1 transition-all ${
                isActive 
                  ? "text-primary" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {tab.id === "earn" && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-success rounded-full" />
                )}
              </div>
              <span className={`text-xs font-medium ${isActive ? "text-primary" : ""}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
