import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { 
  Plus, 
  Edit2, 
  Trash2, 
  RefreshCw,
  Smartphone,
  Building2,
  Bitcoin
} from "lucide-react";
import { toast } from "sonner";
import { GatewayFormModal } from "../modals/GatewayFormModal";

interface Gateway {
  id: string;
  name: string;
  gateway_type: string;
  account_number: string | null;
  account_name: string | null;
  is_active: boolean;
  daily_limit: number;
  daily_used: number;
  sort_order: number;
}

export const GatewaysSection = () => {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingGateway, setEditingGateway] = useState<Gateway | null>(null);

  useEffect(() => {
    fetchGateways();
  }, []);

  const fetchGateways = async () => {
    try {
      const { data, error } = await supabase
        .from("payment_gateways")
        .select("*")
        .order("sort_order");

      if (error) throw error;
      setGateways(data || []);
    } catch (error) {
      console.error("Error fetching gateways:", error);
      toast.error("Failed to fetch gateways");
    } finally {
      setLoading(false);
    }
  };

  const toggleActive = async (id: string, currentState: boolean) => {
    try {
      const { error } = await supabase
        .from("payment_gateways")
        .update({ is_active: !currentState, updated_at: new Date().toISOString() })
        .eq("id", id);

      if (error) throw error;
      toast.success(`Gateway ${!currentState ? "activated" : "deactivated"}`);
      fetchGateways();
    } catch (error) {
      console.error("Error toggling gateway:", error);
      toast.error("Failed to update gateway");
    }
  };

  const deleteGateway = async (id: string) => {
    if (!confirm("Are you sure you want to delete this gateway?")) return;

    try {
      const { error } = await supabase
        .from("payment_gateways")
        .delete()
        .eq("id", id);

      if (error) throw error;
      toast.success("Gateway deleted");
      fetchGateways();
    } catch (error) {
      console.error("Error deleting gateway:", error);
      toast.error("Failed to delete gateway");
    }
  };

  const resetDailyUsage = async (id: string) => {
    try {
      const { error } = await supabase
        .from("payment_gateways")
        .update({ daily_used: 0, updated_at: new Date().toISOString() })
        .eq("id", id);

      if (error) throw error;
      toast.success("Daily usage reset");
      fetchGateways();
    } catch (error) {
      console.error("Error resetting usage:", error);
      toast.error("Failed to reset usage");
    }
  };

  const getGatewayIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case "bkash":
      case "nagad":
        return <Smartphone className="w-5 h-5" />;
      case "bank":
        return <Building2 className="w-5 h-5" />;
      case "binance":
      case "crypto":
        return <Bitcoin className="w-5 h-5" />;
      default:
        return <Smartphone className="w-5 h-5" />;
    }
  };

  const getGatewayColor = (type: string) => {
    switch (type.toLowerCase()) {
      case "bkash":
        return "text-pink-500";
      case "nagad":
        return "text-orange-500";
      case "bank":
        return "text-blue-500";
      case "binance":
        return "text-yellow-500";
      default:
        return "text-[hsl(220,10%,50%)]";
    }
  };

  const activeGateways = gateways.filter(g => g.is_active);
  const inactiveGateways = gateways.filter(g => !g.is_active);

  const GatewayCard = ({ gateway }: { gateway: Gateway }) => {
    const usagePercent = gateway.daily_limit > 0 
      ? (gateway.daily_used / gateway.daily_limit) * 100 
      : 0;

    return (
      <div className="p-4 rounded-xl bg-[hsl(220,15%,12%)] border border-[hsl(220,10%,20%)] hover:border-[hsl(220,10%,28%)] transition-all">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg bg-[hsl(220,15%,15%)] flex items-center justify-center ${getGatewayColor(gateway.gateway_type)}`}>
              {getGatewayIcon(gateway.gateway_type)}
            </div>
            <div>
              <h3 className="font-semibold text-[hsl(220,10%,98%)]">{gateway.name}</h3>
              <p className="text-xs text-[hsl(220,10%,50%)]">
                {gateway.account_number} • {gateway.account_name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              checked={gateway.is_active}
              onCheckedChange={() => toggleActive(gateway.id, gateway.is_active)}
            />
          </div>
        </div>

        <div className="space-y-2 mb-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[hsl(220,10%,50%)]">Daily Usage</span>
            <span className="text-[hsl(220,10%,70%)] font-mono">
              ৳{gateway.daily_used.toLocaleString()} / ৳{gateway.daily_limit.toLocaleString()}
            </span>
          </div>
          <Progress 
            value={usagePercent} 
            className="h-2 bg-[hsl(220,15%,15%)]"
          />
          <p className="text-xs text-[hsl(220,10%,50%)]">{usagePercent.toFixed(1)}% used</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => resetDailyUsage(gateway.id)}
            className="flex-1 border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,15%)]"
          >
            <RefreshCw className="w-3 h-3 mr-1" />
            Reset
          </Button>
          <Button
            size="icon"
            variant="outline"
            onClick={() => { setEditingGateway(gateway); setShowForm(true); }}
            className="border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,15%)]"
          >
            <Edit2 className="w-4 h-4" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            onClick={() => deleteGateway(gateway.id)}
            className="border-[hsl(0,84%,55%)]/30 text-[hsl(0,84%,55%)] hover:bg-[hsl(0,84%,55%)]/10"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[hsl(220,10%,98%)]">Payment Gateways</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm mt-1">Manage your payment methods</p>
        </div>
        <Button 
          onClick={() => { setEditingGateway(null); setShowForm(true); }}
          className="bg-[hsl(142,76%,36%)] hover:bg-[hsl(142,76%,32%)]"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Gateway
        </Button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-[hsl(220,10%,50%)]">Loading...</div>
      ) : (
        <div className="space-y-6">
          {/* Active Gateways */}
          <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-[hsl(142,76%,50%)]" />
                <CardTitle className="text-[hsl(220,10%,98%)] text-base">Active ({activeGateways.length})</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {activeGateways.length === 0 ? (
                <p className="text-center py-8 text-[hsl(220,10%,50%)]">No active gateways</p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {activeGateways.map(gateway => (
                    <GatewayCard key={gateway.id} gateway={gateway} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Inactive Gateways */}
          {inactiveGateways.length > 0 && (
            <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-[hsl(0,84%,55%)]" />
                  <CardTitle className="text-[hsl(220,10%,98%)] text-base">Inactive ({inactiveGateways.length})</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  {inactiveGateways.map(gateway => (
                    <GatewayCard key={gateway.id} gateway={gateway} />
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Gateway Form Modal */}
      {showForm && (
        <GatewayFormModal
          gateway={editingGateway}
          onClose={() => { setShowForm(false); setEditingGateway(null); }}
          onSave={() => { setShowForm(false); setEditingGateway(null); fetchGateways(); }}
        />
      )}
    </div>
  );
};
