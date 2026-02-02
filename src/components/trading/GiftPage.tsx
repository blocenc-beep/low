import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { ArrowLeft, Gift, Search, Minus, Plus, Check, Package, Send, Loader2, X } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";

interface GiftItem {
  id: string;
  emoji: string;
  name: string;
  price: number;
  resale_value: number;
  rarity: string;
  sort_order: number;
}

interface UserGift {
  id: string;
  gift_item_id: string;
  quantity: number;
  sender_email: string | null;
}

interface GiftPageProps {
  userId: string;
  userEmail?: string;
  balance: number;
  onClose: () => void;
  onSuccess?: () => void;
}

const rarityColors: Record<string, string> = {
  common: "gift-common",
  rare: "gift-rare",
  epic: "gift-epic",
  legendary: "gift-legendary",
  mythic: "gift-mythic",
};

const rarityBorders: Record<string, string> = {
  common: "border-slate-400/30",
  rare: "border-purple-500/40",
  epic: "border-pink-500/40",
  legendary: "border-amber-500/50",
  mythic: "border-pink-500/60",
};

export const GiftPage = ({
  userId,
  userEmail,
  balance,
  onClose,
  onSuccess,
}: GiftPageProps) => {
  const [activeTab, setActiveTab] = useState<"collection" | "send">("send");
  const [giftItems, setGiftItems] = useState<GiftItem[]>([]);
  const [userGifts, setUserGifts] = useState<UserGift[]>([]);
  const [selectedGift, setSelectedGift] = useState<GiftItem | null>(null);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientId, setRecipientId] = useState<string | null>(null);
  const [recipientFound, setRecipientFound] = useState<boolean | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [sending, setSending] = useState(false);
  const [selling, setSelling] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchingUser, setSearchingUser] = useState(false);
  
  // Search popup state
  const [showSearchPopup, setShowSearchPopup] = useState(false);
  const [searchPopupPosition, setSearchPopupPosition] = useState({ top: 0, left: 0 });
  const searchInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  
  // Chat users for suggestions
  const [chatUsers, setChatUsers] = useState<{ id: string; email: string; avatar_url: string | null }[]>([]);

  useEffect(() => {
    loadGiftItems();
    loadUserGifts();
    loadChatUsers();
  }, [userId]);
  
  // Load recent chat users for suggestions
  const loadChatUsers = async () => {
    // Get unique sender IDs from recent chat messages
    const { data: messages } = await supabase
      .from('chat_messages')
      .select('sender_id')
      .order('created_at', { ascending: false })
      .limit(100);
    
    if (!messages) return;
    
    // Get unique IDs excluding current user
    const uniqueIds = [...new Set(messages.map(m => m.sender_id))].filter(id => id !== userId);
    
    if (uniqueIds.length === 0) return;
    
    // Fetch profiles
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, email, avatar_url')
      .in('id', uniqueIds.slice(0, 10)); // Limit to 10 suggestions
    
    if (profiles) {
      setChatUsers(profiles);
    }
  };

  const loadGiftItems = async () => {
    const { data, error } = await supabase
      .from("gift_items")
      .select("*")
      .eq("is_active", true)
      .order("sort_order");

    if (data && !error) {
      setGiftItems(data as GiftItem[]);
    }
    setLoading(false);
  };

  const loadUserGifts = async () => {
    const { data, error } = await supabase
      .from("user_gifts")
      .select("*")
      .eq("user_id", userId);

    if (data && !error) {
      setUserGifts(data as UserGift[]);
    }
  };

  // Debounced email search
  useEffect(() => {
    if (!recipientEmail.trim() || recipientEmail.length < 3) {
      setRecipientFound(null);
      setRecipientId(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingUser(true);
      const { data, error } = await supabase
        .from("profiles")
        .select("id, email")
        .eq("email", recipientEmail.trim().toLowerCase())
        .maybeSingle();

      if (data && !error) {
        if (data.id === userId) {
          setRecipientFound(false);
          setRecipientId(null);
        } else {
          setRecipientFound(true);
          setRecipientId(data.id);
        }
      } else {
        setRecipientFound(false);
        setRecipientId(null);
      }
      setSearchingUser(false);
    }, 500);

    return () => clearTimeout(timer);
  }, [recipientEmail, userId]);

  const handleSendGift = async () => {
    if (!selectedGift || !recipientId) {
      toast.error("Select a gift and valid recipient");
      return;
    }

    const GIFT_FEE = 0.10;
    const totalCost = selectedGift.price * quantity + GIFT_FEE;

    if (balance < totalCost) {
      toast.error(`Need $${totalCost.toFixed(2)} (gift + $0.10 fee)`);
      return;
    }

    setSending(true);

    try {
      // 1. Deduct from sender
      const { error: balanceError } = await supabase
        .from("profiles")
        .update({ balance: balance - totalCost })
        .eq("id", userId);

      if (balanceError) throw balanceError;

      // 2. Check if recipient already has this gift type
      const { data: existingGift } = await supabase
        .from("user_gifts")
        .select("*")
        .eq("user_id", recipientId)
        .eq("gift_item_id", selectedGift.id)
        .maybeSingle();

      if (existingGift) {
        await supabase
          .from("user_gifts")
          .update({ quantity: (existingGift as UserGift).quantity + quantity })
          .eq("id", (existingGift as UserGift).id);
      } else {
        await supabase.from("user_gifts").insert({
          user_id: recipientId,
          gift_item_id: selectedGift.id,
          sender_id: userId,
          sender_email: userEmail || "Unknown",
          quantity: quantity,
        });
      }

      // 3. Record transaction
      await supabase.from("gift_transactions").insert({
        sender_id: userId,
        recipient_id: recipientId,
        gift_item_id: selectedGift.id,
        quantity: quantity,
        total_value: selectedGift.price * quantity,
        commission: GIFT_FEE,
        transaction_type: "send",
      });

      toast.success(`${selectedGift.emoji} ${selectedGift.name} sent!`);
      setSelectedGift(null);
      setRecipientEmail("");
      setRecipientId(null);
      setRecipientFound(null);
      setQuantity(1);
      onSuccess?.();
    } catch (error) {
      console.error("Send gift error:", error);
      toast.error("Failed to send gift");
    }

    setSending(false);
  };

  const handleSellGift = async (userGift: UserGift, sellQuantity: number = 1) => {
    const item = giftItems.find((g) => g.id === userGift.gift_item_id);
    if (!item) return;

    const sellValue = item.resale_value * sellQuantity;
    const commission = (item.price - item.resale_value) * sellQuantity;

    setSelling(true);

    try {
      // 1. Add resale value to user balance
      const { error: balanceError } = await supabase
        .from("profiles")
        .update({ balance: balance + sellValue })
        .eq("id", userId);

      if (balanceError) throw balanceError;

      // 2. Update or remove from inventory
      if (userGift.quantity > sellQuantity) {
        await supabase
          .from("user_gifts")
          .update({ quantity: userGift.quantity - sellQuantity })
          .eq("id", userGift.id);
      } else {
        await supabase.from("user_gifts").delete().eq("id", userGift.id);
      }

      // 3. Record transaction
      await supabase.from("gift_transactions").insert({
        sender_id: userId,
        recipient_id: userId,
        gift_item_id: item.id,
        quantity: sellQuantity,
        total_value: sellValue,
        commission: commission,
        transaction_type: "sell",
      });

      toast.success(`Sold ${item.emoji} for $${sellValue.toFixed(2)}`);
      loadUserGifts();
      onSuccess?.();
    } catch (error) {
      console.error("Sell gift error:", error);
      toast.error("Failed to sell gift");
    }

    setSelling(false);
  };

  const handleSellAll = async () => {
    if (userGifts.length === 0) return;

    let totalValue = 0;
    let totalCommission = 0;

    for (const userGift of userGifts) {
      const item = giftItems.find((g) => g.id === userGift.gift_item_id);
      if (item) {
        totalValue += item.resale_value * userGift.quantity;
        totalCommission += (item.price - item.resale_value) * userGift.quantity;
      }
    }

    if (totalValue === 0) return;

    setSelling(true);

    try {
      // 1. Add total resale value to balance
      await supabase
        .from("profiles")
        .update({ balance: balance + totalValue })
        .eq("id", userId);

      // 2. Delete all user gifts
      await supabase.from("user_gifts").delete().eq("user_id", userId);

      // 3. Record transaction
      await supabase.from("gift_transactions").insert({
        sender_id: userId,
        recipient_id: userId,
        gift_item_id: giftItems[0]?.id || userGifts[0].gift_item_id,
        quantity: userGifts.reduce((sum, g) => sum + g.quantity, 0),
        total_value: totalValue,
        commission: totalCommission,
        transaction_type: "sell",
      });

      toast.success(`Sold all gifts for $${totalValue.toFixed(2)}!`);
      setUserGifts([]);
      onSuccess?.();
    } catch (error) {
      console.error("Sell all error:", error);
      toast.error("Failed to sell gifts");
    }

    setSelling(false);
  };

  // Calculate total inventory value
  const totalInventoryValue = userGifts.reduce((sum, ug) => {
    const item = giftItems.find((g) => g.id === ug.gift_item_id);
    return sum + (item?.resale_value || 0) * ug.quantity;
  }, 0);

  const totalGiftCount = userGifts.reduce((sum, ug) => sum + ug.quantity, 0);

  // Group gifts by rarity
  const groupedGifts = giftItems.reduce((acc, gift) => {
    const rarity = gift.rarity || "common";
    if (!acc[rarity]) acc[rarity] = [];
    acc[rarity].push(gift);
    return acc;
  }, {} as Record<string, GiftItem[]>);

  const rarityOrder = ["common", "rare", "epic", "legendary", "mythic"];

  return (
    <div className="fixed inset-0 bg-background z-50 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-border shrink-0">
        <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted/50">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <Gift className="w-5 h-5 text-amber-500" />
          <h1 className="text-xl font-bold">Gift Center</h1>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "collection" | "send")}
        className="flex-1 flex flex-col min-h-0"
      >
        <TabsList className="w-full bg-muted/30 rounded-none h-12 p-1 gap-1 shrink-0">
          <TabsTrigger
            value="collection"
            className="flex-1 data-[state=active]:bg-background rounded-lg gap-1.5 h-full"
          >
            <Package className="w-4 h-4" />
            My Collection
            {totalGiftCount > 0 && (
              <span className="text-xs bg-amber-500/20 text-amber-500 px-1.5 py-0.5 rounded-full">
                {totalGiftCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="send"
            className="flex-1 data-[state=active]:bg-background rounded-lg gap-1.5 h-full"
          >
            <Send className="w-4 h-4" />
            Send Gift
          </TabsTrigger>
        </TabsList>

        {/* Collection Tab */}
        <TabsContent value="collection" className="flex-1 m-0 overflow-hidden">
          <div className="h-full overflow-y-auto">
            <div className="p-4 pb-32">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : userGifts.length === 0 ? (
                <div className="text-center py-12">
                  <div className="text-5xl mb-4">🎁</div>
                  <p className="text-muted-foreground text-base">No gifts yet</p>
                  <p className="text-muted-foreground/60 text-sm mt-1">
                    Receive gifts from other users!
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Total Value Header */}
                  <div className="flex items-center justify-between bg-gradient-to-r from-amber-500/10 to-amber-600/5 rounded-2xl p-5 border border-amber-500/20">
                    <div>
                      <p className="text-sm text-muted-foreground">Total Value</p>
                      <p className="text-3xl font-bold text-amber-500">
                        ${formatNumber(totalInventoryValue, 2)}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        80% of purchase price
                      </p>
                    </div>
                    <Button
                      onClick={handleSellAll}
                      disabled={selling || totalInventoryValue === 0}
                      className="bg-amber-500 hover:bg-amber-600 text-black font-medium h-11 px-5"
                    >
                      {selling ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>Sell All</>
                      )}
                    </Button>
                  </div>

                  {/* Gift Grid - 3 columns for larger visible cards */}
                  <div className="grid grid-cols-3 gap-3">
                    {userGifts.map((ug) => {
                      const item = giftItems.find((g) => g.id === ug.gift_item_id);
                      if (!item) return null;

                      return (
                        <div
                          key={ug.id}
                          className={`gift-card relative flex flex-col items-center p-4 min-h-[140px] rounded-2xl bg-card border-2 ${rarityBorders[item.rarity]} ${rarityColors[item.rarity]} transition-all hover:scale-[1.02]`}
                        >
                          <span className="text-5xl mb-2">{item.emoji}</span>
                          <span className="text-[10px] text-muted-foreground truncate w-full text-center">
                            {item.name}
                          </span>
                          <span className="text-sm font-bold text-foreground mt-1">
                            x{ug.quantity}
                          </span>
                          <span className="text-xs text-emerald-400 mt-0.5">
                            ${formatNumber(item.resale_value * ug.quantity, 2)}
                          </span>
                          <button
                            onClick={() => handleSellGift(ug, 1)}
                            disabled={selling}
                            className="mt-2 w-full text-xs py-2 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors font-medium"
                          >
                            Sell 1
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Send Tab */}
        <TabsContent value="send" className="flex-1 m-0 overflow-hidden relative">
          <div ref={scrollContainerRef} className="h-full overflow-y-auto">
            <div className="p-4 pb-32 space-y-5">
              {/* Balance Display */}
              <div className="flex items-center justify-between p-4 rounded-xl bg-card border border-border">
                <span className="text-muted-foreground">Your Balance:</span>
                <span className="text-xl font-bold text-primary">${formatNumber(balance, 2)}</span>
              </div>

              {/* Gift Selection by Rarity */}
              <div className="space-y-5">
                <label className="text-sm font-medium text-foreground">
                  Select a Gift to Send
                </label>

                {rarityOrder.map((rarity) => {
                  const gifts = groupedGifts[rarity];
                  if (!gifts || gifts.length === 0) return null;

                  return (
                    <div key={rarity} className="space-y-3">
                      {/* Rarity Badge */}
                      <div className="flex items-center gap-2">
                        <span className={`text-xs uppercase tracking-wider font-bold px-3 py-1 rounded-lg ${
                          rarity === 'common' ? 'bg-slate-500/20 text-slate-400 border border-slate-500/30' :
                          rarity === 'rare' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' :
                          rarity === 'epic' ? 'bg-pink-500/20 text-pink-400 border border-pink-500/30' :
                          rarity === 'legendary' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                          'bg-gradient-to-r from-pink-500/20 to-violet-500/20 text-pink-300 border border-pink-500/30'
                        }`}>
                          ✦ {rarity}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          ({gifts.length} gifts)
                        </span>
                      </div>
                      
                      {/* Gift Grid */}
                      <div className="grid grid-cols-3 gap-2">
                        {gifts.map((gift) => (
                          <button
                            key={gift.id}
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              const containerRect = scrollContainerRef.current?.getBoundingClientRect();
                              
                              if (containerRect) {
                                // Position popup above the clicked gift
                                setSearchPopupPosition({
                                  top: rect.top - containerRect.top + (scrollContainerRef.current?.scrollTop || 0) - 180,
                                  left: 16,
                                });
                              }
                              
                              setSelectedGift(gift);
                              setShowSearchPopup(true);
                              
                              // Focus search input after a short delay
                              setTimeout(() => {
                                searchInputRef.current?.focus();
                              }, 100);
                            }}
                            className={`gift-card relative flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all active:scale-95 ${
                              selectedGift?.id === gift.id
                                ? `${rarityBorders[gift.rarity]} ${rarityColors[gift.rarity]} gift-selected ring-2 ring-primary shadow-lg`
                                : `border-border/50 bg-card/50 hover:border-border hover:bg-card`
                            }`}
                          >
                            {/* Selected Checkmark */}
                            {selectedGift?.id === gift.id && (
                              <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-primary flex items-center justify-center shadow-md">
                                <Check className="w-3 h-3 text-primary-foreground" />
                              </div>
                            )}
                            <span className="text-3xl mb-1">{gift.emoji}</span>
                            <span className="text-[9px] text-muted-foreground truncate w-full text-center leading-tight">
                              {gift.name}
                            </span>
                            <span className="text-xs font-bold text-foreground mt-0.5">
                              ${formatNumber(gift.price, 0)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Fixed Bottom Sheet Popup for Recipient Search */}
              {showSearchPopup && selectedGift && (
                <>
                  {/* Backdrop */}
                  <div 
                    className="fixed inset-0 bg-black/60 z-[60] animate-in fade-in duration-200"
                    onClick={() => setShowSearchPopup(false)}
                  />
                  
                  {/* Top Center Modal - for better keyboard visibility */}
                  <div className="fixed inset-x-4 top-16 z-[70] animate-in fade-in slide-in-from-top-4 duration-300">
                    <div className="bg-card border border-border rounded-2xl shadow-2xl overflow-hidden max-w-md mx-auto">
                      {/* Compact Header */}
                      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${rarityColors[selectedGift.rarity]} ${rarityBorders[selectedGift.rarity]} border`}>
                            <span className="text-xl">{selectedGift.emoji}</span>
                          </div>
                          <div>
                            <p className="font-semibold text-sm">{selectedGift.name}</p>
                            <p className="text-xs text-muted-foreground">${formatNumber(selectedGift.price, 2)}</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => setShowSearchPopup(false)}
                          className="p-1.5 rounded-full hover:bg-muted/50 transition-colors"
                        >
                          <X className="w-4 h-4 text-muted-foreground" />
                        </button>
                      </div>
                      
                      {/* Search Input - Top */}
                      <div className="p-3 border-b border-border">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            ref={searchInputRef}
                            type="email"
                            placeholder="Search by email..."
                            value={recipientEmail}
                            onChange={(e) => setRecipientEmail(e.target.value)}
                            className="pl-10 pr-10 h-11 text-sm bg-background border rounded-xl"
                            autoFocus
                          />
                          {searchingUser && (
                            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
                          )}
                          {recipientFound === true && (
                            <Check className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500" />
                          )}
                        </div>
                      </div>
                      
                      {/* Results / Suggestions Area */}
                      <div className="max-h-[280px] overflow-y-auto">
                        {/* Found User */}
                        {recipientFound === true && (
                          <div 
                            className="flex items-center gap-3 p-3 m-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 cursor-pointer hover:bg-emerald-500/20 transition-colors"
                            onClick={() => setShowSearchPopup(false)}
                          >
                            <div className="w-9 h-9 rounded-full bg-emerald-500/20 flex items-center justify-center">
                              <Check className="w-4 h-4 text-emerald-500" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-emerald-400">User Found!</p>
                              <p className="text-xs text-muted-foreground truncate">{recipientEmail}</p>
                            </div>
                            <span className="text-xs text-emerald-500 font-medium">Select</span>
                          </div>
                        )}
                        
                        {/* Not Found Error */}
                        {recipientFound === false && recipientEmail.length >= 3 && (
                          <p className="text-sm text-destructive flex items-center gap-2 p-3">
                            <X className="w-4 h-4" />
                            User not found
                          </p>
                        )}
                        
                        {/* Chat Users Suggestions - Show before search */}
                        {!recipientFound && recipientEmail.length < 3 && chatUsers.length > 0 && (
                          <div className="p-2">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground px-2 py-1.5 font-medium">
                              💬 Recent Chat Users
                            </p>
                            {chatUsers.map((user) => {
                              const displayName = user.email.split('@')[0];
                              const initials = displayName.slice(0, 2).toUpperCase();
                              
                              return (
                                <button
                                  key={user.id}
                                  onClick={() => {
                                    setRecipientEmail(user.email);
                                    setRecipientId(user.id);
                                    setRecipientFound(true);
                                  }}
                                  className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors text-left"
                                >
                                  {user.avatar_url ? (
                                    <img 
                                      src={user.avatar_url} 
                                      alt={displayName}
                                      className="w-8 h-8 rounded-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/60 to-primary/30 flex items-center justify-center">
                                      <span className="text-[10px] font-bold text-primary-foreground">{initials}</span>
                                    </div>
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate">{displayName}</p>
                                    <p className="text-[10px] text-muted-foreground truncate">{user.email}</p>
                                  </div>
                                  <Gift className="w-3.5 h-3.5 text-muted-foreground/50" />
                                </button>
                              );
                            })}
                          </div>
                        )}
                        
                        {/* Empty State */}
                        {!recipientFound && chatUsers.length === 0 && recipientEmail.length < 3 && (
                          <div className="p-6 text-center">
                            <Search className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                            <p className="text-xs text-muted-foreground">
                              Enter recipient's email to search
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Selected Gift Summary & Send */}
              {selectedGift && (
                <div className="p-4 rounded-xl bg-card border border-border space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{selectedGift.emoji}</span>
                      <div>
                        <p className="font-semibold">{selectedGift.name}</p>
                        <p className="text-xs text-muted-foreground">
                          ${formatNumber(selectedGift.price, 2)} each
                        </p>
                      </div>
                    </div>
                    {!showSearchPopup && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowSearchPopup(true)}
                        className="text-xs"
                      >
                        <Search className="w-3 h-3 mr-1" />
                        Find User
                      </Button>
                    )}
                  </div>

                  {/* Recipient Status */}
                  {recipientFound === true && recipientEmail && (
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                      <Check className="w-4 h-4 text-emerald-500" />
                      <span className="text-xs text-emerald-400 flex-1">Sending to: {recipientEmail}</span>
                      <button 
                        onClick={() => {
                          setRecipientEmail("");
                          setRecipientFound(null);
                          setRecipientId(null);
                        }}
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        Change
                      </button>
                    </div>
                  )}

                  {/* Quantity Selector */}
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Quantity:</span>
                    <div className="flex items-center gap-4">
                      <button
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        className="w-10 h-10 rounded-full bg-muted flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="text-xl font-bold w-8 text-center">{quantity}</span>
                      <button
                        onClick={() => setQuantity(quantity + 1)}
                        className="w-10 h-10 rounded-full bg-muted flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Total */}
                  <div className="flex items-center justify-between pt-3 border-t border-border">
                    <span className="text-muted-foreground">Total:</span>
                    <span className="text-lg font-bold">
                      ${formatNumber(selectedGift.price * quantity + 0.10, 2)}
                      <span className="text-xs text-muted-foreground ml-1">(incl. $0.10 fee)</span>
                    </span>
                  </div>

                  {/* Send Button */}
                  <Button
                    onClick={() => {
                      handleSendGift();
                      setShowSearchPopup(false);
                    }}
                    disabled={sending || !recipientId}
                    className="w-full h-12 text-base font-semibold bg-amber-500 hover:bg-amber-600 text-black"
                  >
                    {sending ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : !recipientId ? (
                      <>
                        <Search className="w-4 h-4 mr-2" />
                        Select Recipient First
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 mr-2" />
                        Send {selectedGift.emoji} {selectedGift.name}
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};
