import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { Save } from "lucide-react";
import { toast } from "sonner";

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

interface GatewayFormModalProps {
  gateway: Gateway | null;
  onClose: () => void;
  onSave: () => void;
}

export const GatewayFormModal = ({ gateway, onClose, onSave }: GatewayFormModalProps) => {
  const [form, setForm] = useState({
    name: "",
    gateway_type: "bkash",
    account_number: "",
    account_name: "",
    daily_limit: 100000,
    is_active: true,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (gateway) {
      setForm({
        name: gateway.name,
        gateway_type: gateway.gateway_type,
        account_number: gateway.account_number || "",
        account_name: gateway.account_name || "",
        daily_limit: gateway.daily_limit,
        is_active: gateway.is_active,
      });
    }
  }, [gateway]);

  const handleSubmit = async () => {
    if (!form.name || !form.gateway_type) {
      toast.error("Please fill in all required fields");
      return;
    }

    setSaving(true);
    try {
      if (gateway) {
        // Update
        const { error } = await supabase
          .from("payment_gateways")
          .update({
            name: form.name,
            gateway_type: form.gateway_type,
            account_number: form.account_number || null,
            account_name: form.account_name || null,
            daily_limit: form.daily_limit,
            is_active: form.is_active,
            updated_at: new Date().toISOString(),
          })
          .eq("id", gateway.id);

        if (error) throw error;
        toast.success("Gateway updated successfully");
      } else {
        // Insert
        const { error } = await supabase
          .from("payment_gateways")
          .insert({
            name: form.name,
            gateway_type: form.gateway_type,
            account_number: form.account_number || null,
            account_name: form.account_name || null,
            daily_limit: form.daily_limit,
            is_active: form.is_active,
          });

        if (error) throw error;
        toast.success("Gateway created successfully");
      }

      onSave();
    } catch (error) {
      console.error("Error saving gateway:", error);
      toast.error("Failed to save gateway");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)] text-[hsl(220,10%,98%)]">
        <DialogHeader>
          <DialogTitle>{gateway ? "Edit Gateway" : "Add Gateway"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label className="text-[hsl(220,10%,70%)]">Gateway Name *</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Bkash Personal"
              className="bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)]"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-[hsl(220,10%,70%)]">Gateway Type *</Label>
            <Select 
              value={form.gateway_type} 
              onValueChange={(value) => setForm(prev => ({ ...prev, gateway_type: value }))}
            >
              <SelectTrigger className="bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)]">
                <SelectItem value="bkash">Bkash</SelectItem>
                <SelectItem value="nagad">Nagad</SelectItem>
                <SelectItem value="bank">Bank</SelectItem>
                <SelectItem value="binance">Binance</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-[hsl(220,10%,70%)]">Account Number</Label>
            <Input
              value={form.account_number}
              onChange={(e) => setForm(prev => ({ ...prev, account_number: e.target.value }))}
              placeholder="e.g. 017XXXXXXXX"
              className="bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)]"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-[hsl(220,10%,70%)]">Account Holder Name</Label>
            <Input
              value={form.account_name}
              onChange={(e) => setForm(prev => ({ ...prev, account_name: e.target.value }))}
              placeholder="e.g. Md. Karim"
              className="bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)]"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-[hsl(220,10%,70%)]">Daily Limit (৳)</Label>
            <Input
              type="number"
              value={form.daily_limit}
              onChange={(e) => setForm(prev => ({ ...prev, daily_limit: parseFloat(e.target.value) || 0 }))}
              className="bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)]"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-[hsl(220,15%,12%)] border border-[hsl(220,10%,20%)]">
            <Label className="text-[hsl(220,10%,98%)]">Active</Label>
            <Switch
              checked={form.is_active}
              onCheckedChange={(checked) => setForm(prev => ({ ...prev, is_active: checked }))}
            />
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              onClick={onClose}
              variant="outline"
              className="flex-1 border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={saving}
              className="flex-1 bg-[hsl(142,76%,36%)] hover:bg-[hsl(142,76%,32%)]"
            >
              <Save className="w-4 h-4 mr-2" />
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
