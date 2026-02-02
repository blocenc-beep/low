import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { 
  Megaphone, 
  AlertTriangle, 
  Settings,
  Save,
  Info,
  AlertCircle,
  Siren
} from "lucide-react";
import { toast } from "sonner";
import { SettingsFilter } from "../AdminCommandCenter";
import { cn } from "@/lib/utils";

interface SettingsSectionProps {
  filter: SettingsFilter;
  onFilterChange: (filter: SettingsFilter) => void;
}

interface GlobalNotice {
  enabled: boolean;
  text: string;
  type: "info" | "warning" | "danger";
}

interface MaintenanceMode {
  enabled: boolean;
  message: string;
}

export const SettingsSection = ({ filter }: SettingsSectionProps) => {
  const [notice, setNotice] = useState<GlobalNotice>({ enabled: false, text: "", type: "info" });
  const [maintenance, setMaintenance] = useState<MaintenanceMode>({ enabled: false, message: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from("admin_settings")
        .select("*")
        .in("setting_key", ["global_notice", "maintenance_mode"]);

      if (error) throw error;

      data?.forEach(setting => {
        if (setting.setting_key === "global_notice") {
          setNotice(setting.setting_value as unknown as GlobalNotice);
        } else if (setting.setting_key === "maintenance_mode") {
          setMaintenance(setting.setting_value as unknown as MaintenanceMode);
        }
      });
    } catch (error) {
      console.error("Error fetching settings:", error);
    } finally {
      setLoading(false);
    }
  };

  const saveNotice = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("admin_settings")
        .update({ 
          setting_value: notice as any,
          updated_at: new Date().toISOString()
        })
        .eq("setting_key", "global_notice");

      if (error) throw error;
      toast.success("Notice settings saved");
    } catch (error) {
      console.error("Error saving notice:", error);
      toast.error("Failed to save notice");
    } finally {
      setSaving(false);
    }
  };

  const toggleMaintenance = async () => {
    const newState = !maintenance.enabled;
    try {
      const { error } = await supabase
        .from("admin_settings")
        .update({ 
          setting_value: { ...maintenance, enabled: newState } as any,
          updated_at: new Date().toISOString()
        })
        .eq("setting_key", "maintenance_mode");

      if (error) throw error;
      setMaintenance(prev => ({ ...prev, enabled: newState }));
      toast.success(`Maintenance mode ${newState ? "enabled" : "disabled"}`);
    } catch (error) {
      console.error("Error toggling maintenance:", error);
      toast.error("Failed to toggle maintenance mode");
    }
  };

  const saveMaintenanceMessage = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("admin_settings")
        .update({ 
          setting_value: maintenance as any,
          updated_at: new Date().toISOString()
        })
        .eq("setting_key", "maintenance_mode");

      if (error) throw error;
      toast.success("Maintenance message saved");
    } catch (error) {
      console.error("Error saving maintenance message:", error);
      toast.error("Failed to save message");
    } finally {
      setSaving(false);
    }
  };

  const noticeTypes = [
    { value: "info", label: "Info", icon: Info, color: "text-blue-400 bg-blue-400/20" },
    { value: "warning", label: "Warning", icon: AlertCircle, color: "text-yellow-400 bg-yellow-400/20" },
    { value: "danger", label: "Danger", icon: Siren, color: "text-red-400 bg-red-400/20" },
  ];

  if (loading) {
    return <div className="text-center py-12 text-[hsl(220,10%,50%)]">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[hsl(220,10%,98%)]">Site Settings</h1>
        <p className="text-[hsl(220,10%,50%)] text-sm mt-1">Global site configuration and notices</p>
      </div>

      {filter === "notice" && (
        <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[hsl(45,93%,47%)]/20 flex items-center justify-center">
                <Megaphone className="w-5 h-5 text-[hsl(45,93%,47%)]" />
              </div>
              <div>
                <CardTitle className="text-[hsl(220,10%,98%)]">Global Notice</CardTitle>
                <p className="text-xs text-[hsl(220,10%,50%)] mt-0.5">Display a marquee notice on the home page</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Enable Toggle */}
            <div className="flex items-center justify-between p-4 rounded-lg bg-[hsl(220,15%,12%)] border border-[hsl(220,10%,20%)]">
              <div>
                <Label className="text-[hsl(220,10%,98%)]">Enable Notice</Label>
                <p className="text-xs text-[hsl(220,10%,50%)] mt-0.5">Show notice on user's home page</p>
              </div>
              <Switch
                checked={notice.enabled}
                onCheckedChange={(checked) => setNotice(prev => ({ ...prev, enabled: checked }))}
              />
            </div>

            {/* Notice Type */}
            <div className="space-y-2">
              <Label className="text-[hsl(220,10%,70%)]">Notice Type</Label>
              <div className="flex gap-2">
                {noticeTypes.map(type => (
                  <button
                    key={type.value}
                    onClick={() => setNotice(prev => ({ ...prev, type: type.value as GlobalNotice["type"] }))}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border transition-all",
                      notice.type === type.value
                        ? `${type.color} border-current`
                        : "border-[hsl(220,10%,20%)] text-[hsl(220,10%,50%)] hover:border-[hsl(220,10%,30%)]"
                    )}
                  >
                    <type.icon className="w-4 h-4" />
                    <span className="text-sm font-medium">{type.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Notice Text */}
            <div className="space-y-2">
              <Label className="text-[hsl(220,10%,70%)]">Notice Message</Label>
              <Textarea
                value={notice.text}
                onChange={(e) => setNotice(prev => ({ ...prev, text: e.target.value }))}
                placeholder="Enter your notice message here..."
                className="bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)] text-[hsl(220,10%,98%)] min-h-[100px]"
              />
            </div>

            {/* Preview */}
            {notice.text && (
              <div className="space-y-2">
                <Label className="text-[hsl(220,10%,70%)]">Preview</Label>
                <div className={cn(
                  "p-4 rounded-lg border",
                  notice.type === "info" && "bg-blue-500/10 border-blue-500/30 text-blue-400",
                  notice.type === "warning" && "bg-yellow-500/10 border-yellow-500/30 text-yellow-400",
                  notice.type === "danger" && "bg-red-500/10 border-red-500/30 text-red-400"
                )}>
                  <p className="text-sm">{notice.text}</p>
                </div>
              </div>
            )}

            <Button 
              onClick={saveNotice} 
              disabled={saving}
              className="w-full bg-[hsl(142,76%,36%)] hover:bg-[hsl(142,76%,32%)]"
            >
              <Save className="w-4 h-4 mr-2" />
              {saving ? "Saving..." : "Save & Broadcast"}
            </Button>
          </CardContent>
        </Card>
      )}

      {filter === "maintenance" && (
        <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[hsl(0,84%,55%)]/20 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-[hsl(0,84%,55%)]" />
              </div>
              <div>
                <CardTitle className="text-[hsl(220,10%,98%)]">Maintenance Mode</CardTitle>
                <p className="text-xs text-[hsl(220,10%,50%)] mt-0.5">Take the site offline for maintenance</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Big Toggle */}
            <div className="flex flex-col items-center justify-center py-8">
              <button
                onClick={toggleMaintenance}
                className={cn(
                  "w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300",
                  maintenance.enabled
                    ? "bg-[hsl(0,84%,55%)] shadow-lg shadow-[hsl(0,84%,55%)]/30"
                    : "bg-[hsl(220,15%,15%)] border-4 border-[hsl(220,10%,25%)]"
                )}
              >
                <span className={cn(
                  "text-2xl font-bold",
                  maintenance.enabled ? "text-white" : "text-[hsl(220,10%,50%)]"
                )}>
                  {maintenance.enabled ? "ON" : "OFF"}
                </span>
              </button>
              <p className="mt-4 text-sm text-[hsl(220,10%,50%)]">
                {maintenance.enabled 
                  ? "Site is in maintenance mode" 
                  : "Click to enable maintenance mode"
                }
              </p>
            </div>

            {/* Warning */}
            <div className="p-4 rounded-lg bg-[hsl(0,84%,55%)]/10 border border-[hsl(0,84%,55%)]/30">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[hsl(0,84%,55%)] flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-[hsl(0,84%,55%)]">Warning</p>
                  <ul className="mt-2 text-xs text-[hsl(220,10%,60%)] space-y-1">
                    <li>• All users will see a maintenance page</li>
                    <li>• All transactions will be blocked</li>
                    <li>• Only admins can access the site</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Custom Message */}
            <div className="space-y-2">
              <Label className="text-[hsl(220,10%,70%)]">Custom Message</Label>
              <Textarea
                value={maintenance.message}
                onChange={(e) => setMaintenance(prev => ({ ...prev, message: e.target.value }))}
                placeholder="System maintenance in progress. Please check back soon."
                className="bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)] text-[hsl(220,10%,98%)]"
              />
              <Button 
                onClick={saveMaintenanceMessage}
                disabled={saving}
                variant="outline"
                className="border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]"
              >
                <Save className="w-4 h-4 mr-2" />
                Save Message
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {filter === "faq" && (
        <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[hsl(142,76%,36%)]/20 flex items-center justify-center">
                <Settings className="w-5 h-5 text-[hsl(142,76%,50%)]" />
              </div>
              <div>
                <CardTitle className="text-[hsl(220,10%,98%)]">FAQs Management</CardTitle>
                <p className="text-xs text-[hsl(220,10%,50%)] mt-0.5">Manage frequently asked questions</p>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-center py-8 text-[hsl(220,10%,50%)]">
              FAQ management coming soon...
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
