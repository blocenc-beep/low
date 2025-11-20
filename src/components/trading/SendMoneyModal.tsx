import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Send } from "lucide-react";

export const SendMoneyModal = ({ userId, open, setOpen }: { userId: string; open: boolean; setOpen: (open: boolean) => void }) => {
  const [users, setUsers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      loadUsers();
    }
  }, [open]);

  const loadUsers = async () => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .neq("id", userId)
      .order("created_at", { ascending: false });

    if (data) {
      setUsers(data);
    }
  };

  const filteredUsers = users.filter((user) =>
    user.email.toLowerCase().includes(search.toLowerCase()) ||
    user.id.toLowerCase().includes(search.toLowerCase())
  );

  const handleSend = async () => {
    if (!selectedUser || !amount) {
      toast.error("Please select a user and enter amount");
      return;
    }

    const sendAmount = parseFloat(amount);
    if (sendAmount <= 0) {
      toast.error("Invalid amount");
      return;
    }

    setLoading(true);

    try {
      // Check sender balance
      const { data: senderProfile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();

      if (!senderProfile || parseFloat(String(senderProfile.balance)) < sendAmount) {
        toast.error("Insufficient balance");
        setLoading(false);
        return;
      }

      // Get receiver balance
      const { data: receiverProfile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", selectedUser.id)
        .single();

      if (!receiverProfile) {
        toast.error("Receiver not found");
        setLoading(false);
        return;
      }

      // Update both balances
      await supabase
        .from("profiles")
        .update({ balance: parseFloat(String(senderProfile.balance)) - sendAmount })
        .eq("id", userId);

      await supabase
        .from("profiles")
        .update({ balance: parseFloat(String(receiverProfile.balance)) + sendAmount })
        .eq("id", selectedUser.id);

      toast.success(`Sent $${sendAmount} to ${selectedUser.email}`);
      setOpen(false);
      setAmount("");
      setSearch("");
      setSelectedUser(null);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send Money</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div>
            <label className="text-sm font-medium mb-2 block">Search User</label>
            <Input
              placeholder="Email or User ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && filteredUsers.length > 0 && (
              <div className="mt-2 max-h-40 overflow-y-auto border border-border rounded">
                {filteredUsers.slice(0, 5).map((user) => (
                  <button
                    key={user.id}
                    onClick={() => {
                      setSelectedUser(user);
                      setSearch(user.email);
                    }}
                    className="w-full p-2 text-left text-sm hover:bg-secondary/50 transition-colors"
                  >
                    <div className="font-medium">{user.email}</div>
                    <div className="text-xs text-muted-foreground">ID: {user.id.slice(0, 8)}...</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          {selectedUser && (
            <div className="p-2 bg-secondary/50 rounded">
              <div className="text-sm font-medium">Sending to:</div>
              <div className="text-xs text-muted-foreground">{selectedUser.email}</div>
            </div>
          )}
          <div>
            <label className="text-sm font-medium mb-2 block">Amount (USD)</label>
            <Input
              type="number"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <Button onClick={handleSend} disabled={loading || !selectedUser} className="w-full">
            <Send className="h-4 w-4 mr-2" />
            {loading ? "Sending..." : "Send Money"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
