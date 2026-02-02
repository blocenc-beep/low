import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { 
  Search, 
  Eye,
  ChevronLeft,
  ChevronRight,
  User,
  Ban,
  Shield
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { UserFilter } from "../AdminCommandCenter";
import { UserProfileModal } from "../modals/UserProfileModal";

interface UserProfile {
  id: string;
  email: string;
  balance: number;
  created_at: string;
  level: number;
  is_restricted?: boolean;
}

interface UsersSectionProps {
  filter: UserFilter;
  onFilterChange: (filter: UserFilter) => void;
}

export const UsersSection = ({ filter, onFilterChange }: UsersSectionProps) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const pageSize = 20;

  useEffect(() => {
    fetchUsers();
  }, [filter, page, search]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("profiles")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (search) {
        query = query.ilike("email", `%${search}%`);
      }

      const { data, count, error } = await query;

      if (error) throw error;

      // Get restrictions for banned filter
      if (filter === "banned") {
        const { data: restrictions } = await supabase
          .from("user_restrictions")
          .select("user_id")
          .eq("is_active", true);
        
        const restrictedIds = new Set(restrictions?.map(r => r.user_id) || []);
        const filteredUsers = data?.filter(u => restrictedIds.has(u.id)) || [];
        setUsers(filteredUsers.map(u => ({ ...u, is_restricted: true })));
        setTotalCount(filteredUsers.length);
      } else {
        setUsers(data || []);
        setTotalCount(count || 0);
      }
    } catch (error) {
      console.error("Error fetching users:", error);
      toast.error("Failed to fetch users");
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[hsl(220,10%,98%)]">User Management</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm mt-1">
            {filter === "all" ? "All users" : filter === "banned" ? "Banned users" : "KYC requests"} • {totalCount} total
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,50%)]" />
          <Input
            placeholder="Search by email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)] text-[hsl(220,10%,98%)] placeholder:text-[hsl(220,10%,40%)]"
          />
        </div>
        <div className="flex gap-2">
          {(["all", "kyc", "banned"] as UserFilter[]).map((f) => (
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
              {f === "kyc" ? "KYC Requests" : f.charAt(0).toUpperCase() + f.slice(1)}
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
                <th className="text-left p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">User</th>
                <th className="text-left p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Email</th>
                <th className="text-right p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Balance</th>
                <th className="text-center p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Level</th>
                <th className="text-left p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Joined</th>
                <th className="text-center p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Status</th>
                <th className="text-center p-4 text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-[hsl(220,10%,50%)]">Loading...</td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-[hsl(220,10%,50%)]">No users found</td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="border-b border-[hsl(220,10%,15%)] hover:bg-[hsl(220,15%,12%)] transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[hsl(220,15%,15%)] flex items-center justify-center">
                          <User className="w-5 h-5 text-[hsl(220,10%,50%)]" />
                        </div>
                        <span className="text-sm text-[hsl(220,10%,98%)] font-medium">
                          {user.email.split("@")[0]}
                        </span>
                      </div>
                    </td>
                    <td className="p-4 text-sm text-[hsl(220,10%,70%)]">
                      {user.email}
                    </td>
                    <td className="p-4 text-right text-sm font-semibold text-[hsl(142,76%,50%)] font-mono">
                      ৳{(user.balance || 0).toLocaleString()}
                    </td>
                    <td className="p-4 text-center">
                      <Badge variant="outline" className="border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]">
                        Lv.{user.level || 1}
                      </Badge>
                    </td>
                    <td className="p-4 text-sm text-[hsl(220,10%,70%)] font-mono">
                      {format(new Date(user.created_at), "MMM dd, yyyy")}
                    </td>
                    <td className="p-4 text-center">
                      {user.is_restricted ? (
                        <Badge className="bg-[hsl(0,84%,55%)]/20 text-[hsl(0,84%,55%)] border-[hsl(0,84%,55%)]/30">
                          <Ban className="w-3 h-3 mr-1" />
                          Banned
                        </Badge>
                      ) : (
                        <Badge className="bg-[hsl(142,76%,36%)]/20 text-[hsl(142,76%,50%)] border-[hsl(142,76%,36%)]/30">
                          <Shield className="w-3 h-3 mr-1" />
                          Active
                        </Badge>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setSelectedUserId(user.id)}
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
