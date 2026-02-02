import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { UserMinus, X, Users } from "lucide-react";
import { toast } from "sonner";

interface Following {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  friendshipId: string;
}

interface FollowingModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  onProfileClick?: (userId: string) => void;
  onUnfollow?: () => void;
}

export const FollowingModal = ({ open, onClose, userId, onProfileClick, onUnfollow }: FollowingModalProps) => {
  const [following, setFollowing] = useState<Following[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [unfollowing, setUnfollowing] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open && userId) {
      loadFollowing();
    }
  }, [open, userId]);

  const loadFollowing = async () => {
    setIsLoading(true);
    try {
      // Get all users current user follows (requester_id = current user)
      const { data: friendships, error } = await supabase
        .from('friendships')
        .select('id, addressee_id')
        .eq('requester_id', userId)
        .eq('status', 'accepted');

      if (error) throw error;

      if (!friendships || friendships.length === 0) {
        setFollowing([]);
        setIsLoading(false);
        return;
      }

      const followingIds = friendships.map(f => f.addressee_id);

      // Get profiles of following
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .in('id', followingIds);

      if (profilesError) throw profilesError;

      // Map friendships to profiles
      const friendshipMap = new Map(friendships.map(f => [f.addressee_id, f.id]));

      setFollowing(
        (profiles || []).map(p => ({
          id: p.id,
          username: p.username || '',
          full_name: p.full_name || p.username || 'User',
          avatar_url: p.avatar_url,
          friendshipId: friendshipMap.get(p.id) || '',
        }))
      );
    } catch (error) {
      console.error('Error loading following:', error);
      toast.error('Failed to load following');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnfollow = async (followingUser: Following) => {
    setUnfollowing(prev => new Set([...prev, followingUser.id]));
    
    try {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .eq('id', followingUser.friendshipId);

      if (error) throw error;

      setFollowing(prev => prev.filter(f => f.id !== followingUser.id));
      onUnfollow?.();
      toast.success(`Unfollowed ${followingUser.full_name}`);
    } catch (error) {
      console.error('Error unfollowing:', error);
      toast.error('Failed to unfollow');
    } finally {
      setUnfollowing(prev => {
        const next = new Set(prev);
        next.delete(followingUser.id);
        return next;
      });
    }
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent 
        side="bottom" 
        className="h-[70vh] rounded-t-[2rem] px-0 pb-10"
      >
        <SheetTitle className="sr-only">Following</SheetTitle>
        
        {/* Handle bar */}
        <div className="flex justify-center pt-4 pb-2">
          <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 pb-4 border-b border-border">
          <h2 className="text-lg font-semibold">Following</h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-muted">
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto h-full px-5 pt-4">
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map(i => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="w-12 h-12 rounded-full" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-24 mb-1" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                  <Skeleton className="h-9 w-24" />
                </div>
              ))}
            </div>
          ) : following.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="p-4 rounded-full bg-muted/50 mb-4">
                <Users className="w-8 h-8 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground">Not following anyone yet</p>
              <p className="text-sm text-muted-foreground/70 mt-1">
                Find friends and start following
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {following.map(user => (
                <div 
                  key={user.id} 
                  className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border"
                >
                  <button 
                    onClick={() => onProfileClick?.(user.id)}
                    className="flex-shrink-0"
                  >
                    <Avatar className="w-12 h-12">
                      <AvatarImage src={user.avatar_url || undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                        {user.full_name.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                  
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground truncate">
                      {user.full_name}
                    </p>
                    {user.username && (
                      <p className="text-sm text-muted-foreground truncate">
                        @{user.username}
                      </p>
                    )}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-muted-foreground hover:text-destructive hover:border-destructive"
                    onClick={() => handleUnfollow(user)}
                    disabled={unfollowing.has(user.id)}
                  >
                    <UserMinus className="w-4 h-4" />
                    {unfollowing.has(user.id) ? 'Unfollowing...' : 'Following'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
