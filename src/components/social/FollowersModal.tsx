import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { UserPlus, UserCheck, X, Users } from "lucide-react";
import { toast } from "sonner";

interface Follower {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  isFollowingBack: boolean;
}

interface FollowersModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  onProfileClick?: (userId: string) => void;
}

export const FollowersModal = ({ open, onClose, userId, onProfileClick }: FollowersModalProps) => {
  const [followers, setFollowers] = useState<Follower[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [followingBack, setFollowingBack] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open && userId) {
      loadFollowers();
    }
  }, [open, userId]);

  const loadFollowers = async () => {
    setIsLoading(true);
    try {
      // Get all users who follow current user (addressee_id = current user)
      const { data: friendships, error } = await supabase
        .from('friendships')
        .select('requester_id')
        .eq('addressee_id', userId)
        .eq('status', 'accepted');

      if (error) throw error;

      if (!friendships || friendships.length === 0) {
        setFollowers([]);
        setIsLoading(false);
        return;
      }

      const followerIds = friendships.map(f => f.requester_id);

      // Get profiles of followers
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .in('id', followerIds);

      if (profilesError) throw profilesError;

      // Check which ones current user follows back
      const { data: followingData } = await supabase
        .from('friendships')
        .select('addressee_id')
        .eq('requester_id', userId)
        .eq('status', 'accepted')
        .in('addressee_id', followerIds);

      const followingSet = new Set(followingData?.map(f => f.addressee_id) || []);
      setFollowingBack(followingSet);

      setFollowers(
        (profiles || []).map(p => ({
          id: p.id,
          username: p.username || '',
          full_name: p.full_name || p.username || 'User',
          avatar_url: p.avatar_url,
          isFollowingBack: followingSet.has(p.id),
        }))
      );
    } catch (error) {
      console.error('Error loading followers:', error);
      toast.error('Failed to load followers');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFollowBack = async (followerId: string) => {
    try {
      // Check if friendship already exists
      const { data: existing } = await supabase
        .from('friendships')
        .select('id')
        .eq('requester_id', userId)
        .eq('addressee_id', followerId)
        .single();

      if (existing) {
        toast.info('Already following this user');
        return;
      }

      const { error } = await supabase
        .from('friendships')
        .insert({
          requester_id: userId,
          addressee_id: followerId,
          status: 'accepted'
        });

      if (error) throw error;

      setFollowingBack(prev => new Set([...prev, followerId]));
      setFollowers(prev =>
        prev.map(f =>
          f.id === followerId ? { ...f, isFollowingBack: true } : f
        )
      );
      toast.success('Following back!');
    } catch (error) {
      console.error('Error following back:', error);
      toast.error('Failed to follow');
    }
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent 
        side="bottom" 
        className="h-[70vh] rounded-t-[2rem] px-0 pb-10"
      >
        <SheetTitle className="sr-only">Followers</SheetTitle>
        
        {/* Handle bar */}
        <div className="flex justify-center pt-4 pb-2">
          <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 pb-4 border-b border-border">
          <h2 className="text-lg font-semibold">Followers</h2>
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
          ) : followers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="p-4 rounded-full bg-muted/50 mb-4">
                <Users className="w-8 h-8 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground">No followers yet</p>
              <p className="text-sm text-muted-foreground/70 mt-1">
                Share your profile to get followers
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {followers.map(follower => (
                <div 
                  key={follower.id} 
                  className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border"
                >
                  <button 
                    onClick={() => onProfileClick?.(follower.id)}
                    className="flex-shrink-0"
                  >
                    <Avatar className="w-12 h-12">
                      <AvatarImage src={follower.avatar_url || undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                        {follower.full_name.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                  
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground truncate">
                      {follower.full_name}
                    </p>
                    {follower.username && (
                      <p className="text-sm text-muted-foreground truncate">
                        @{follower.username}
                      </p>
                    )}
                  </div>

                  {follower.isFollowingBack ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled
                    >
                      <UserCheck className="w-4 h-4" />
                      Following
                    </Button>
                  ) : (
                    <Button
                      variant="default"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => handleFollowBack(follower.id)}
                    >
                      <UserPlus className="w-4 h-4" />
                      Follow
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
