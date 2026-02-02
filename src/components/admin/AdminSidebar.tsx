import { useState } from "react";
import { 
  LayoutDashboard, 
  FileText, 
  Users, 
  Wallet, 
  TrendingUp, 
  Settings, 
  Zap,
  ChevronDown,
  ChevronRight,
  LogOut,
  Shield
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AdminSection, OrderFilter, UserFilter, SettingsFilter } from "./AdminCommandCenter";

interface AdminSidebarProps {
  activeSection: AdminSection;
  onSectionChange: (section: AdminSection) => void;
  orderFilter: OrderFilter;
  onOrderFilterChange: (filter: OrderFilter) => void;
  userFilter: UserFilter;
  onUserFilterChange: (filter: UserFilter) => void;
  settingsFilter: SettingsFilter;
  onSettingsFilterChange: (filter: SettingsFilter) => void;
}

export const AdminSidebar = ({
  activeSection,
  onSectionChange,
  orderFilter,
  onOrderFilterChange,
  userFilter,
  onUserFilterChange,
  settingsFilter,
  onSettingsFilterChange,
}: AdminSidebarProps) => {
  const { state } = useSidebar();
  const navigate = useNavigate();
  const collapsed = state === "collapsed";
  
  const [ordersOpen, setOrdersOpen] = useState(activeSection === "orders");
  const [usersOpen, setUsersOpen] = useState(activeSection === "users");
  const [financeOpen, setFinanceOpen] = useState(["gateways", "reserves", "profit"].includes(activeSection));
  const [settingsOpen, setSettingsOpen] = useState(activeSection === "settings");

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  const menuItemClass = (isActive: boolean) => cn(
    "w-full justify-start gap-3 px-3 py-2.5 rounded-lg transition-all",
    "text-[hsl(220,10%,70%)] hover:text-[hsl(220,10%,98%)] hover:bg-[hsl(220,15%,12%)]",
    isActive && "bg-[hsl(142,76%,36%)] text-white hover:bg-[hsl(142,76%,32%)] hover:text-white"
  );

  const subMenuItemClass = (isActive: boolean) => cn(
    "w-full justify-start pl-10 py-2 text-sm rounded-lg transition-all",
    "text-[hsl(220,10%,60%)] hover:text-[hsl(220,10%,98%)] hover:bg-[hsl(220,15%,10%)]",
    isActive && "text-[hsl(142,76%,50%)] bg-[hsl(220,15%,10%)]"
  );

  return (
    <Sidebar 
      className={cn(
        "border-r border-[hsl(220,10%,15%)] bg-[hsl(220,20%,8%)]",
        collapsed ? "w-16" : "w-64"
      )}
      collapsible="icon"
    >
      <div className="p-4 border-b border-[hsl(220,10%,15%)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[hsl(142,76%,36%)] to-[hsl(142,76%,26%)] flex items-center justify-center">
            <Shield className="w-5 h-5 text-white" />
          </div>
          {!collapsed && (
            <div>
              <h1 className="font-bold text-[hsl(220,10%,98%)] text-lg">Command</h1>
              <p className="text-xs text-[hsl(220,10%,50%)]">Admin Control</p>
            </div>
          )}
        </div>
      </div>

      <SidebarContent className="p-3">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {/* Overview */}
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => onSectionChange("overview")}
                  className={menuItemClass(activeSection === "overview")}
                >
                  <LayoutDashboard className="w-5 h-5" />
                  {!collapsed && <span>Overview</span>}
                </SidebarMenuButton>
              </SidebarMenuItem>

              {/* Orders */}
              <Collapsible open={ordersOpen} onOpenChange={setOrdersOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      className={menuItemClass(activeSection === "orders")}
                    >
                      <FileText className="w-5 h-5" />
                      {!collapsed && (
                        <>
                          <span className="flex-1 text-left">Orders</span>
                          {ordersOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </>
                      )}
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  {!collapsed && (
                    <CollapsibleContent className="mt-1 space-y-1">
                      {[
                        { label: "All Orders", filter: "all" as OrderFilter },
                        { label: "Pending", filter: "pending" as OrderFilter },
                        { label: "Completed", filter: "completed" as OrderFilter },
                        { label: "Rejected", filter: "rejected" as OrderFilter },
                      ].map((item) => (
                        <SidebarMenuButton
                          key={item.filter}
                          onClick={() => { onSectionChange("orders"); onOrderFilterChange(item.filter); }}
                          className={subMenuItemClass(activeSection === "orders" && orderFilter === item.filter)}
                        >
                          {item.label}
                        </SidebarMenuButton>
                      ))}
                    </CollapsibleContent>
                  )}
                </SidebarMenuItem>
              </Collapsible>

              {/* Users */}
              <Collapsible open={usersOpen} onOpenChange={setUsersOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      className={menuItemClass(activeSection === "users")}
                    >
                      <Users className="w-5 h-5" />
                      {!collapsed && (
                        <>
                          <span className="flex-1 text-left">Users</span>
                          {usersOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </>
                      )}
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  {!collapsed && (
                    <CollapsibleContent className="mt-1 space-y-1">
                      {[
                        { label: "All Users", filter: "all" as UserFilter },
                        { label: "KYC Requests", filter: "kyc" as UserFilter },
                        { label: "Banned Users", filter: "banned" as UserFilter },
                      ].map((item) => (
                        <SidebarMenuButton
                          key={item.filter}
                          onClick={() => { onSectionChange("users"); onUserFilterChange(item.filter); }}
                          className={subMenuItemClass(activeSection === "users" && userFilter === item.filter)}
                        >
                          {item.label}
                        </SidebarMenuButton>
                      ))}
                    </CollapsibleContent>
                  )}
                </SidebarMenuItem>
              </Collapsible>

              {/* Finance */}
              <Collapsible open={financeOpen} onOpenChange={setFinanceOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      className={menuItemClass(["gateways", "reserves", "profit"].includes(activeSection))}
                    >
                      <Wallet className="w-5 h-5" />
                      {!collapsed && (
                        <>
                          <span className="flex-1 text-left">Finance</span>
                          {financeOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </>
                      )}
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  {!collapsed && (
                    <CollapsibleContent className="mt-1 space-y-1">
                      <SidebarMenuButton
                        onClick={() => onSectionChange("gateways")}
                        className={subMenuItemClass(activeSection === "gateways")}
                      >
                        Gateways
                      </SidebarMenuButton>
                      <SidebarMenuButton
                        onClick={() => onSectionChange("reserves")}
                        className={subMenuItemClass(activeSection === "reserves")}
                      >
                        Reserves
                      </SidebarMenuButton>
                      <SidebarMenuButton
                        onClick={() => onSectionChange("profit")}
                        className={subMenuItemClass(activeSection === "profit")}
                      >
                        Profit Log
                      </SidebarMenuButton>
                    </CollapsibleContent>
                  )}
                </SidebarMenuItem>
              </Collapsible>

              {/* Rate Engine */}
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => onSectionChange("rates")}
                  className={menuItemClass(activeSection === "rates")}
                >
                  <TrendingUp className="w-5 h-5" />
                  {!collapsed && <span>Rate Engine</span>}
                </SidebarMenuButton>
              </SidebarMenuItem>

              {/* Site Settings */}
              <Collapsible open={settingsOpen} onOpenChange={setSettingsOpen}>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      className={menuItemClass(activeSection === "settings")}
                    >
                      <Settings className="w-5 h-5" />
                      {!collapsed && (
                        <>
                          <span className="flex-1 text-left">Site Settings</span>
                          {settingsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </>
                      )}
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  {!collapsed && (
                    <CollapsibleContent className="mt-1 space-y-1">
                      {[
                        { label: "Global Notice", filter: "notice" as SettingsFilter },
                        { label: "Maintenance", filter: "maintenance" as SettingsFilter },
                        { label: "FAQs", filter: "faq" as SettingsFilter },
                      ].map((item) => (
                        <SidebarMenuButton
                          key={item.filter}
                          onClick={() => { onSectionChange("settings"); onSettingsFilterChange(item.filter); }}
                          className={subMenuItemClass(activeSection === "settings" && settingsFilter === item.filter)}
                        >
                          {item.label}
                        </SidebarMenuButton>
                      ))}
                    </CollapsibleContent>
                  )}
                </SidebarMenuItem>
              </Collapsible>

              {/* TxID Matcher */}
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => onSectionChange("matcher")}
                  className={menuItemClass(activeSection === "matcher")}
                >
                  <Zap className="w-5 h-5" />
                  {!collapsed && <span>TxID Matcher</span>}
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* Bottom Section */}
      <div className="mt-auto p-3 border-t border-[hsl(220,10%,15%)]">
        <SidebarMenuButton
          onClick={handleLogout}
          className="w-full justify-start gap-3 px-3 py-2.5 rounded-lg text-[hsl(0,84%,55%)] hover:bg-[hsl(0,84%,55%)]/10"
        >
          <LogOut className="w-5 h-5" />
          {!collapsed && <span>Logout</span>}
        </SidebarMenuButton>
      </div>
    </Sidebar>
  );
};
