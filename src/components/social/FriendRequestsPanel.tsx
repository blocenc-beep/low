import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Check, X, Loader2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";

interface FriendRequestsPanelProps {
  userId: string;
  onViewProfile?: (userId: string) => void;
}

interface FriendRequest {
  id: string;
  requester_id: string;
  status: string;
  created_at: string;
  requester?: {
    id: string;
    email: string;
    username: string | null;
    full_name: string | null;
    avatar_url: string | null;
  };
}

export const FriendRequestsPanel = ({ userId, onViewProfile }: FriendRequestsPanelProps) => {
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    loadRequests();

    // Real-time subscription for new requests
    const channel = supabase
      .channel('friend-requests')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'friendships',
        filter: `addressee_id=eq.${userId}`
      }, () => {
        loadRequests();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const loadRequests = async () => {
    try {
      const { data } = await supabase
        .from('friendships')
        .select('id, requester_id, status, created_at')
        .eq('addressee_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (data && data.length > 0) {
        // Fetch requester profiles
        const requesterIds = data.map(r => r.requester_id);
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, email, username, full_name, avatar_url')
          .in('id', requesterIds);

        const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

        const requestsWithProfiles = data.map(r => ({
          ...r,
          requester: profileMap.get(r.requester_id)
        }));

        setRequests(requestsWithProfiles as FriendRequest[]);
      } else {
        setRequests([]);
      }
    } catch (error) {
      console.error('Error loading friend requests:', error);
    }
    setLoading(false);
  };

  const handleAccept = async (requestId: string) => {
    setProcessingId(requestId);
    try {
      const { error } = await supabase
        .from('friendships')
        .update({ status: 'accepted', updated_at: new Date().toISOString() })
        .eq('id', requestId);

      if (error) throw error;
      
      setRequests(prev => prev.filter(r => r.id !== requestId));
      toast.success("Friend request accepted!");
    } catch (error) {
      toast.error("Failed to accept request");
    }
    setProcessingId(null);
  };

  const handleReject = async (requestId: string) => {
    setProcessingId(requestId);
    try {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .eq('id', requestId);

      if (error) throw error;
      
      setRequests(prev => prev.filter(r => r.id !== requestId));
      toast.success("Friend request rejected");
    } catch (error) {
      toast.error("Failed to reject request");
    }
    setProcessingId(null);
  };

  const getInitials = (name: string | null, email: string) => {
    if (name && name.length >= 2) {
      return name.slice(0, 2).toUpperCase();
    }
    return email?.slice(0, 2).toUpperCase() || '??';
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    
    if (diffHours < 1) {
      return 'Just now';
    } else if (diffHours < 24) {
      return `${Math.floor(diffHours)}h ago`;
    } else if (diffHours < 48) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <div className="text-center py-8 px-4">
        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
          <Users className="w-6 h-6 text-muted-foreground" />
        </div>
        <p className="text-sm text-muted-foreground">No pending friend requests</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 px-1 mb-3">
        <UserPlus className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold">Friend Requests</span>
        <span className="ml-auto text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
          {requests.length}
        </span>
      </div>
      
      {requests.map(request => (
        <div 
          key={request.id}
          className="flex items-center gap-3 p-3 rounded-xl bg-muted/30 border border-border/50"
        >
          <button
            onClick={() => request.requester && onViewProfile?.(request.requester.id)}
            className="shrink-0"
          >
            <Avatar className="w-10 h-10">
              {request.requester?.avatar_url ? (
                <AvatarImage src={request.requester.avatar_url} />
              ) : null}
              <AvatarFallback className="bg-gradient-to-br from-primary to-primary/60 text-primary-foreground font-bold text-sm">
                {getInitials(request.requester?.full_name || null, request.requester?.email || '')}
              </AvatarFallback>
            </Avatar>
          </button>
          
          <div className="flex-1 min-w-0">
            <button
              onClick={() => request.requester && onViewProfile?.(request.requester.id)}
              className="text-left"
            >
              <p className="font-medium text-sm truncate hover:underline">
                {request.requester?.full_name || request.requester?.email?.split('@')[0] || 'User'}
              </p>
            </button>
            <p className="text-[11px] text-muted-foreground">
              {formatTime(request.created_at)}
            </p>
          </div>
          
          <div className="flex items-center gap-1.5">
            <Button
              size="icon"
              variant="ghost"
              onClick={() => handleAccept(request.id)}
              disabled={processingId === request.id}
              className="h-8 w-8 rounded-full bg-success/10 hover:bg-success/20 text-success"
            >
              {processingId === request.id ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => handleReject(request.id)}
              disabled={processingId === request.id}
              className="h-8 w-8 rounded-full bg-danger/10 hover:bg-danger/20 text-danger"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};
