import { useState, useEffect, useRef, memo } from "react";
import { MessageCircle, X, Send, Gift, Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";

interface ChatMessage {
  id: string;
  sender_id: string;
  message: string;
  gift_amount: number;
  gift_recipient_id: string | null;
  created_at: string;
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
      .channel('chat-messages')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'chat_messages'
      }, (payload) => {
        setMessages(prev => [...prev, payload.new as ChatMessage]);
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
      .limit(50); // Reduced from 100 to 50 for performance

    if (data) {
      setMessages(data as ChatMessage[]);
      setTimeout(scrollToBottom, 100);
    }
  };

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

  const handleSendMessage = async () => {
    if (!userId) {
      toast.error("Please login to chat");
      return;
    }
    if (!newMessage.trim()) {
      toast.error("Please enter a message");
      return;
    }
    if (userBalance < 1) {
      toast.error("Insufficient balance. Need $1 to send a message.");
      return;
    }

    setSending(true);
    try {
      // Deduct $1 fee
      const newBalance = userBalance - 1;
      await supabase.from('profiles').update({ balance: newBalance }).eq('id', userId);
      setUserBalance(newBalance);

      // Send message
      await supabase.from('chat_messages').insert({
        sender_id: userId,
        message: newMessage.trim(),
        gift_amount: 0,
        gift_recipient_id: null
      });

      setNewMessage("");
      toast.success("Message sent! (-$1)");
    } catch (error) {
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
    if (userBalance < amount + 1) {
      toast.error(`Insufficient balance. Need $${amount + 1} (gift + $1 fee)`);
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

      // Deduct from sender ($1 fee + gift amount)
      const newSenderBalance = userBalance - amount - 1;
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

  // Get theme classes - matches app theme
  const getThemeStyles = () => {
    switch (chatTheme) {
      case 'dark':
        return {
          bg: 'bg-background/98 backdrop-blur-xl',
          text: 'text-foreground',
          border: 'border-border'
        };
      case 'transparent':
        return {
          bg: '',
          text: 'text-foreground',
          border: 'border-border/30',
          customBg: `hsla(0, 0%, 8%, ${transparency / 100})`
        };
      default:
        return {
          bg: 'bg-card/95 backdrop-blur-xl',
          text: 'text-foreground',
          border: 'border-border/50'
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
        className={`fixed z-50 w-12 h-12 rounded-2xl flex items-center justify-center shadow-xl touch-none select-none transition-all duration-200
          ${isDragging 
            ? 'scale-110 bg-primary shadow-2xl shadow-primary/40 cursor-grabbing' 
            : 'bg-gradient-to-br from-primary via-primary to-primary/80 hover:scale-105 hover:shadow-2xl hover:shadow-primary/30 cursor-pointer'
          }
          before:absolute before:inset-0 before:rounded-2xl before:bg-gradient-to-br before:from-white/20 before:to-transparent before:opacity-60
        `}
      >
        <MessageCircle className="w-5 h-5 text-primary-foreground drop-shadow-sm relative z-10" />
        {messages.length > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 bg-gradient-to-br from-red-500 to-red-600 rounded-full text-[10px] flex items-center justify-center text-white font-bold shadow-lg shadow-red-500/40 border-2 border-background">
            {Math.min(messages.length, 99)}
          </span>
        )}
        {/* Pulse ring effect */}
        <span className="absolute inset-0 rounded-2xl bg-primary/30 animate-ping opacity-30" style={{ animationDuration: '2s' }} />
      </button>
    );
  }

  const chatContent = (
    <div 
      className={`flex flex-col ${themeStyles.bg} ${themeStyles.text} ${isFullscreen ? 'h-full' : 'h-[380px]'}`}
      style={chatTheme === 'transparent' ? { backgroundColor: themeStyles.customBg } : undefined}
    >
      {/* Header - Draggable Area */}
      <div 
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        className={`flex items-center justify-between px-3 py-2.5 border-b ${themeStyles.border} cursor-grab active:cursor-grabbing select-none`}
      >
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center">
            <MessageCircle className="w-3.5 h-3.5 text-primary" />
          </div>
          <div>
            <button 
              onClick={(e) => { e.stopPropagation(); handleThemeClick(); }}
              className="font-semibold text-sm hover:text-primary transition-colors"
              title="Click to change theme"
            >
              Chat
              {chatTheme !== 'default' && (
                <span className="ml-1 text-[9px] opacity-60">
                  {chatTheme === 'dark' ? '◐' : `${transparency}%`}
                </span>
              )}
            </button>
            <p className="text-[9px] text-muted-foreground -mt-0.5">$1 per message</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1.5 rounded-lg bg-primary/10 border border-primary/20">
            <span className="text-[11px] font-semibold text-primary tabular-nums">${formatNumber(userBalance, 2)}</span>
          </div>
          <button 
            onClick={(e) => { e.stopPropagation(); setIsFullscreen(!isFullscreen); }} 
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-muted/50 hover:bg-muted active:scale-95 transition-all" 
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 text-foreground/70" /> : <Maximize2 className="w-4 h-4 text-foreground/70" />}
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); setIsOpen(false); }} 
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-muted/50 hover:bg-destructive/20 hover:text-destructive active:scale-95 transition-all" 
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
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

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-8">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mb-3">
              <MessageCircle className="w-6 h-6 text-primary/60" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">No messages yet</p>
            <p className="text-xs text-muted-foreground/70 mt-1">Start the conversation!</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender_id === userId ? 'items-end' : 'items-start'}`}
            >
              <div className={`max-w-[85%] rounded-xl px-3 py-2 ${
                msg.sender_id === userId 
                  ? 'bg-primary text-primary-foreground rounded-br-sm' 
                  : msg.gift_amount > 0 
                    ? 'bg-amber-500/15 border border-amber-500/25 rounded-bl-sm' 
                    : 'bg-muted/60 rounded-bl-sm'
              }`}>
                {msg.gift_amount > 0 && (
                  <div className="flex items-center gap-1 text-amber-400 text-[10px] font-medium mb-0.5">
                    <Gift className="w-2.5 h-2.5" />
                    ${formatNumber(msg.gift_amount, 2)}
                  </div>
                )}
                <p className="text-xs break-words leading-relaxed">{msg.message}</p>
              </div>
              <span className="text-[9px] text-muted-foreground/70 mt-1 px-1">
                {msg.sender_id.slice(0, 4)}... • {formatTime(msg.created_at)}
              </span>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Gift Form */}
      {showGiftForm && (
        <div className="p-3 border-t border-border/30 bg-amber-500/5">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-6 h-6 rounded-lg bg-amber-500/20 flex items-center justify-center">
              <Gift className="w-3 h-3 text-amber-400" />
            </div>
            <span className="text-xs font-semibold">Send Gift</span>
          </div>
          <div className="flex gap-2 mb-2">
            <Input
              placeholder="User ID or email"
              value={giftRecipient}
              onChange={(e) => setGiftRecipient(e.target.value)}
              className="flex-1 h-9 text-xs bg-muted/30 border-border/50 rounded-lg"
            />
            <Input
              type="number"
              placeholder="$"
              value={giftAmount}
              onChange={(e) => setGiftAmount(e.target.value)}
              className="w-20 h-9 text-xs bg-muted/30 border-border/50 rounded-lg tabular-nums"
            />
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setShowGiftForm(false)} className="flex-1 h-8 text-xs">
              Cancel
            </Button>
            <Button size="sm" onClick={handleSendGift} disabled={sending} className="flex-1 h-8 text-xs bg-amber-500 hover:bg-amber-600 text-white">
              {sending ? "Sending..." : "Send Gift"}
            </Button>
          </div>
        </div>
      )}

      {/* Input */}
      <div className="p-2.5 border-t border-border/30">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowGiftForm(!showGiftForm)}
            aria-label="Toggle gift form"
            className={`p-2 rounded-xl transition-all ${showGiftForm ? 'bg-amber-500/20 text-amber-400' : 'bg-muted/50 hover:bg-muted text-muted-foreground'}`}
          >
            <Gift className="w-4 h-4" />
          </button>
          <Input
            placeholder="Type a message..."
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
            className="flex-1 h-9 text-xs bg-muted/30 border-0 rounded-xl focus:ring-1 focus:ring-primary/50"
          />
          <Button 
            onClick={handleSendMessage} 
            disabled={sending || !newMessage.trim()} 
            size="icon" 
            className="h-9 w-9 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-40" 
            aria-label="Send message"
          >
            <Send className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );

  if (isFullscreen) {
    return (
      <Dialog open={true} onOpenChange={() => setIsFullscreen(false)}>
        <DialogContent className="max-w-lg h-[70vh] p-0">
          {chatContent}
        </DialogContent>
      </Dialog>
    );
  }

  // Calculate safe position for chat window (288px width, 400px height)
  const CHAT_WIDTH = 288;
  const CHAT_HEIGHT = 400;
  const MARGIN = 8;
  
  const safeLeft = Math.min(position.left, window.innerWidth - CHAT_WIDTH - MARGIN);
  const safeBottom = Math.min(position.bottom, window.innerHeight - CHAT_HEIGHT - MARGIN);

  return (
    <div 
      style={{ 
        left: `${Math.max(MARGIN, safeLeft)}px`, 
        bottom: `${Math.max(MARGIN, safeBottom)}px` 
      }}
      className={`fixed z-50 w-72 rounded-2xl overflow-hidden shadow-2xl shadow-black/20 border ${themeStyles.border}`}
    >
      {chatContent}
    </div>
  );
});

ChatBubble.displayName = 'ChatBubble';