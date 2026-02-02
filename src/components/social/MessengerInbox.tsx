import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { 
  ArrowLeft, Send, Search, MessageCircle, 
  Loader2, Check, CheckCheck, X, UserPlus
} from "lucide-react";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";

interface MessengerInboxProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  initialChatUserId?: string | null;
}

interface Conversation {
  partnerId: string;
  partnerName: string;
  partnerUsername: string | null;
  partnerAvatar: string | null;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
}

interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface UserProfile {
  id: string;
  email: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
}

export const MessengerInbox = ({
  open,
  onClose,
  userId,
  initialChatUserId
}: MessengerInboxProps) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedPartner, setSelectedPartner] = useState<UserProfile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && userId) {
      loadConversations();
      
      // Handle initial chat user
      if (initialChatUserId) {
        openChatWithUser(initialChatUserId);
      }
    }
  }, [open, userId, initialChatUserId]);

  // Real-time subscription for new messages
  useEffect(() => {
    if (!open || !userId) return;

    const channel = supabase
      .channel('private-messages-inbox')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'private_messages',
        filter: `receiver_id=eq.${userId}`
      }, (payload) => {
        const newMsg = payload.new as Message;
        
        // If in chat with this sender, add message
        if (selectedPartner?.id === newMsg.sender_id) {
          setMessages(prev => {
            if (prev.some(m => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          scrollToBottom();
          // Mark as read
          markAsRead(newMsg.id);
        }
        
        // Refresh conversations list
        loadConversations();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [open, userId, selectedPartner]);

  // Real-time for chat
  useEffect(() => {
    if (!selectedPartner || !userId) return;

    const channel = supabase
      .channel(`chat-${userId}-${selectedPartner.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'private_messages'
      }, (payload) => {
        const newMsg = payload.new as Message;
        // Check if message is between current user and selected partner
        const isRelevant = 
          (newMsg.sender_id === userId && newMsg.receiver_id === selectedPartner.id) ||
          (newMsg.sender_id === selectedPartner.id && newMsg.receiver_id === userId);
        
        if (isRelevant) {
          setMessages(prev => {
            if (prev.some(m => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          scrollToBottom();
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedPartner, userId]);

  const loadConversations = async () => {
    setLoading(true);
    try {
      // Get all messages involving the current user
      const { data: allMessages } = await supabase
        .from('private_messages')
        .select('*')
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order('created_at', { ascending: false });

      if (!allMessages || allMessages.length === 0) {
        setConversations([]);
        setLoading(false);
        return;
      }

      // Group by conversation partner
      const partnerMap = new Map<string, { 
        lastMessage: Message; 
        unreadCount: number; 
      }>();

      allMessages.forEach(msg => {
        const partnerId = msg.sender_id === userId ? msg.receiver_id : msg.sender_id;
        
        if (!partnerMap.has(partnerId)) {
          partnerMap.set(partnerId, {
            lastMessage: msg,
            unreadCount: 0
          });
        }
        
        // Count unread messages from this partner
        if (msg.sender_id === partnerId && !msg.is_read) {
          const current = partnerMap.get(partnerId)!;
          partnerMap.set(partnerId, {
            ...current,
            unreadCount: current.unreadCount + 1
          });
        }
      });

      // Fetch partner profiles
      const partnerIds = Array.from(partnerMap.keys());
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, email, username, full_name, avatar_url')
        .in('id', partnerIds);

      const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

      // Build conversations list
      const convos: Conversation[] = partnerIds.map(partnerId => {
        const partner = profileMap.get(partnerId);
        const data = partnerMap.get(partnerId)!;
        
        return {
          partnerId,
          partnerName: partner?.full_name || partner?.email?.split('@')[0] || 'User',
          partnerUsername: partner?.username || null,
          partnerAvatar: partner?.avatar_url || null,
          lastMessage: data.lastMessage.message,
          lastMessageTime: data.lastMessage.created_at,
          unreadCount: data.unreadCount
        };
      });

      // Sort by last message time
      convos.sort((a, b) => 
        new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime()
      );

      setConversations(convos);
    } catch (error) {
      console.error('Error loading conversations:', error);
    }
    setLoading(false);
  };

  const openChatWithUser = async (partnerId: string) => {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, email, username, full_name, avatar_url')
        .eq('id', partnerId)
        .single();

      if (profile) {
        setSelectedPartner(profile as UserProfile);
        loadMessages(partnerId);
      }
    } catch (error) {
      console.error('Error opening chat:', error);
    }
  };

  const loadMessages = async (partnerId: string) => {
    const { data } = await supabase
      .from('private_messages')
      .select('*')
      .or(`and(sender_id.eq.${userId},receiver_id.eq.${partnerId}),and(sender_id.eq.${partnerId},receiver_id.eq.${userId})`)
      .order('created_at', { ascending: true });

    if (data) {
      setMessages(data);
      setTimeout(scrollToBottom, 100);
      
      // Mark unread messages as read
      const unreadIds = data
        .filter(m => m.receiver_id === userId && !m.is_read)
        .map(m => m.id);
      
      if (unreadIds.length > 0) {
        await supabase
          .from('private_messages')
          .update({ is_read: true })
          .in('id', unreadIds);
        
        loadConversations();
      }
    }
  };

  const markAsRead = async (messageId: string) => {
    await supabase
      .from('private_messages')
      .update({ is_read: true })
      .eq('id', messageId);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async () => {
    if (!selectedPartner || !newMessage.trim()) return;

    setSending(true);
    const messageText = newMessage.trim();
    setNewMessage("");

    // Optimistic update
    const optimisticMsg: Message = {
      id: `temp-${Date.now()}`,
      sender_id: userId,
      receiver_id: selectedPartner.id,
      message: messageText,
      is_read: false,
      created_at: new Date().toISOString()
    };
    setMessages(prev => [...prev, optimisticMsg]);
    setTimeout(scrollToBottom, 50);

    try {
      const { data, error } = await supabase
        .from('private_messages')
        .insert({
          sender_id: userId,
          receiver_id: selectedPartner.id,
          message: messageText
        })
        .select()
        .single();

      if (error) throw error;

      // Replace optimistic message
      setMessages(prev => prev.map(m => 
        m.id === optimisticMsg.id ? data : m
      ));
    } catch (error) {
      setMessages(prev => prev.filter(m => m.id !== optimisticMsg.id));
      toast.error("Failed to send message");
    }
    setSending(false);
    inputRef.current?.focus();
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id, email, username, full_name, avatar_url')
        .neq('id', userId)
        .or(`email.ilike.%${query}%,username.ilike.%${query}%,full_name.ilike.%${query}%`)
        .limit(10);

      setSearchResults((data as UserProfile[]) || []);
    } catch (error) {
      console.error('Search error:', error);
    }
    setSearching(false);
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    
    if (diffHours < 24) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffHours < 48) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  const getInitials = (name: string) => {
    return name.slice(0, 2).toUpperCase();
  };

  const handleBackToList = () => {
    setSelectedPartner(null);
    setMessages([]);
    setShowSearch(false);
    setSearchQuery("");
    setSearchResults([]);
  };

  // Render chat view
  if (selectedPartner) {
    return (
      <Sheet open={open} onOpenChange={() => { handleBackToList(); onClose(); }}>
        <SheetContent 
          side="bottom" 
          className="h-[92vh] rounded-t-[2rem] p-0 flex flex-col"
        >
          <SheetTitle className="sr-only">Chat with {selectedPartner.full_name || selectedPartner.email}</SheetTitle>
          
          {/* Chat Header */}
          <div className="flex items-center gap-3 p-4 border-b border-border bg-card/50 backdrop-blur-xl">
            <button 
              onClick={handleBackToList}
              className="p-2 -ml-2 rounded-full hover:bg-muted transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            
            <Avatar className="w-10 h-10">
              {selectedPartner.avatar_url ? (
                <AvatarImage src={selectedPartner.avatar_url} />
              ) : null}
              <AvatarFallback className="bg-gradient-to-br from-primary to-primary/60 text-primary-foreground font-bold">
                {getInitials(selectedPartner.full_name || selectedPartner.email)}
              </AvatarFallback>
            </Avatar>
            
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold truncate">
                {selectedPartner.full_name || selectedPartner.email?.split('@')[0]}
              </h3>
              {selectedPartner.username && (
                <p className="text-xs text-muted-foreground">@{selectedPartner.username}</p>
              )}
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg, index) => {
              const isMe = msg.sender_id === userId;
              const showTime = index === 0 || 
                new Date(msg.created_at).getTime() - new Date(messages[index - 1].created_at).getTime() > 300000;
              
              return (
                <div key={msg.id}>
                  {showTime && (
                    <div className="text-center text-[10px] text-muted-foreground my-2">
                      {formatTime(msg.created_at)}
                    </div>
                  )}
                  <div className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div 
                      className={`max-w-[75%] px-4 py-2.5 rounded-2xl ${
                        isMe 
                          ? 'bg-primary text-primary-foreground rounded-br-md' 
                          : 'bg-muted rounded-bl-md'
                      }`}
                    >
                      <p className="text-sm whitespace-pre-wrap break-words">{msg.message}</p>
                      <div className={`flex items-center justify-end gap-1 mt-1 ${isMe ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>
                        <span className="text-[10px]">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {isMe && (
                          msg.is_read 
                            ? <CheckCheck className="w-3 h-3" />
                            : <Check className="w-3 h-3" />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="p-4 border-t border-border bg-card/50 backdrop-blur-xl">
            <div className="flex items-center gap-2">
              <Input
                ref={inputRef}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                placeholder="Type a message..."
                className="flex-1 h-11 rounded-full px-4 bg-muted border-0"
              />
              <Button
                onClick={handleSendMessage}
                disabled={!newMessage.trim() || sending}
                size="icon"
                className="h-11 w-11 rounded-full shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  // Render inbox list
  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent 
        side="bottom" 
        className="h-[92vh] rounded-t-[2rem] p-0 flex flex-col"
      >
        <SheetTitle className="sr-only">Messages</SheetTitle>
        
        {/* Header */}
        <div className="p-4 border-b border-border bg-card/50 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold">Messages</h2>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setShowSearch(!showSearch)}
                className="p-2 rounded-full hover:bg-muted transition-colors"
              >
                {showSearch ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
              </button>
              <button 
                onClick={onClose}
                className="p-2 rounded-full hover:bg-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          
          {showSearch && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="Search users..."
                className="pl-10 h-11 rounded-full bg-muted border-0"
                autoFocus
              />
            </div>
          )}
        </div>

        {/* Search Results */}
        {showSearch && searchQuery.length >= 2 && (
          <div className="p-2 border-b border-border">
            {searching ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            ) : searchResults.length > 0 ? (
              <div className="space-y-1">
                {searchResults.map(user => (
                  <button
                    key={user.id}
                    onClick={() => {
                      setSelectedPartner(user);
                      loadMessages(user.id);
                      setShowSearch(false);
                      setSearchQuery("");
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-muted transition-colors"
                  >
                    <Avatar className="w-10 h-10">
                      {user.avatar_url ? (
                        <AvatarImage src={user.avatar_url} />
                      ) : null}
                      <AvatarFallback className="bg-gradient-to-br from-primary to-primary/60 text-primary-foreground font-bold text-sm">
                        {getInitials(user.full_name || user.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="text-left flex-1 min-w-0">
                      <p className="font-medium truncate">{user.full_name || user.email?.split('@')[0]}</p>
                      {user.username && (
                        <p className="text-xs text-muted-foreground">@{user.username}</p>
                      )}
                    </div>
                    <UserPlus className="w-4 h-4 text-muted-foreground" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-center text-sm text-muted-foreground py-4">No users found</p>
            )}
          </div>
        )}

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                <MessageCircle className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="font-semibold mb-1">No messages yet</h3>
              <p className="text-sm text-muted-foreground">
                Start a conversation by searching for users
              </p>
              <Button 
                onClick={() => setShowSearch(true)}
                className="mt-4 gap-2"
              >
                <Search className="w-4 h-4" />
                Find Users
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {conversations.map(convo => (
                <button
                  key={convo.partnerId}
                  onClick={() => openChatWithUser(convo.partnerId)}
                  className="w-full flex items-center gap-3 p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="relative">
                    <Avatar className="w-12 h-12">
                      {convo.partnerAvatar ? (
                        <AvatarImage src={convo.partnerAvatar} />
                      ) : null}
                      <AvatarFallback className="bg-gradient-to-br from-primary to-primary/60 text-primary-foreground font-bold">
                        {getInitials(convo.partnerName)}
                      </AvatarFallback>
                    </Avatar>
                    {convo.unreadCount > 0 && (
                      <div className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-primary flex items-center justify-center">
                        <span className="text-[10px] font-bold text-primary-foreground px-1">
                          {convo.unreadCount > 9 ? '9+' : convo.unreadCount}
                        </span>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex-1 min-w-0 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className={`font-medium truncate ${convo.unreadCount > 0 ? 'text-foreground' : 'text-foreground/80'}`}>
                        {convo.partnerName}
                      </h4>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        {formatTime(convo.lastMessageTime)}
                      </span>
                    </div>
                    <p className={`text-sm truncate mt-0.5 ${convo.unreadCount > 0 ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                      {convo.lastMessage}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
