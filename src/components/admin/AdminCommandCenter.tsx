import { useState } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AdminSidebar } from "./AdminSidebar";
import { OverviewSection } from "./sections/OverviewSection";
import { OrdersSection } from "./sections/OrdersSection";
import { UsersSection } from "./sections/UsersSection";
import { GatewaysSection } from "./sections/GatewaysSection";
import { RatesSection } from "./sections/RatesSection";
import { ReservesSection } from "./sections/ReservesSection";
import { SettingsSection } from "./sections/SettingsSection";
import { TxIdMatcherTab } from "./tabs/TxIdMatcherTab";

export type AdminSection = 
  | "overview" 
  | "orders" 
  | "users" 
  | "gateways" 
  | "reserves" 
  | "profit"
  | "rates" 
  | "settings" 
  | "matcher";

export type OrderFilter = "all" | "pending" | "completed" | "rejected";
export type UserFilter = "all" | "kyc" | "banned";
export type SettingsFilter = "notice" | "maintenance" | "faq";

export const AdminCommandCenter = () => {
  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [userFilter, setUserFilter] = useState<UserFilter>("all");
  const [settingsFilter, setSettingsFilter] = useState<SettingsFilter>("notice");

  const renderSection = () => {
    switch (activeSection) {
      case "overview":
        return <OverviewSection />;
      case "orders":
        return <OrdersSection filter={orderFilter} onFilterChange={setOrderFilter} />;
      case "users":
        return <UsersSection filter={userFilter} onFilterChange={setUserFilter} />;
      case "gateways":
        return <GatewaysSection />;
      case "reserves":
        return <ReservesSection />;
      case "profit":
        return <ReservesSection showProfit />;
      case "rates":
        return <RatesSection />;
      case "settings":
        return <SettingsSection filter={settingsFilter} onFilterChange={setSettingsFilter} />;
      case "matcher":
        return <TxIdMatcherTab />;
      default:
        return <OverviewSection />;
    }
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-[hsl(220,20%,6%)]">
        <AdminSidebar
          activeSection={activeSection}
          onSectionChange={setActiveSection}
          orderFilter={orderFilter}
          onOrderFilterChange={setOrderFilter}
          userFilter={userFilter}
          onUserFilterChange={setUserFilter}
          settingsFilter={settingsFilter}
          onSettingsFilterChange={setSettingsFilter}
        />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto">
            {renderSection()}
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
};
