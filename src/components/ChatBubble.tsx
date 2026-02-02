import { useState, useEffect, useRef, memo, useCallback } from "react";
import { MessageCircle, X, Send, Gift, Maximize2, Minimize2, Reply } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";
import { GiftDropSystem } from "@/components/chat/GiftDropSystem";
interface GiftItem {
  id: string;
  emoji: string;
  name: string;
  price: number;
  rarity: string;
}
interface ChatMessage {
  id: string;
  sender_id: string;
  message: string;
  gift_amount: number;
  gift_recipient_id: string | null;
  created_at: string;
  sender_email?: string; // Profile email for display
  sender_avatar?: string | null; // Profile avatar URL
  sender_name?: string; // Display name (email prefix)
}

// Theme types: 'default' | 'dark' | 'transparent'
type ChatTheme = 'default' | 'dark' | 'transparent';

export const ChatBubble = memo(() => {
  const [isOpen, setIsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [giftAmount, setGiftAmount] = useState("");
  const [giftRecipient, setGiftRecipient] = useState("");
  const [showGiftForm, setShowGiftForm] = useState(false);
  const [showGiftPicker, setShowGiftPicker] = useState(false);
  const [giftItems, setGiftItems] = useState<GiftItem[]>([]);
  const [selectedGiftTarget, setSelectedGiftTarget] = useState<{ id: string; shortId: string } | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userBalance, setUserBalance] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Draggable state - use left/bottom for proper positioning
  const [position, setPosition] = useState({ left: 16, bottom: 80 });
  const [isDragging, setIsDragging] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; left: number; bottom: number } | null>(null);
  
  // Theme state: default → milky → black → transparent (with slider)
  const [chatTheme, setChatTheme] = useState<ChatTheme>(() => {
    return (localStorage.getItem('chat-theme') as ChatTheme) || 'default';
  });
  const [transparency, setTransparency] = useState<number>(() => {
    return parseInt(localStorage.getItem('chat-transparency') || '50');
  });
  const [showTransparencySlider, setShowTransparencySlider] = useState(false);
  
  // Chat enabled state from localStorage
  const [chatEnabled, setChatEnabled] = useState(() => {
    return localStorage.getItem('chat-enabled') !== 'false';
  });

  // Listen for chat toggle events
  useEffect(() => {
    const handleChatToggle = (e: CustomEvent) => {
      setChatEnabled(e.detail);
    };
    window.addEventListener('chat-toggle' as any, handleChatToggle);
    return () => window.removeEventListener('chat-toggle' as any, handleChatToggle);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUserId(session?.user?.id || null);
      if (session?.user?.id) {
        loadBalance(session.user.id);
      }
    });
  }, []);

  // Real-time balance subscription
  useEffect(() => {
    if (!userId) return;
    
    const channel = supabase
      .channel(`balance-${userId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${userId}`
      }, (payload) => {
        const newBalance = parseFloat(String(payload.new.balance || 0));
        setUserBalance(newBalance);
      })
      .subscribe();
    
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  useEffect(() => {
    if (!isOpen) return;

    loadMessages();

    const channel = supabase
      .channel('chat-messages-realtime')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'chat_messages'
      }, async (payload) => {
        const newMsg = payload.new as ChatMessage;
        
        // Fetch sender profile for this message
        const { data: profile } = await supabase
          .from('profiles')
          .select('email, avatar_url')
          .eq('id', newMsg.sender_id)
          .single();
        
        const senderEmail = profile?.email || '';
        const msgWithProfile = {
          ...newMsg,
          sender_email: senderEmail,
          sender_avatar: profile?.avatar_url || null,
          sender_name: senderEmail.split('@')[0] || newMsg.sender_id.slice(0, 8)
        };
        
        setMessages(prev => {
          // Check if message already exists (avoid duplicates)
          const exists = prev.some(m => m.id === newMsg.id);
          if (exists) return prev;
          
          // Replace optimistic message if exists
          const optimisticIndex = prev.findIndex(m => 
            m.id.startsWith('temp-') && 
            m.sender_id === newMsg.sender_id && 
            m.message === newMsg.message
          );
          
          if (optimisticIndex !== -1) {
            const updated = [...prev];
            updated[optimisticIndex] = msgWithProfile;
            return updated;
          }
          
          return [...prev, msgWithProfile];
        });
        scrollToBottom();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isOpen]);

  const loadMessages = async () => {
    const { data } = await supabase
      .from('chat_messages')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(50);

    if (data) {
      // Fetch sender profiles for all unique sender_ids
      const senderIds = [...new Set(data.map(m => m.sender_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, email, avatar_url')
        .in('id', senderIds);
      
      const profileMap = new Map(profiles?.map(p => [p.id, { email: p.email, avatar_url: p.avatar_url }]) || []);
      
      const messagesWithProfile = data.map(msg => {
        const profile = profileMap.get(msg.sender_id);
        const email = profile?.email || '';
        return {
          ...msg,
          sender_email: email,
          sender_avatar: profile?.avatar_url || null,
          sender_name: email.split('@')[0] || msg.sender_id.slice(0, 8)
        };
      }) as ChatMessage[];
      
      setMessages(messagesWithProfile);
      setTimeout(scrollToBottom, 100);
    }
  };

  const loadGiftItems = useCallback(async () => {
    const { data } = await supabase
      .from('gift_items')
      .select('id, emoji, name, price, rarity')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    
    if (data) {
      setGiftItems(data as GiftItem[]);
    }
  }, []);

  useEffect(() => {
    loadGiftItems();
  }, [loadGiftItems]);

  const loadBalance = async (uid: string) => {
    const { data } = await supabase
      .from('profiles')
      .select('balance')
      .eq('id', uid)
      .single();

    if (data) {
      setUserBalance(parseFloat(String(data.balance || 0)));
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const MESSAGE_COST = 0.1; // $0.10 per message

  const handleSendMessage = async () => {
    if (!userId) {
      toast.error("Please login to chat");
      return;
    }
    if (!newMessage.trim()) {
      toast.error("Please enter a message");
      return;
    }
    if (userBalance < MESSAGE_COST) {
      toast.error(`Insufficient balance. Need $${MESSAGE_COST} to send a message.`);
      return;
    }

    setSending(true);
    const messageText = newMessage.trim();
    
    // Optimistic update - show message immediately
    const optimisticMessage: ChatMessage = {
      id: `temp-${Date.now()}`,
      sender_id: userId,
      message: messageText,
      gift_amount: 0,
      gift_recipient_id: null,
      created_at: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, optimisticMessage]);
    setNewMessage("");
    setTimeout(scrollToBottom, 50);
    
    try {
      // Deduct $0.1 fee
      const newBalance = userBalance - MESSAGE_COST;
      await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);
      setUserBalance(newBalance);

      // Send message
      const { data, error } = await supabase.from('chat_messages').insert({
        sender_id: userId,
        message: messageText,
        gift_amount: 0,
        gift_recipient_id: null
      }).select().single();

      if (error) throw error;
      
      // Replace optimistic message with real one
      if (data) {
        setMessages(prev => prev.map(msg => 
          msg.id === optimisticMessage.id ? (data as ChatMessage) : msg
        ));
      }

      toast.success(`Sent! (-$${MESSAGE_COST})`);
    } catch (error) {
      // Remove optimistic message on error
      setMessages(prev => prev.filter(msg => msg.id !== optimisticMessage.id));
      toast.error("Failed to send message");
    }
    setSending(false);
  };

  const handleSendGift = async () => {
    if (!userId) {
      toast.error("Please login to send gifts");
      return;
    }
    const amount = parseFloat(giftAmount);
    if (!amount || amount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    if (!giftRecipient.trim()) {
      toast.error("Enter recipient ID or email");
      return;
    }
    const GIFT_FEE = 0.1;
    if (userBalance < amount + GIFT_FEE) {
      toast.error(`Insufficient balance. Need $${amount + GIFT_FEE} (gift + $0.1 fee)`);
      return;
    }

    setSending(true);
    try {
      // Find recipient
      const { data: recipient } = await supabase
        .from('profiles')
        .select('id, balance')
        .or(`id.eq.${giftRecipient},email.ilike.%${giftRecipient}%`)
        .limit(1)
        .single();

      if (!recipient) {
        toast.error("Recipient not found");
        setSending(false);
        return;
      }

      if (recipient.id === userId) {
        toast.error("Cannot send gift to yourself");
        setSending(false);
        return;
      }

      // Deduct from sender ($0.1 fee + gift amount)
      const GIFT_FEE = 0.1;
      const newSenderBalance = userBalance - amount - GIFT_FEE;
      await supabase.from('profiles').update({ balance: newSenderBalance }).eq('id', userId);
      setUserBalance(newSenderBalance);

      // Add to recipient
      const newRecipientBalance = parseFloat(String(recipient.balance || 0)) + amount;
      await supabase.from('profiles').update({ balance: newRecipientBalance }).eq('id', recipient.id);

      // Record gift message
      await supabase.from('chat_messages').insert({
        sender_id: userId,
        message: `🎁 Sent $${formatNumber(amount, 2)} gift!`,
        gift_amount: amount,
        gift_recipient_id: recipient.id
      });

      setGiftAmount("");
      setGiftRecipient("");
      setShowGiftForm(false);
      toast.success(`Gift sent! $${formatNumber(amount, 2)} to user`);
    } catch (error) {
      toast.error("Failed to send gift");
    }
    setSending(false);
  };

  const handleSendEmojiGift = async (gift: GiftItem) => {
    if (!userId || !selectedGiftTarget) {
      toast.error("Please select a recipient");
      return;
    }

    if (userBalance < gift.price) {
      toast.error(`Insufficient balance. Need $${gift.price}`);
      return;
    }

    setSending(true);
    try {
      // Get recipient balance
      const { data: recipient } = await supabase
        .from('profiles')
        .select('id, balance')
        .eq('id', selectedGiftTarget.id)
        .single();

      if (!recipient) {
        toast.error("Recipient not found");
        setSending(false);
        return;
      }

      // Deduct from sender
      const newSenderBalance = userBalance - gift.price;
      await supabase.from('profiles').update({ balance: newSenderBalance }).eq('id', userId);
      setUserBalance(newSenderBalance);

      // Add resale value to recipient (80% of gift price)
      const resaleValue = gift.price * 0.8;
      const newRecipientBalance = parseFloat(String(recipient.balance || 0)) + resaleValue;
      await supabase.from('profiles').update({ balance: newRecipientBalance }).eq('id', recipient.id);

      // Record gift transaction
      await supabase.from('gift_transactions').insert({
        sender_id: userId,
        recipient_id: recipient.id,
        gift_item_id: gift.id,
        total_value: gift.price,
        commission: gift.price * 0.2,
        transaction_type: 'send'
      });

      // Add to recipient's inventory
      const { data: existingGift } = await supabase
        .from('user_gifts')
        .select('*')
        .eq('user_id', recipient.id)
        .eq('gift_item_id', gift.id)
        .maybeSingle();

      if (existingGift) {
        await supabase
          .from('user_gifts')
          .update({ quantity: (existingGift.quantity || 1) + 1 })
          .eq('id', existingGift.id);
      } else {
        await supabase.from('user_gifts').insert({
          user_id: recipient.id,
          gift_item_id: gift.id,
          sender_id: userId,
          quantity: 1
        });
      }

      // Record gift message in chat
      await supabase.from('chat_messages').insert({
        sender_id: userId,
        message: `${gift.emoji} Sent ${gift.name} gift to @${selectedGiftTarget.shortId}!`,
        gift_amount: gift.price,
        gift_recipient_id: recipient.id
      });

      setShowGiftPicker(false);
      setSelectedGiftTarget(null);
      toast.success(`${gift.emoji} ${gift.name} sent to @${selectedGiftTarget.shortId}!`);
    } catch (error) {
      toast.error("Failed to send gift");
    }
    setSending(false);
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Theme toggle handler: default → dark → transparent
  const handleThemeClick = () => {
    if (showTransparencySlider) {
      setShowTransparencySlider(false);
      return;
    }
    
    let nextTheme: ChatTheme;
    switch (chatTheme) {
      case 'default':
        nextTheme = 'dark';
        break;
      case 'dark':
        nextTheme = 'transparent';
        setShowTransparencySlider(true);
        break;
      case 'transparent':
        nextTheme = 'default';
        break;
      default:
        nextTheme = 'default';
    }
    setChatTheme(nextTheme);
    localStorage.setItem('chat-theme', nextTheme);
  };

  const handleTransparencyChange = (value: number[]) => {
    setTransparency(value[0]);
    localStorage.setItem('chat-transparency', String(value[0]));
  };

  // Get theme classes - matches app theme with premium glass effects
  const getThemeStyles = () => {
    switch (chatTheme) {
      case 'dark':
        return {
          bg: 'bg-background/98 backdrop-blur-2xl',
          text: 'text-foreground',
          border: 'border-border/60',
          header: 'bg-gradient-to-r from-card/80 to-card/60'
        };
      case 'transparent':
        return {
          bg: '',
          text: 'text-foreground',
          border: 'border-border/30',
          customBg: `hsla(0, 0%, 8%, ${transparency / 100})`,
          header: 'bg-white/5'
        };
      default:
        return {
          bg: 'bg-gradient-to-b from-card to-card/95 backdrop-blur-2xl',
          text: 'text-foreground',
          border: 'border-border/40',
          header: 'bg-gradient-to-r from-card/60 to-transparent'
        };
    }
  };

  const themeStyles = getThemeStyles();

  // Drag handlers - FIXED: correct direction, no animation, stays in bounds
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setHasDragged(false);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      left: position.left,
      bottom: position.bottom
    };
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    setIsDragging(true);
    setHasDragged(false);
    dragStartRef.current = {
      mouseX: touch.clientX,
      mouseY: touch.clientY,
      left: position.left,
      bottom: position.bottom
    };
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Only open if we didn't drag
    if (!hasDragged) {
      setIsOpen(true);
    }
    setHasDragged(false);
  };

  useEffect(() => {
    if (!isDragging) return;

    const BUBBLE_SIZE = 48;
    const MARGIN = 8;

    const updatePosition = (clientX: number, clientY: number) => {
      if (!dragStartRef.current) return;
      
      // Calculate delta (how much mouse moved)
      const deltaX = clientX - dragStartRef.current.mouseX;
      const deltaY = clientY - dragStartRef.current.mouseY;
      
      // Mark as dragged if moved more than 5px
      if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
        setHasDragged(true);
      }
      
      // New position: left increases when moving right, bottom decreases when moving down
      let newLeft = dragStartRef.current.left + deltaX;
      let newBottom = dragStartRef.current.bottom - deltaY;
      
      // Clamp to screen bounds
      const maxLeft = window.innerWidth - BUBBLE_SIZE - MARGIN;
      const maxBottom = window.innerHeight - BUBBLE_SIZE - MARGIN;
      
      newLeft = Math.max(MARGIN, Math.min(maxLeft, newLeft));
      newBottom = Math.max(MARGIN, Math.min(maxBottom, newBottom));
      
      setPosition({ left: newLeft, bottom: newBottom });
    };

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      updatePosition(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const touch = e.touches[0];
      updatePosition(touch.clientX, touch.clientY);
    };

    const handleEnd = () => {
      setIsDragging(false);
      dragStartRef.current = null;
    };

    // Add listeners with passive: false for touch to prevent scroll
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleEnd);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
    };
  }, [isDragging]);

  // Don't render if chat is disabled
  if (!chatEnabled) return null;

  if (!isOpen) {
    return (
      <button
        onClick={handleClick}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        aria-label="Open chat"
        style={{ 
          left: `${position.left}px`, 
          bottom: `${position.bottom}px`,
        }}
        className={`fixed z-50 w-11 h-11 rounded-xl flex items-center justify-center touch-none select-none
          bg-card border border-border/50 shadow-md
          ${isDragging ? 'scale-105 cursor-grabbing' : 'cursor-pointer active:scale-95'}
        `}
      >
        <MessageCircle className="w-5 h-5 text-primary" />
        
        {/* Simple badge */}
        {messages.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-red-500 rounded-full text-[9px] flex items-center justify-center text-white font-semibold">
            {Math.min(messages.length, 99)}
          </span>
        )}
      </button>
    );
  }

  const chatContent = (
    <div 
      className={`flex flex-col ${themeStyles.bg} ${themeStyles.text} ${isFullscreen ? 'h-full' : 'h-[480px]'}`}
      style={chatTheme === 'transparent' ? { backgroundColor: themeStyles.customBg } : undefined}
    >
      {/* Header - Compact */}
      <div 
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        className={`flex items-center justify-between px-2 py-1.5 border-b ${themeStyles.border} cursor-grab active:cursor-grabbing select-none`}
      >
        <button 
          onClick={(e) => { e.stopPropagation(); handleThemeClick(); }}
          className="flex items-center gap-1.5"
          title="Click to change theme"
        >
          <div className="relative">
            <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center">
              <MessageCircle className="w-4 h-4 text-primary" />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 px-1 py-0.5 bg-emerald-500 rounded text-[7px] font-bold text-white">
              $0.1
            </span>
          </div>
          {chatTheme !== 'default' && (
            <div className={`w-1.5 h-1.5 rounded-full ${chatTheme === 'dark' ? 'bg-violet-400' : 'bg-amber-400'}`} />
          )}
        </button>
        <div className="flex items-center gap-1">
          <div className="px-1.5 py-0.5 rounded-md bg-primary/10">
            <span className="text-[10px] font-bold text-primary tabular-nums">${formatNumber(userBalance, 2)}</span>
          </div>
          <button 
            onClick={(e) => { e.stopPropagation(); setIsFullscreen(!isFullscreen); }} 
            className="w-6 h-6 flex items-center justify-center rounded-md bg-muted/30 hover:bg-muted/50" 
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-muted-foreground" /> : <Maximize2 className="w-3.5 h-3.5 text-muted-foreground" />}
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); setIsOpen(false); }} 
            className="w-6 h-6 flex items-center justify-center rounded-md bg-muted/30 hover:bg-destructive/20 hover:text-destructive" 
            aria-label="Close chat"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Transparency Slider */}
      {showTransparencySlider && chatTheme === 'transparent' && (
        <div className="px-3 py-2 border-b border-border/20 bg-muted/20">
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-muted-foreground">Opacity</span>
            <Slider
              value={[transparency]}
              onValueChange={handleTransparencyChange}
              min={10}
              max={95}
              step={5}
              className="flex-1"
            />
            <span className="text-[10px] font-medium tabular-nums w-8">{transparency}%</span>
          </div>
        </div>
      )}

      {/* Gift Drop System - Pinned at top */}
      <GiftDropSystem 
        userId={userId} 
        userBalance={userBalance}
        onBalanceUpdate={setUserBalance}
      />

      {/* Messages - Messenger Style */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-6">
            <MessageCircle className="w-8 h-8 text-primary/30 mb-2" />
            <p className="text-xs text-muted-foreground">No messages yet</p>
            <p className="text-[10px] text-muted-foreground/60 mt-1">$0.1 per message</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.sender_id === userId;
            const isGift = msg.gift_amount > 0;
            const prevMsg = messages[index - 1];
            const nextMsg = messages[index + 1];
            const showSender = !prevMsg || prevMsg.sender_id !== msg.sender_id;
            const isLastInGroup = !nextMsg || nextMsg.sender_id !== msg.sender_id;
            const displayName = msg.sender_name || msg.sender_email?.split('@')[0] || msg.sender_id.slice(0, 8);
            const initials = displayName.slice(0, 2).toUpperCase();
            
            // Generate consistent color based on sender_id
            const colorIndex = msg.sender_id.charCodeAt(0) % 5;
            const avatarColors = [
              'from-violet-500 to-purple-600',
              'from-blue-500 to-cyan-500',
              'from-emerald-500 to-teal-500',
              'from-orange-500 to-amber-500',
              'from-pink-500 to-rose-500'
            ];
            const avatarGradient = avatarColors[colorIndex];
            
            return (
              <div
                key={msg.id}
                className={`flex ${isMe ? 'justify-end' : 'justify-start'} ${showSender ? 'mt-3' : 'mt-0.5'}`}
              >
                {/* Avatar for others - only show for last message in group */}
                {!isMe && (
                  <div className="flex-shrink-0 mr-1.5 self-end mb-1">
                    {isLastInGroup ? (
                      msg.sender_avatar ? (
                        <img 
                          src={msg.sender_avatar} 
                          alt={displayName}
                          className="w-6 h-6 rounded-full object-cover ring-1 ring-border"
                        />
                      ) : (
                        <div className={`w-6 h-6 rounded-full bg-gradient-to-br ${avatarGradient} flex items-center justify-center ring-1 ring-white/10`}>
                          <span className="text-[9px] font-bold text-white">
                            {initials}
                          </span>
                        </div>
                      )
                    ) : (
                      <div className="w-6" /> /* Spacer for alignment */
                    )}
                  </div>
                )}
                
                <div className="max-w-[75%] min-w-0">
                  {/* Sender name - only show for first message in group */}
                  {!isMe && showSender && (
                    <div className="flex items-center gap-1 mb-0.5 ml-1">
                      <span className="text-[10px] text-muted-foreground font-medium truncate max-w-[120px]">
                        {displayName}
                      </span>
                    </div>
                  )}
                  
                  {/* Message bubble with actions */}
                  <div className="flex items-end gap-0.5 group">
                    {/* Message bubble */}
                    <div 
                      className={`relative px-3 py-2 ${
                        isMe 
                          ? `bg-primary text-primary-foreground ${isLastInGroup ? 'rounded-2xl rounded-br-md' : 'rounded-2xl'}`
                          : isGift 
                            ? `bg-gradient-to-r from-amber-500/20 to-orange-500/10 border border-amber-500/30 ${isLastInGroup ? 'rounded-2xl rounded-bl-md' : 'rounded-2xl'}`
                            : `bg-muted/70 ${isLastInGroup ? 'rounded-2xl rounded-bl-md' : 'rounded-2xl'}`
                      }`}
                    >
                      {/* Gift indicator */}
                      {isGift && (
                        <div className="flex items-center gap-1 text-amber-500 text-[10px] font-semibold mb-0.5">
                          <Gift className="w-3 h-3" />
                          <span>${formatNumber(msg.gift_amount, 2)}</span>
                        </div>
                      )}
                      
                      {/* Message text */}
                      <p className="text-[13px] leading-relaxed break-words whitespace-pre-wrap">
                        {msg.message}
                      </p>
                    </div>
                    
                    {/* Actions for others' messages - right side of bubble */}
                    {!isMe && (
                      <div className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity flex gap-0.5 mb-1">
                        <button
                          onClick={() => {
                            setSelectedGiftTarget({ id: msg.sender_id, shortId: displayName.slice(0, 8) });
                            setShowGiftPicker(true);
                          }}
                          className="w-5 h-5 rounded-full bg-amber-500/20 hover:bg-amber-500/40 flex items-center justify-center"
                          title="Send Gift"
                        >
                          <Gift className="w-2.5 h-2.5 text-amber-500" />
                        </button>
                        <button
                          onClick={() => {
                            setReplyingTo(msg);
                            setNewMessage(`@${displayName} `);
                          }}
                          className="w-5 h-5 rounded-full bg-muted/60 hover:bg-muted flex items-center justify-center"
                          title="Reply"
                        >
                          <Reply className="w-2.5 h-2.5 text-muted-foreground" />
                        </button>
                      </div>
                    )}
                  </div>
                  
                  {/* Time - only show for last message in group */}
                  {isLastInGroup && (
                    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} mt-0.5 ${isMe ? 'mr-1' : 'ml-1'}`}>
                      <span className="text-[9px] text-muted-foreground/50">
                        {formatTime(msg.created_at)}
                      </span>
                    </div>
                  )}
                </div>
                
                {/* Avatar for me - only show for last message in group */}
                {isMe && (
                  <div className="flex-shrink-0 ml-1.5 self-end mb-1">
                    {isLastInGroup ? (
                      <div className="w-6 h-6 rounded-full bg-primary/80 flex items-center justify-center ring-1 ring-primary/20">
                        <span className="text-[9px] font-bold text-primary-foreground">Me</span>
                      </div>
                    ) : (
                      <div className="w-6" /> /* Spacer for alignment */
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Gift Emoji Picker */}
      {showGiftPicker && (
        <div className="p-2 border-t border-border/20 bg-amber-500/5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] text-muted-foreground">
              {selectedGiftTarget 
                ? <>Send gift to <span className="font-semibold text-amber-500">@{selectedGiftTarget.shortId}</span></>
                : <span className="font-semibold text-amber-500">Select a user from chat to send gift</span>
              }
            </span>
            <button
              onClick={() => {
                setShowGiftPicker(false);
                setSelectedGiftTarget(null);
              }}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {selectedGiftTarget ? (
            <div className="grid grid-cols-5 gap-1.5">
              {giftItems.map((gift) => (
                <button
                  key={gift.id}
                  onClick={() => handleSendEmojiGift(gift)}
                  disabled={sending || userBalance < gift.price}
                  className={`flex flex-col items-center p-1.5 rounded-lg transition-all
                    ${userBalance >= gift.price 
                      ? 'hover:bg-amber-500/20 hover:scale-110' 
                      : 'opacity-40 cursor-not-allowed'
                    }
                    ${gift.rarity === 'legendary' ? 'bg-amber-500/10' : ''}
                    ${gift.rarity === 'mythic' ? 'bg-purple-500/10' : ''}
                  `}
                  title={`${gift.name} - $${gift.price}`}
                >
                  <span className="text-lg">{gift.emoji}</span>
                  <span className="text-[8px] text-muted-foreground">${gift.price}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-muted-foreground text-center py-2">
              Tap the <Gift className="w-3 h-3 inline text-amber-500" /> icon next to a message to send a gift
            </p>
          )}
        </div>
      )}

      {/* Reply indicator */}
      {replyingTo && (
        <div className="px-2 py-1 border-t border-border/20 bg-muted/30 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <Reply className="w-3 h-3" />
            <span>Replying to <span className="font-semibold">@{replyingTo.sender_id.slice(0, 6)}</span></span>
          </div>
          <button onClick={() => {
            setReplyingTo(null);
            setNewMessage("");
          }}>
            <X className="w-3 h-3 text-muted-foreground hover:text-foreground" />
          </button>
        </div>
      )}

      {/* Gift Form - Simple */}
      {showGiftForm && (
        <div className="p-2 border-t border-border/20 bg-amber-500/5">
          <div className="flex gap-1.5 mb-1.5">
            <Input
              placeholder="User ID"
              value={giftRecipient}
              onChange={(e) => setGiftRecipient(e.target.value)}
              className="flex-1 h-7 text-[11px] bg-muted/30 rounded-md"
            />
            <Input
              type="number"
              placeholder="$"
              value={giftAmount}
              onChange={(e) => setGiftAmount(e.target.value)}
              className="w-16 h-7 text-[11px] bg-muted/30 rounded-md"
            />
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => setShowGiftForm(false)} className="flex-1 h-6 text-[10px]">
              Cancel
            </Button>
            <Button size="sm" onClick={handleSendGift} disabled={sending} className="flex-1 h-6 text-[10px] bg-amber-500 hover:bg-amber-600 text-white">
              Send
            </Button>
          </div>
        </div>
      )}

      {/* Input - Messenger Style */}
      <div className="p-2 border-t border-border/20 bg-card/50">
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (!userId) {
                toast.error("Please login to send gifts");
                return;
              }
              setShowGiftPicker(!showGiftPicker);
              setShowGiftForm(false);
            }}
            aria-label="Toggle gift picker"
            className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all
              ${showGiftPicker 
                ? 'bg-amber-500 text-white scale-110' 
                : 'bg-muted/50 text-amber-500 hover:bg-amber-500/20'
              }`}
          >
            <Gift className="w-4 h-4" />
          </button>
          
          <div className="flex-1 relative">
            <Input
              placeholder={replyingTo ? `Reply to @${replyingTo.sender_id.slice(0, 6)}...` : "Message..."}
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
              className="h-9 text-sm bg-muted/30 border-0 rounded-full px-4 pr-10 focus-visible:ring-1 focus-visible:ring-primary/50"
            />
            {newMessage.trim() && (
              <Button 
                onClick={handleSendMessage} 
                disabled={sending} 
                size="icon" 
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-primary hover:bg-primary/90" 
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
        
        {/* Cost indicator */}
        <div className="flex justify-center mt-1">
          <span className="text-[9px] text-muted-foreground/50">$0.1 per message</span>
        </div>
      </div>
    </div>
  );

  if (isFullscreen) {
    return (
      <Dialog open={true} onOpenChange={() => setIsFullscreen(false)}>
        <DialogContent className="max-w-lg h-[70vh] p-0">
          <DialogTitle className="sr-only">Chat Window</DialogTitle>
          {chatContent}
        </DialogContent>
      </Dialog>
    );
  }

  // Calculate safe position for chat window (w-72 = 288px width, 350px height)
  const CHAT_WIDTH = 288;
  const CHAT_HEIGHT = 350;
  const MARGIN = 8;
  
  const safeLeft = Math.min(position.left, window.innerWidth - CHAT_WIDTH - MARGIN);
  const safeBottom = Math.min(position.bottom, window.innerHeight - CHAT_HEIGHT - MARGIN);

  return (
    <div 
      style={{ 
        left: `${Math.max(MARGIN, safeLeft)}px`, 
        bottom: `${Math.max(MARGIN, safeBottom)}px` 
      }}
      className={`fixed z-50 w-72 rounded-xl overflow-hidden shadow-lg border ${themeStyles.border}`}
    >
      {chatContent}
    </div>
  );
});

ChatBubble.displayName = 'ChatBubble';