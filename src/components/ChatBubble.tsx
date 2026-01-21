import { useState, useEffect, useRef, memo } from "react";
import { MessageCircle, X, Send, Gift, Maximize2, Minimize2, Move } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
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
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; left: number; bottom: number } | null>(null);
  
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

  // Drag handlers - FIXED: correct direction, no animation, stays in bounds
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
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
    dragStartRef.current = {
      mouseX: touch.clientX,
      mouseY: touch.clientY,
      left: position.left,
      bottom: position.bottom
    };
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
        onClick={() => !isDragging && setIsOpen(true)}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        aria-label="Open chat"
        style={{ 
          left: `${position.left}px`, 
          bottom: `${position.bottom}px`,
          cursor: isDragging ? 'grabbing' : 'grab'
        }}
        className="fixed z-50 w-10 h-10 bg-primary/80 backdrop-blur-sm rounded-full flex items-center justify-center shadow-lg hover:bg-primary/90 touch-none select-none"
      >
        <MessageCircle className="w-5 h-5 text-primary-foreground" />
        {messages.length > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-danger rounded-full text-[9px] flex items-center justify-center text-white font-bold">
            {Math.min(messages.length, 99)}
          </span>
        )}
      </button>
    );
  }

  const chatContent = (
    <div className={`flex flex-col bg-card/95 backdrop-blur-md ${isFullscreen ? 'h-full' : 'h-[400px]'}`}>
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-border/50">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-primary" />
          <span className="font-medium text-sm">Chat</span>
          <span className="text-[10px] text-muted-foreground">($1/msg)</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[10px] text-muted-foreground">${formatNumber(userBalance, 2)}</span>
          <button onClick={() => setIsFullscreen(!isFullscreen)} className="p-1 hover:bg-secondary/80 rounded" aria-label="Toggle fullscreen">
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button onClick={() => setIsOpen(false)} className="p-1 hover:bg-secondary/80 rounded" aria-label="Close chat">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.sender_id === userId ? 'items-end' : 'items-start'}`}
          >
            <div className={`max-w-[85%] rounded-lg px-2.5 py-1.5 ${
              msg.sender_id === userId 
                ? 'bg-primary text-primary-foreground' 
                : msg.gift_amount > 0 
                  ? 'bg-amber-500/20 border border-amber-500/30' 
                  : 'bg-secondary/80'
            }`}>
              {msg.gift_amount > 0 && (
                <div className="flex items-center gap-1 text-amber-400 text-[10px] mb-0.5">
                  <Gift className="w-2.5 h-2.5" />
                  ${formatNumber(msg.gift_amount, 2)}
                </div>
              )}
              <p className="text-xs break-words">{msg.message}</p>
            </div>
            <span className="text-[9px] text-muted-foreground mt-0.5">
              {msg.sender_id.slice(0, 4)}... • {formatTime(msg.created_at)}
            </span>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Gift Form */}
      {showGiftForm && (
        <div className="p-2 border-t border-border/50 bg-secondary/30">
          <div className="flex items-center gap-1.5 mb-2">
            <Gift className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-xs font-medium">Send Gift</span>
          </div>
          <div className="flex gap-1.5 mb-2">
            <Input
              placeholder="User ID or email"
              value={giftRecipient}
              onChange={(e) => setGiftRecipient(e.target.value)}
              className="flex-1 h-8 text-xs"
            />
            <Input
              type="number"
              placeholder="$"
              value={giftAmount}
              onChange={(e) => setGiftAmount(e.target.value)}
              className="w-16 h-8 text-xs"
            />
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setShowGiftForm(false)} className="flex-1 h-7 text-xs">
              Cancel
            </Button>
            <Button size="sm" onClick={handleSendGift} disabled={sending} className="flex-1 h-7 text-xs bg-amber-500 hover:bg-amber-600">
              {sending ? "..." : "Send"}
            </Button>
          </div>
        </div>
      )}

      {/* Input */}
      <div className="p-2 border-t border-border/50">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowGiftForm(!showGiftForm)}
            aria-label="Toggle gift form"
            className={`p-1.5 rounded-lg transition-colors ${showGiftForm ? 'bg-amber-500/20 text-amber-400' : 'bg-secondary/80 hover:bg-secondary'}`}
          >
            <Gift className="w-4 h-4" />
          </button>
          <Input
            placeholder="Message... ($1)"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
            className="flex-1 h-8 text-xs"
          />
          <Button onClick={handleSendMessage} disabled={sending} size="icon" className="h-8 w-8" aria-label="Send message">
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

  return (
    <div 
      style={{ left: `${position.left}px`, bottom: `${position.bottom}px` }}
      className="fixed z-50 w-72 rounded-xl overflow-hidden shadow-2xl border border-border/50"
    >
      {chatContent}
    </div>
  );
});

ChatBubble.displayName = 'ChatBubble';