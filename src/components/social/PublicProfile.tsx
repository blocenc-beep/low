import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { 
  UserPlus, UserMinus, Check, X, MessageCircle, 
  Users, Settings, Loader2, AtSign, Pencil, Camera
} from "lucide-react";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";
import { compressImage } from "@/lib/imageCompression";

interface PublicProfileProps {
  open: boolean;
  onClose: () => void;
  profileUserId: string;
  currentUserId: string | null;
  onOpenMessages?: (userId: string) => void;
}

interface ProfileData {
  id: string;
  email: string;
  username: string | null;
  full_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  level: number | null;
  xp: number | null;
}

interface FriendshipData {
  id: string;
  status: string;
  requester_id: string;
  addressee_id: string;
}

export const PublicProfile = ({
  open,
  onClose,
  profileUserId,
  currentUserId,
  onOpenMessages
}: PublicProfileProps) => {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [friendship, setFriendship] = useState<FriendshipData | null>(null);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    username: '',
    full_name: '',
    bio: ''
  });

  const isOwnProfile = currentUserId === profileUserId;

  useEffect(() => {
    if (open && profileUserId) {
      loadProfile();
    }
  }, [open, profileUserId]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      // Load profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('id, email, username, full_name, bio, avatar_url, level, xp')
        .eq('id', profileUserId)
        .single();

      if (profileData) {
        setProfile(profileData as ProfileData);
        setEditForm({
          username: profileData.username || '',
          full_name: profileData.full_name || '',
          bio: profileData.bio || ''
        });
      }

      // Count followers (people who sent accepted friend requests to this user)
      const { count: followers } = await supabase
        .from('friendships')
        .select('*', { count: 'exact', head: true })
        .eq('addressee_id', profileUserId)
        .eq('status', 'accepted');
      setFollowersCount(followers || 0);

      // Count following (people this user sent accepted friend requests to)
      const { count: following } = await supabase
        .from('friendships')
        .select('*', { count: 'exact', head: true })
        .eq('requester_id', profileUserId)
        .eq('status', 'accepted');
      setFollowingCount(following || 0);

      // Check friendship status if logged in
      if (currentUserId && currentUserId !== profileUserId) {
        const { data: friendshipData } = await supabase
          .from('friendships')
          .select('*')
          .or(`and(requester_id.eq.${currentUserId},addressee_id.eq.${profileUserId}),and(requester_id.eq.${profileUserId},addressee_id.eq.${currentUserId})`)
          .maybeSingle();
        
        setFriendship(friendshipData as FriendshipData | null);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    }
    setLoading(false);
  };

  const handleSendFriendRequest = async () => {
    if (!currentUserId) {
      toast.error("Please login to send friend requests");
      return;
    }

    setActionLoading(true);
    try {
      const { data, error } = await supabase
        .from('friendships')
        .insert({
          requester_id: currentUserId,
          addressee_id: profileUserId,
          status: 'pending'
        })
        .select()
        .single();

      if (error) throw error;
      setFriendship(data as FriendshipData);
      toast.success("Friend request sent!");
    } catch (error: any) {
      if (error.code === '23505') {
        toast.error("Friend request already exists");
      } else {
        toast.error("Failed to send friend request");
      }
    }
    setActionLoading(false);
  };

  const handleAcceptRequest = async () => {
    if (!friendship) return;

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('friendships')
        .update({ status: 'accepted', updated_at: new Date().toISOString() })
        .eq('id', friendship.id);

      if (error) throw error;
      setFriendship({ ...friendship, status: 'accepted' });
      setFollowersCount(prev => prev + 1);
      toast.success("Friend request accepted!");
    } catch (error) {
      toast.error("Failed to accept request");
    }
    setActionLoading(false);
  };

  const handleRejectRequest = async () => {
    if (!friendship) return;

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .eq('id', friendship.id);

      if (error) throw error;
      setFriendship(null);
      toast.success("Friend request rejected");
    } catch (error) {
      toast.error("Failed to reject request");
    }
    setActionLoading(false);
  };

  const handleCancelRequest = async () => {
    if (!friendship) return;

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .eq('id', friendship.id);

      if (error) throw error;
      setFriendship(null);
      toast.success("Friend request cancelled");
    } catch (error) {
      toast.error("Failed to cancel request");
    }
    setActionLoading(false);
  };

  const handleUnfriend = async () => {
    if (!friendship) return;

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .eq('id', friendship.id);

      if (error) throw error;
      setFriendship(null);
      setFollowersCount(prev => Math.max(0, prev - 1));
      toast.success("Unfriended successfully");
    } catch (error) {
      toast.error("Failed to unfriend");
    }
    setActionLoading(false);
  };

  const handleSaveProfile = async () => {
    if (!currentUserId) return;

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          username: editForm.username.toLowerCase().replace(/[^a-z0-9_]/g, ''),
          full_name: editForm.full_name,
          bio: editForm.bio
        })
        .eq('id', currentUserId);

      if (error) throw error;
      
      setProfile(prev => prev ? {
        ...prev,
        username: editForm.username,
        full_name: editForm.full_name,
        bio: editForm.bio
      } : null);
      setIsEditing(false);
      toast.success("Profile updated!");
    } catch (error: any) {
      if (error.code === '23505') {
        toast.error("Username already taken");
      } else {
        toast.error("Failed to update profile");
      }
    }
    setActionLoading(false);
  };

  const getInitials = (name: string | null, email: string) => {
    if (name && name.length >= 2) {
      return name.slice(0, 2).toUpperCase();
    }
    return email.slice(0, 2).toUpperCase();
  };

  const getDisplayName = () => {
    return profile?.full_name || profile?.email?.split('@')[0] || 'User';
  };

  const renderFriendButton = () => {
    if (isOwnProfile) return null;

    if (!currentUserId) {
      return (
        <Button 
          onClick={() => window.location.href = '/auth'}
          className="flex-1 gap-2"
        >
          <UserPlus className="w-4 h-4" />
          Login to Connect
        </Button>
      );
    }

    if (!friendship) {
      return (
        <Button 
          onClick={handleSendFriendRequest}
          disabled={actionLoading}
          className="flex-1 gap-2"
        >
          {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
          Add Friend
        </Button>
      );
    }

    if (friendship.status === 'pending') {
      if (friendship.requester_id === currentUserId) {
        // Current user sent the request
        return (
          <Button 
            variant="outline"
            onClick={handleCancelRequest}
            disabled={actionLoading}
            className="flex-1 gap-2"
          >
            {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
            Cancel Request
          </Button>
        );
      } else {
        // Current user received the request
        return (
          <div className="flex gap-2 flex-1">
            <Button 
              onClick={handleAcceptRequest}
              disabled={actionLoading}
              className="flex-1 gap-2 bg-success hover:bg-success/90"
            >
              {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Accept
            </Button>
            <Button 
              variant="outline"
              onClick={handleRejectRequest}
              disabled={actionLoading}
              className="flex-1 gap-2 text-danger border-danger/30 hover:bg-danger/10"
            >
              <X className="w-4 h-4" />
              Reject
            </Button>
          </div>
        );
      }
    }

    if (friendship.status === 'accepted') {
      return (
        <Button 
          variant="outline"
          onClick={handleUnfriend}
          disabled={actionLoading}
          className="flex-1 gap-2 text-danger border-danger/30 hover:bg-danger/10"
        >
          {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />}
          Unfriend
        </Button>
      );
    }

    return null;
  };

  if (loading) {
    return (
      <Dialog open={open} onOpenChange={() => onClose()}>
        <DialogContent className="max-w-md p-0">
          <DialogTitle className="sr-only">Loading Profile</DialogTitle>
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!profile) {
    return (
      <Dialog open={open} onOpenChange={() => onClose()}>
        <DialogContent className="max-w-md p-6">
          <DialogTitle>Profile Not Found</DialogTitle>
          <p className="text-muted-foreground">This user doesn't exist.</p>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogTitle className="sr-only">{getDisplayName()}'s Profile</DialogTitle>
        
        {/* Header with gradient */}
        <div className="relative h-24 bg-gradient-to-br from-primary/30 via-primary/20 to-transparent">
          <button 
            onClick={onClose}
            className="absolute right-3 top-3 p-2 rounded-full bg-background/80 backdrop-blur-sm hover:bg-background transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Avatar */}
        <div className="relative flex justify-center -mt-12">
          <Avatar className="w-24 h-24 border-4 border-background shadow-xl">
            {profile.avatar_url ? (
              <AvatarImage src={profile.avatar_url} alt={getDisplayName()} />
            ) : null}
            <AvatarFallback className="bg-gradient-to-br from-primary to-primary/60 text-primary-foreground text-2xl font-bold">
              {getInitials(profile.full_name, profile.email)}
            </AvatarFallback>
          </Avatar>
          
          {isOwnProfile && (
            <button className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-card border border-border shadow-md">
              <Camera className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          )}
        </div>

        {/* Profile Info */}
        <div className="px-6 pb-6 pt-4 space-y-4">
          {isEditing ? (
            <div className="space-y-3">
              <div>
                <label className="text-xs text-muted-foreground">Full Name</label>
                <Input
                  value={editForm.full_name}
                  onChange={(e) => setEditForm(prev => ({ ...prev, full_name: e.target.value }))}
                  placeholder="Your name"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Username</label>
                <div className="relative mt-1">
                  <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    value={editForm.username}
                    onChange={(e) => setEditForm(prev => ({ ...prev, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') }))}
                    placeholder="username"
                    className="pl-9"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Bio</label>
                <Textarea
                  value={editForm.bio}
                  onChange={(e) => setEditForm(prev => ({ ...prev, bio: e.target.value }))}
                  placeholder="Tell us about yourself..."
                  className="mt-1 resize-none"
                  rows={3}
                />
              </div>
              <div className="flex gap-2 pt-2">
                <Button 
                  variant="outline" 
                  onClick={() => setIsEditing(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button 
                  onClick={handleSaveProfile}
                  disabled={actionLoading}
                  className="flex-1"
                >
                  {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="text-center">
                <div className="flex items-center justify-center gap-2">
                  <h2 className="text-xl font-bold">{getDisplayName()}</h2>
                  {isOwnProfile && (
                    <button 
                      onClick={() => setIsEditing(true)}
                      className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                    >
                      <Pencil className="w-4 h-4 text-muted-foreground" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-muted-foreground flex items-center justify-center gap-1 mt-0.5">
                  <AtSign className="w-3.5 h-3.5" />
                  {profile.username || 'user'}
                </p>
                {profile.bio && (
                  <p className="text-sm text-muted-foreground mt-2 max-w-xs mx-auto">
                    {profile.bio}
                  </p>
                )}
              </div>

              {/* Stats */}
              <div className="flex items-center justify-center gap-8 py-3">
                <div className="text-center">
                  <p className="text-lg font-bold">{followersCount}</p>
                  <p className="text-xs text-muted-foreground">Followers</p>
                </div>
                <div className="w-px h-8 bg-border" />
                <div className="text-center">
                  <p className="text-lg font-bold">{followingCount}</p>
                  <p className="text-xs text-muted-foreground">Following</p>
                </div>
                <div className="w-px h-8 bg-border" />
                <div className="text-center">
                  <p className="text-lg font-bold">Lv.{profile.level || 1}</p>
                  <p className="text-xs text-muted-foreground">Level</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2">
                {renderFriendButton()}
                {!isOwnProfile && friendship?.status === 'accepted' && onOpenMessages && (
                  <Button 
                    variant="outline"
                    onClick={() => {
                      onOpenMessages(profileUserId);
                      onClose();
                    }}
                    className="gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Message
                  </Button>
                )}
                {isOwnProfile && (
                  <Button 
                    variant="outline"
                    onClick={() => setIsEditing(true)}
                    className="flex-1 gap-2"
                  >
                    <Settings className="w-4 h-4" />
                    Edit Profile
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
