import { useState, useCallback, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatNumber } from "@/lib/formatNumber";
import { toast } from "sonner";
import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Search,
  Coins,
  RefreshCw,
  ExternalLink,
  History
} from "lucide-react";

interface TokenRequest {
  id: string;
  user_id: string;
  name: string;
  symbol: string;
  total_supply: number;
  market_cap: number;
  owner_reserve_percent: number;
  bot_percent: number;
  logo_url: string | null;
  total_cost: number;
  algorithm_config: Record<string, unknown>;
  status: string;
  admin_notes: string | null;
  created_at: string;
  user_email: string | null;
}

export const TokenRequestsTab = () => {
  const [requests, setRequests] = useState<TokenRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState("");
  const actionInProgressRef = useRef<Set<string>>(new Set());

  const loadRequests = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("token_requests")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setRequests(data as TokenRequest[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const approveRequest = async (request: TokenRequest) => {
    if (actionInProgressRef.current.has(request.id)) return;
    actionInProgressRef.current.add(request.id);
    setProcessingId(request.id);

    try {
      // Call edge function to create the token
      const { data: result, error: fnError } = await supabase.functions.invoke('approve-token-request', {
        body: { requestId: request.id }
      });

      if (fnError) throw fnError;

      if (result?.success) {
        toast.success(`${request.symbol} token approved and listed!`);
        setRequests(prev => 
          prev.map(r => r.id === request.id ? { ...r, status: 'approved' } : r)
        );
      } else {
        throw new Error(result?.error || 'Failed to approve token');
      }
    } catch (error) {
      const appError = error as { message?: string };
      toast.error(appError.message || "Failed to approve");
    } finally {
      actionInProgressRef.current.delete(request.id);
      setProcessingId(null);
    }
  };

  const rejectRequest = async (request: TokenRequest) => {
    if (actionInProgressRef.current.has(request.id)) return;
    actionInProgressRef.current.add(request.id);
    setProcessingId(request.id);

    try {
      const { data, error } = await supabase
        .from("token_requests")
        .update({ 
          status: "rejected",
          admin_notes: "Request rejected by admin"
        })
        .eq("id", request.id)
        .eq("status", "pending")
        .select()
        .single();

      if (!data) {
        toast.warning("Already processed");
        loadRequests();
        return;
      }

      if (!error) {
        toast.success(`Rejected & refunded $${formatNumber(request.total_cost, 0)}`);
        setRequests(prev => 
          prev.map(r => r.id === request.id ? { ...r, status: 'rejected' } : r)
        );
      }
    } catch (error) {
      toast.error("Failed to reject");
    } finally {
      actionInProgressRef.current.delete(request.id);
      setProcessingId(null);
    }
  };

  const pendingRequests = requests.filter(r => r.status === "pending");
  const historyRequests = requests.filter(r => r.status !== "pending");

  const filteredHistory = historyRequests.filter(r =>
    !historySearch ||
    r.name.toLowerCase().includes(historySearch.toLowerCase()) ||
    r.symbol.toLowerCase().includes(historySearch.toLowerCase()) ||
    r.user_email?.toLowerCase().includes(historySearch.toLowerCase())
  );

  const RequestCard = ({ request, showActions = false }: { request: TokenRequest; showActions?: boolean }) => {
    const isPending = request.status === "pending";
    const isApproved = request.status === "approved";
    const marketPrice = request.total_supply > 0 ? request.market_cap / request.total_supply : 0;

    return (
      <div className={`p-3 rounded-lg border transition-all ${
        isPending 
          ? "bg-card border-border" 
          : isApproved 
            ? "bg-success/5 border-success/20" 
            : "bg-destructive/5 border-destructive/20"
      }`}>
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {request.logo_url ? (
              <img src={request.logo_url} alt={request.symbol} className="w-8 h-8 rounded-full object-cover" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                <Coins className="w-4 h-4 text-primary" />
              </div>
            )}
            <div>
              <div className="font-bold text-sm">{request.symbol}</div>
              <div className="text-xs text-muted-foreground">{request.name}</div>
            </div>
          </div>

          {showActions ? (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-success hover:bg-success/10"
                onClick={() => approveRequest(request)}
                disabled={processingId === request.id}
              >
                <CheckCircle2 className="w-4 h-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-destructive hover:bg-destructive/10"
                onClick={() => rejectRequest(request)}
                disabled={processingId === request.id}
              >
                <XCircle className="w-4 h-4" />
              </Button>
            </div>
          ) : (
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              isApproved 
                ? "bg-success/20 text-success" 
                : "bg-destructive/20 text-destructive"
            }`}>
              {isApproved ? "Listed" : "Rejected"}
            </span>
          )}
        </div>

        {/* Details */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <div className="text-muted-foreground">User</div>
          <div className="text-right truncate">{request.user_email || "Unknown"}</div>
          
          <div className="text-muted-foreground">Supply</div>
          <div className="text-right">{formatNumber(request.total_supply)}</div>
          
          <div className="text-muted-foreground">Market Cap</div>
          <div className="text-right text-primary">${formatNumber(request.market_cap)}</div>
          
          <div className="text-muted-foreground">Price</div>
          <div className="text-right">${marketPrice < 0.001 ? marketPrice.toExponential(2) : formatNumber(marketPrice, 6)}</div>
          
          {request.owner_reserve_percent > 0 && (
            <>
              <div className="text-muted-foreground">Owner %</div>
              <div className="text-right text-blue-400">{request.owner_reserve_percent}%</div>
            </>
          )}
          
          {request.bot_percent > 0 && (
            <>
              <div className="text-muted-foreground">Bot %</div>
              <div className="text-right text-purple-400">{request.bot_percent}%</div>
            </>
          )}
        </div>

        {/* Cost & Date */}
        <div className="mt-2 pt-2 border-t border-border flex justify-between text-xs">
          <span className="text-muted-foreground">
            {new Date(request.created_at).toLocaleDateString()}
          </span>
          <span className="font-medium text-success">${formatNumber(request.total_cost)}</span>
        </div>
      </div>
    );
  };

  return (
    <ScrollArea className="flex-1">
      <div className="p-3 space-y-4">
        {/* Refresh Button */}
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={loadRequests}
            disabled={loading}
            className="h-7 px-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {/* Pending Section */}
        {pendingRequests.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Clock className="w-3.5 h-3.5 text-yellow-500" />
              <span className="text-xs font-medium text-muted-foreground">
                PENDING ({pendingRequests.length})
              </span>
            </div>
            <div className="space-y-2">
              {pendingRequests.map((req) => (
                <RequestCard key={req.id} request={req} showActions />
              ))}
            </div>
          </div>
        )}

        {pendingRequests.length === 0 && !loading && (
          <div className="text-center py-8 text-muted-foreground text-sm">
            <Coins className="w-8 h-8 mx-auto mb-2 opacity-30" />
            No pending token requests
          </div>
        )}

        {/* History Section */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <History className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-xs font-medium text-muted-foreground">
              HISTORY ({historyRequests.length})
            </span>
          </div>

          <div className="relative mb-2">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              placeholder="Search token, email..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>

          {filteredHistory.length === 0 ? (
            <div className="text-center py-6 text-xs text-muted-foreground">
              No history found
            </div>
          ) : (
            <div className="space-y-2">
              {filteredHistory.slice(0, 20).map((req) => (
                <RequestCard key={req.id} request={req} />
              ))}
            </div>
          )}
        </div>

        {loading && (
          <div className="text-center py-8 text-muted-foreground text-sm">
            Loading...
          </div>
        )}
      </div>
    </ScrollArea>
  );
};
