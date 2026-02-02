import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { 
  Search, 
  Edit2, 
  Save, 
  X, 
  User, 
  Mail, 
  Wallet, 
  Star,
  Shield,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Coins,
  TrendingUp,
  Copy,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink
} from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface UserProfile {
  id: string;
  email: string;
  balance: number;
  xp: number;
  level: number;
  referral_code: string | null;
  total_referrals: number;
  referral_earnings: number;
  created_at: string;
  avatar_url: string | null;
  is_restricted?: boolean;
  restriction_reason?: string;
  holdings?: UserHolding[];
  trade_count?: number;
  wallet_addresses?: WalletAddress[];
  deposit_requests?: DepositRequest[];
  withdraw_requests?: WithdrawRequest[];
}

interface UserHolding {
  token_id: string;
  amount: number;
  symbol: string;
  current_price: number | null;
}

interface WalletAddress {
  address: string;
  network: string;
  type: 'deposit' | 'withdraw';
  last_used: string;
}

interface DepositRequest {
  id: string;
  amount: number;
  network: string;
  status: string;
  transaction_id: string | null;
  wallet_address: string;
  created_at: string;
  admin_notes: string | null;
}

interface WithdrawRequest {
  id: string;
  amount: number;
  network: string;
  status: string;
  wallet_address: string;
  created_at: string;
  admin_notes: string | null;
}

export const UsersTab = () => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState<Partial<UserProfile>>({});
  const [saving, setSaving] = useState(false);
  const PAGE_SIZE = 20;

  useEffect(() => {
    loadUsers();
  }, [page, search]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("profiles")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (search.trim()) {
        query = query.or(`email.ilike.%${search}%,referral_code.ilike.%${search}%`);
      }

      const { data, count, error } = await query;

      if (error) {
        console.error("Error loading profiles:", error);
        throw error;
      }

      // Don't check restrictions separately - it can fail silently
      // Just set users directly first
      const usersData = (data || []).map(user => ({
        ...user,
        is_restricted: false,
        restriction_reason: null
      }));

      setUsers(usersData);
      setTotalCount(count || 0);

      // Try to load restrictions separately (don't block if fails)
      try {
        const userIds = (data || []).map(u => u.id);
        if (userIds.length > 0) {
          const { data: restrictions } = await supabase
            .from("user_restrictions")
            .select("user_id, restriction_type, reason")
            .in("user_id", userIds)
            .eq("is_active", true);

          if (restrictions && restrictions.length > 0) {
            const restrictionMap = new Map(restrictions.map(r => [r.user_id, r]));
            setUsers(prev => prev.map(user => ({
              ...user,
              is_restricted: restrictionMap.has(user.id),
              restriction_reason: restrictionMap.get(user.id)?.reason || null
            })));
          }
        }
      } catch (restrictionError) {
        console.warn("Could not load restrictions:", restrictionError);
      }
    } catch (error) {
      console.error("Error loading users:", error);
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  const openUserDetail = async (user: UserProfile) => {
    // Load additional data for user
    const [holdingsResult, tradesResult, depositsResult, withdrawsResult, depositRequestsResult, withdrawRequestsResult] = await Promise.all([
      supabase
        .from("holdings")
        .select(`
          token_id,
          amount,
          token:tokens(symbol, current_price)
        `)
        .eq("user_id", user.id)
        .gt("amount", 0),
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase
        .from("deposit_requests")
        .select("wallet_address, network, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("withdraw_requests")
        .select("wallet_address, network, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10),
      // Full deposit requests with all fields
      supabase
        .from("deposit_requests")
        .select("id, amount, network, status, transaction_id, wallet_address, created_at, admin_notes")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      // Full withdraw requests with all fields
      supabase
        .from("withdraw_requests")
        .select("id, amount, network, status, wallet_address, created_at, admin_notes")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20)
    ]);

    const holdings: UserHolding[] = (holdingsResult.data || []).map((h: any) => ({
      token_id: h.token_id,
      amount: h.amount,
      symbol: h.token?.symbol || 'Unknown',
      current_price: h.token?.current_price || null
    }));

    // Collect unique wallet addresses
    const walletMap = new Map<string, WalletAddress>();
    
    (depositsResult.data || []).forEach((d: any) => {
      if (d.wallet_address) {
        const key = `${d.wallet_address}-${d.network}`;
        if (!walletMap.has(key)) {
          walletMap.set(key, {
            address: d.wallet_address,
            network: d.network || 'Unknown',
            type: 'deposit',
            last_used: d.created_at
          });
        }
      }
    });

    (withdrawsResult.data || []).forEach((w: any) => {
      if (w.wallet_address) {
        const key = `${w.wallet_address}-${w.network}`;
        if (!walletMap.has(key)) {
          walletMap.set(key, {
            address: w.wallet_address,
            network: w.network || 'Unknown',
            type: 'withdraw',
            last_used: w.created_at
          });
        }
      }
    });

    setSelectedUser({
      ...user,
      holdings,
      trade_count: tradesResult.count || 0,
      wallet_addresses: Array.from(walletMap.values()),
      deposit_requests: (depositRequestsResult.data || []) as DepositRequest[],
      withdraw_requests: (withdrawRequestsResult.data || []) as WithdrawRequest[]
    });
    setEditData({
      email: user.email,
      balance: user.balance,
      xp: user.xp,
      level: user.level,
    });
    setEditMode(false);
  };

  // Approve/Reject deposit request
  const handleDepositAction = async (requestId: string, action: 'approve' | 'reject') => {
    try {
      // Get request details
      const { data: request } = await supabase
        .from("deposit_requests")
        .select("*")
        .eq("id", requestId)
        .single();
      
      if (!request) throw new Error("Request not found");
      
      if (action === 'approve') {
        // Update user balance
        const { data: profile } = await supabase
          .from("profiles")
          .select("balance")
          .eq("id", request.user_id)
          .single();
        
        const newBalance = (profile?.balance || 0) + request.amount;
        
        await supabase
          .from("profiles")
          .update({ balance: newBalance })
          .eq("id", request.user_id);
        
        // Update request status
        await supabase
          .from("deposit_requests")
          .update({ 
            status: 'approved',
            confirmed_at: new Date().toISOString()
          })
          .eq("id", requestId);
        
        toast.success(`Deposit of $${request.amount} approved!`);
      } else {
        await supabase
          .from("deposit_requests")
          .update({ 
            status: 'rejected',
            confirmed_at: new Date().toISOString()
          })
          .eq("id", requestId);
        
        toast.success("Deposit rejected");
      }
      
      // Refresh user data
      if (selectedUser) {
        openUserDetail(selectedUser);
        loadUsers();
      }
    } catch (error) {
      console.error("Error handling deposit:", error);
      toast.error("Failed to process deposit");
    }
  };

  // Approve/Reject withdraw request
  const handleWithdrawAction = async (requestId: string, action: 'approve' | 'reject') => {
    try {
      const { data: request } = await supabase
        .from("withdraw_requests")
        .select("*")
        .eq("id", requestId)
        .single();
      
      if (!request) throw new Error("Request not found");
      
      if (action === 'approve') {
        // Just update status, balance was already deducted when request was created
        await supabase
          .from("withdraw_requests")
          .update({ 
            status: 'approved',
            processed_at: new Date().toISOString()
          })
          .eq("id", requestId);
        
        toast.success("Withdrawal approved!");
      } else {
        // Refund the user's balance
        const { data: profile } = await supabase
          .from("profiles")
          .select("balance")
          .eq("id", request.user_id)
          .single();
        
        const newBalance = (profile?.balance || 0) + request.amount;
        
        await supabase
          .from("profiles")
          .update({ balance: newBalance })
          .eq("id", request.user_id);
        
        await supabase
          .from("withdraw_requests")
          .update({ 
            status: 'rejected',
            processed_at: new Date().toISOString()
          })
          .eq("id", requestId);
        
        toast.success("Withdrawal rejected & refunded");
      }
      
      // Refresh user data
      if (selectedUser) {
        openUserDetail(selectedUser);
        loadUsers();
      }
    } catch (error) {
      console.error("Error handling withdrawal:", error);
      toast.error("Failed to process withdrawal");
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return (
          <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-500">
            <Clock className="w-3 h-3" /> Pending
          </span>
        );
      case 'approved':
        return (
          <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-success/20 text-success">
            <CheckCircle2 className="w-3 h-3" /> Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-destructive/20 text-destructive">
            <XCircle className="w-3 h-3" /> Rejected
          </span>
        );
      default:
        return (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
            {status}
          </span>
        );
    }
  };

  const handleSave = async () => {
    if (!selectedUser) return;
    setSaving(true);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          email: editData.email,
          balance: editData.balance,
          xp: editData.xp,
          level: editData.level,
        })
        .eq("id", selectedUser.id);

      if (error) throw error;

      toast.success("User updated successfully");
      setEditMode(false);
      loadUsers();
      
      // Update selected user
      setSelectedUser({
        ...selectedUser,
        ...editData
      } as UserProfile);
    } catch (error) {
      console.error("Error updating user:", error);
      toast.error("Failed to update user");
    } finally {
      setSaving(false);
    }
  };

  const toggleRestriction = async (userId: string, currentlyRestricted: boolean) => {
    try {
      if (currentlyRestricted) {
        // Remove restriction
        await supabase
          .from("user_restrictions")
          .update({ is_active: false })
          .eq("user_id", userId);
        toast.success("User restriction removed");
      } else {
        // Add restriction
        const adminId = (await supabase.auth.getUser()).data.user?.id;
        await supabase
          .from("user_restrictions")
          .insert({
            user_id: userId,
            restriction_type: "suspended",
            reason: "Suspended by admin",
            restricted_by: adminId,
            is_active: true
          });
        toast.success("User suspended");
      }
      loadUsers();
    } catch (error) {
      console.error("Error toggling restriction:", error);
      toast.error("Failed to update restriction");
    }
  };

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2 mb-3">
          <User className="w-4 h-4 text-primary" />
          <span className="font-medium text-sm">All Users ({totalCount})</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 ml-auto"
            onClick={loadUsers}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            placeholder="Search by email or referral code..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      {/* User List */}
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-2">
          {loading ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Loading...
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No users found
            </div>
          ) : (
            users.map((user) => (
              <button
                key={user.id}
                onClick={() => openUserDetail(user)}
                className="w-full p-3 rounded-lg bg-card border border-border hover:border-primary/50 transition-colors text-left"
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                      {user.avatar_url ? (
                        <img src={user.avatar_url} className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        <User className="w-4 h-4 text-primary" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-medium truncate max-w-[180px]">
                        {user.email}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Level {user.level} • {user.xp} XP
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-success">
                      ${formatNumber(user.balance || 0)}
                    </div>
                    {user.is_restricted && (
                      <div className="text-[10px] text-destructive flex items-center gap-0.5">
                        <ShieldAlert className="w-3 h-3" />
                        Restricted
                      </div>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </ScrollArea>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="p-3 border-t border-border flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            className="h-7"
            onClick={() => setPage(p => Math.max(0, p - 1))}
            disabled={page === 0}
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {page + 1} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-7"
            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
            disabled={page >= totalPages - 1}
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      )}

      {/* User Detail Modal */}
      <Dialog open={!!selectedUser} onOpenChange={(open) => !open && setSelectedUser(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <User className="w-4 h-4" />
              User Profile
              {!editMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 ml-auto"
                  onClick={() => setEditMode(true)}
                >
                  <Edit2 className="w-3.5 h-3.5 mr-1" />
                  Edit
                </Button>
              )}
            </DialogTitle>
          </DialogHeader>

          {selectedUser && (
            <div className="space-y-4">
              {/* Avatar & Basic Info */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
                  {selectedUser.avatar_url ? (
                    <img src={selectedUser.avatar_url} className="w-12 h-12 rounded-full object-cover" />
                  ) : (
                    <User className="w-6 h-6 text-primary" />
                  )}
                </div>
                <div>
                  <div className="text-sm font-medium">{selectedUser.email}</div>
                  <div className="text-xs text-muted-foreground">
                    Joined {new Date(selectedUser.created_at).toLocaleDateString()}
                  </div>
                </div>
              </div>

              {/* Editable Fields */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1">
                    <Mail className="w-3 h-3" /> Email
                  </label>
                  {editMode ? (
                    <Input
                      value={editData.email || ""}
                      onChange={(e) => setEditData({ ...editData, email: e.target.value })}
                      className="h-9"
                    />
                  ) : (
                    <div className="text-sm p-2 bg-muted/30 rounded">{selectedUser.email}</div>
                  )}
                </div>

                <div>
                  <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1">
                    <Wallet className="w-3 h-3" /> Balance
                  </label>
                  {editMode ? (
                    <Input
                      type="number"
                      step="0.01"
                      value={editData.balance || 0}
                      onChange={(e) => setEditData({ ...editData, balance: parseFloat(e.target.value) || 0 })}
                      className="h-9"
                    />
                  ) : (
                    <div className="text-sm p-2 bg-muted/30 rounded font-semibold text-success">
                      ${formatNumber(selectedUser.balance || 0)}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1">
                      <Star className="w-3 h-3" /> XP
                    </label>
                    {editMode ? (
                      <Input
                        type="number"
                        value={editData.xp || 0}
                        onChange={(e) => setEditData({ ...editData, xp: parseInt(e.target.value) || 0 })}
                        className="h-9"
                      />
                    ) : (
                      <div className="text-sm p-2 bg-muted/30 rounded">{selectedUser.xp}</div>
                    )}
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Level</label>
                    {editMode ? (
                      <Input
                        type="number"
                        value={editData.level || 1}
                        onChange={(e) => setEditData({ ...editData, level: parseInt(e.target.value) || 1 })}
                        className="h-9"
                      />
                    ) : (
                      <div className="text-sm p-2 bg-muted/30 rounded">{selectedUser.level}</div>
                    )}
                  </div>
                </div>

                {/* Token Holdings */}
                {selectedUser.holdings && selectedUser.holdings.length > 0 && (
                  <div className="p-3 rounded-lg bg-cyan-500/5 border border-cyan-500/10">
                    <div className="flex items-center gap-2 text-xs font-medium mb-2">
                      <Coins className="w-3 h-3 text-cyan-500" />
                      Token Holdings ({selectedUser.holdings.length})
                    </div>
                    <div className="space-y-1.5">
                      {selectedUser.holdings.map((h) => (
                        <div key={h.token_id} className="flex justify-between text-xs">
                          <span className="font-medium">{h.symbol}</span>
                          <div className="text-right">
                            <span className="text-muted-foreground">{formatNumber(h.amount, 4)}</span>
                            {h.current_price && (
                              <span className="text-success ml-1.5">
                                (${formatNumber(h.amount * h.current_price, 2)})
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Wallet Addresses */}
                {selectedUser.wallet_addresses && selectedUser.wallet_addresses.length > 0 && (
                  <div className="p-3 rounded-lg bg-orange-500/5 border border-orange-500/10">
                    <div className="flex items-center gap-2 text-xs font-medium mb-2">
                      <Wallet className="w-3 h-3 text-orange-500" />
                      Wallet Addresses ({selectedUser.wallet_addresses.length})
                    </div>
                    <div className="space-y-2 max-h-32 overflow-y-auto">
                      {selectedUser.wallet_addresses.map((w, idx) => (
                        <div key={idx} className="p-2 rounded bg-muted/30 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                              w.type === 'deposit' ? 'bg-success/20 text-success' : 'bg-destructive/20 text-destructive'
                            }`}>
                              {w.type === 'deposit' ? '⬇ Deposit' : '⬆ Withdraw'}
                            </span>
                            <span className="text-[10px] text-muted-foreground">{w.network}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-[11px] text-muted-foreground truncate flex-1">
                              {w.address}
                            </span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(w.address);
                                toast.success("Address copied!");
                              }}
                              className="p-1 hover:bg-muted rounded shrink-0"
                            >
                              <Copy className="w-3 h-3 text-muted-foreground" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Deposit Requests */}
                {selectedUser.deposit_requests && selectedUser.deposit_requests.length > 0 && (
                  <div className="p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
                    <div className="flex items-center gap-2 text-xs font-medium mb-2">
                      <ArrowDownCircle className="w-3 h-3 text-emerald-500" />
                      Deposit Requests ({selectedUser.deposit_requests.length})
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selectedUser.deposit_requests.map((d) => (
                        <div key={d.id} className="p-2 rounded bg-muted/30 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm text-emerald-500">
                              ${formatNumber(d.amount, 2)}
                            </span>
                            {getStatusBadge(d.status)}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>{d.network}</span>
                            <span>{new Date(d.created_at).toLocaleDateString()}</span>
                          </div>
                          {d.transaction_id && (
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-[10px] text-muted-foreground truncate flex-1">
                                TxID: {d.transaction_id.slice(0, 24)}...
                              </span>
                              <button 
                                onClick={() => {
                                  navigator.clipboard.writeText(d.transaction_id || '');
                                  toast.success("TxID copied!");
                                }}
                                className="p-1 hover:bg-muted rounded shrink-0"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          {d.status === 'pending' && (
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                className="flex-1 h-7 text-[10px]"
                                onClick={() => handleDepositAction(d.id, 'approve')}
                              >
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="flex-1 h-7 text-[10px]"
                                onClick={() => handleDepositAction(d.id, 'reject')}
                              >
                                <XCircle className="w-3 h-3 mr-1" />
                                Reject
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Withdraw Requests */}
                {selectedUser.withdraw_requests && selectedUser.withdraw_requests.length > 0 && (
                  <div className="p-3 rounded-lg bg-rose-500/5 border border-rose-500/10">
                    <div className="flex items-center gap-2 text-xs font-medium mb-2">
                      <ArrowUpCircle className="w-3 h-3 text-rose-500" />
                      Withdraw Requests ({selectedUser.withdraw_requests.length})
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selectedUser.withdraw_requests.map((w) => (
                        <div key={w.id} className="p-2 rounded bg-muted/30 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm text-rose-500">
                              ${formatNumber(w.amount, 2)}
                            </span>
                            {getStatusBadge(w.status)}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>{w.network}</span>
                            <span>{new Date(w.created_at).toLocaleDateString()}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-[10px] text-muted-foreground truncate flex-1">
                              To: {w.wallet_address.slice(0, 20)}...
                            </span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(w.wallet_address);
                                toast.success("Address copied!");
                              }}
                              className="p-1 hover:bg-muted rounded shrink-0"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                          {w.status === 'pending' && (
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                className="flex-1 h-7 text-[10px]"
                                onClick={() => handleWithdrawAction(w.id, 'approve')}
                              >
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="flex-1 h-7 text-[10px]"
                                onClick={() => handleWithdrawAction(w.id, 'reject')}
                              >
                                <XCircle className="w-3 h-3 mr-1" />
                                Reject
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Trade Count */}
                {selectedUser.trade_count !== undefined && (
                  <div className="flex items-center justify-between p-2 rounded bg-muted/30">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <TrendingUp className="w-3 h-3" /> Total Trades
                    </div>
                    <span className="text-sm font-medium">{selectedUser.trade_count}</span>
                  </div>
                )}

                {/* Referral Info (Read Only) */}
                <div className="p-3 rounded-lg bg-primary/5 border border-primary/10">
                  <div className="text-xs font-medium mb-2">Referral Info</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Code:</span>{" "}
                      <span className="font-mono">{selectedUser.referral_code || "N/A"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Referrals:</span>{" "}
                      {selectedUser.total_referrals || 0}
                    </div>
                    <div className="col-span-2">
                      <span className="text-muted-foreground">Earnings:</span>{" "}
                      <span className="text-success">${formatNumber(selectedUser.referral_earnings || 0)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2">
                {editMode ? (
                  <>
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => setEditMode(false)}
                    >
                      <X className="w-4 h-4 mr-1" />
                      Cancel
                    </Button>
                    <Button
                      className="flex-1"
                      onClick={handleSave}
                      disabled={saving}
                    >
                      <Save className="w-4 h-4 mr-1" />
                      {saving ? "Saving..." : "Save"}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant={selectedUser.is_restricted ? "outline" : "destructive"}
                    className="w-full"
                    onClick={() => toggleRestriction(selectedUser.id, !!selectedUser.is_restricted)}
                  >
                    {selectedUser.is_restricted ? (
                      <>
                        <Shield className="w-4 h-4 mr-1" />
                        Remove Restriction
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-4 h-4 mr-1" />
                        Suspend User
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
