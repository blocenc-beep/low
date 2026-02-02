import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { 
  Search, 
  Check, 
  X, 
  Copy, 
  Eye,
  ChevronLeft,
  ChevronRight,
  Filter
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { OrderFilter } from "../AdminCommandCenter";
import { UserProfileModal } from "../modals/UserProfileModal";

interface DepositRequest {
  id: string;
  user_id: string;
  amount: number;
  wallet_address: string;
  transaction_id: string | null;
  network: string;
  status: string;
  created_at: string;
  user_email?: string;
}

interface OrdersSectionProps {
  filter: OrderFilter;
  onFilterChange: (filter: OrderFilter) => void;
}

export const OrdersSection = ({ filter, onFilterChange }: OrdersSectionProps) => {
  const [orders, setOrders] = useState<DepositRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const pageSize = 20;

  useEffect(() => {
    fetchOrders();
  }, [filter, page, search]);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("deposit_requests")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (filter === "pending") {
        query = query.eq("status", "pending");
      } else if (filter === "completed") {
        query = query.eq("status", "approved");
      } else if (filter === "rejected") {
        query = query.eq("status", "rejected");
      }

      if (search) {
        query = query.or(`transaction_id.ilike.%${search}%,wallet_address.ilike.%${search}%`);
      }

      const { data, count, error } = await query;

      if (error) throw error;

      // Fetch user emails
      const userIds = [...new Set(data?.map(d => d.user_id) || [])];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, email")
        .in("id", userIds);

      const emailMap = new Map(profiles?.map(p => [p.id, p.email]) || []);

      const enrichedOrders = data?.map(order => ({
        ...order,
        user_email: emailMap.get(order.user_id) || "Unknown",
      })) || [];

      setOrders(enrichedOrders);
      setTotalCount(count || 0);
    } catch (error) {
      console.error("Error fetching orders:", error);
      toast.error("Failed to fetch orders");
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id: string, userId: string, amount: number) => {
    try {
      // Update deposit status
      const { error: updateError } = await supabase
        .from("deposit_requests")
        .update({ status: "approved", confirmed_at: new Date().toISOString() })
        .eq("id", id);

      if (updateError) throw updateError;

      // Add balance to user
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();

      await supabase
        .from("profiles")
        .update({ balance: (profile?.balance || 0) + amount })
        .eq("id", userId);

      // Create notification
      await supabase.from("notifications").insert({
        user_id: userId,
        type: "deposit_approved",
        title: "Deposit Approved",
        message: `Your deposit of ৳${amount.toLocaleString()} has been approved.`,
      });

      toast.success("Order approved");
      fetchOrders();
    } catch (error) {
      console.error("Error approving order:", error);
      toast.error("Failed to approve order");
    }
  };

  const handleReject = async (id: string, userId: string) => {
    try {
      const { error } = await supabase
        .from("deposit_requests")
        .update({ status: "rejected" })
        .eq("id", id);

      if (error) throw error;

      await supabase.from("notifications").insert({
        user_id: userId,
        type: "deposit_rejected",
        title: "Deposit Rejected",
        message: "Your deposit request has been rejected. Please contact support.",
      });

      toast.success("Order rejected");
      fetchOrders();
    } catch (error) {
      console.error("Error rejecting order:", error);
      toast.error("Failed to reject order");
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      pending: "bg-[hsl(45,93%,47%)]/20 text-[hsl(45,93%,47%)] border-[hsl(45,93%,47%)]/30",
      approved: "bg-[hsl(142,76%,36%)]/20 text-[hsl(142,76%,50%)] border-[hsl(142,76%,36%)]/30",
      rejected: "bg-[hsl(0,84%,55%)]/20 text-[hsl(0,84%,55%)] border-[hsl(0,84%,55%)]/30",
    };
    return styles[status as keyof typeof styles] || styles.pending;
  };

  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[hsl(220,10%,98%)]">Order Management</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm mt-1">
            {filter === "all" ? "All orders" : `${filter.charAt(0).toUpperCase() + filter.slice(1)} orders`} • {totalCount} total
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,50%)]" />
          <Input
            placeholder="Search by TxID or wallet..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)] text-[hsl(220,10%,98%)] placeholder:text-[hsl(220,10%,40%)]"
          />
        </div>
        <div className="flex gap-2">
          {(["all", "pending", "completed", "rejected"] as OrderFilter[]).map((f) => (
            <Button
              key={f}
              variant={filter === f ? "default" : "outline"}
              size="sm"
              onClick={() => onFilterChange(f)}
              className={filter === f 
                ? "bg-[hsl(142,76%,36%)] hover:bg-[hsl(142,76%,32%)]" 
                : "border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,12%)]"
              }
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </Button>
          ))}
        </div>
      </div>

      {/* Table */}
      <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[hsl(220,10%,18%)]">
                <th className="text-left p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Date</th>
                <th className="text-left p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">User</th>
                <th className="text-left p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Network</th>
                <th className="text-right p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Amount</th>
                <th className="text-left p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">TxID</th>
                <th className="text-center p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Status</th>
                <th className="text-center p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-[hsl(220,10%,50%)]">Loading...</td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-[hsl(220,10%,50%)]">No orders found</td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="border-b border-[hsl(220,10%,15%)] hover:bg-[hsl(220,15%,12%)] transition-colors">
                    <td className="p-4 text-sm text-[hsl(220,10%,70%)] font-mono">
                      {format(new Date(order.created_at), "MMM dd, HH:mm")}
                    </td>
                    <td className="p-4">
                      <button
                        onClick={() => setSelectedUserId(order.user_id)}
                        className="text-sm text-[hsl(220,10%,98%)] hover:text-[hsl(142,76%,50%)] transition-colors"
                      >
                        {order.user_email}
                      </button>
                    </td>
                    <td className="p-4">
                      <Badge variant="outline" className="border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]">
                        {order.network}
                      </Badge>
                    </td>
                    <td className="p-4 text-right text-sm font-semibold text-[hsl(142,76%,50%)] font-mono">
                      ৳{order.amount.toLocaleString()}
                    </td>
                    <td className="p-4">
                      {order.transaction_id ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-[hsl(220,10%,70%)] truncate max-w-[120px]">
                            {order.transaction_id}
                          </span>
                          <button
                            onClick={() => copyToClipboard(order.transaction_id!)}
                            className="p-1 hover:bg-[hsl(220,15%,15%)] rounded"
                          >
                            <Copy className="w-3 h-3 text-[hsl(220,10%,50%)]" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[hsl(220,10%,40%)]">N/A</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      <Badge className={getStatusBadge(order.status)}>
                        {order.status}
                      </Badge>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-center gap-2">
                        {order.status === "pending" && (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleApprove(order.id, order.user_id, order.amount)}
                              className="h-8 w-8 text-[hsl(142,76%,50%)] hover:bg-[hsl(142,76%,36%)]/20"
                            >
                              <Check className="w-4 h-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleReject(order.id, order.user_id)}
                              className="h-8 w-8 text-[hsl(0,84%,55%)] hover:bg-[hsl(0,84%,55%)]/20"
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setSelectedUserId(order.user_id)}
                          className="h-8 w-8 text-[hsl(220,10%,50%)] hover:bg-[hsl(220,15%,15%)]"
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-[hsl(220,10%,18%)]">
            <p className="text-sm text-[hsl(220,10%,50%)]">
              Showing {page * pageSize + 1} - {Math.min((page + 1) * pageSize, totalCount)} of {totalCount}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage(p => p - 1)}
                className="border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-sm text-[hsl(220,10%,70%)]">
                Page {page + 1} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages - 1}
                onClick={() => setPage(p => p + 1)}
                className="border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* User Profile Modal */}
      {selectedUserId && (
        <UserProfileModal
          userId={selectedUserId}
          onClose={() => setSelectedUserId(null)}
        />
      )}
    </div>
  );
};
