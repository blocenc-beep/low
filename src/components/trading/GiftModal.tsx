import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Gift, Search, Minus, Plus, Check, Package, Send, Loader2 } from "lucide-react";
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

interface GiftModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  userEmail?: string;
  balance: number;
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

export const GiftModal = ({
  open,
  setOpen,
  userId,
  userEmail,
  balance,
  onSuccess,
}: GiftModalProps) => {
  const [activeTab, setActiveTab] = useState<"collection" | "send">("collection");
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

  useEffect(() => {
    if (open) {
      loadGiftItems();
      loadUserGifts();
    }
  }, [open, userId]);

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
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="h-[85vh] rounded-t-3xl p-0">
        <SheetHeader className="p-4 pb-2 border-b border-border">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <Gift className="w-5 h-5 text-amber-500" />
            Gift Center
          </SheetTitle>
        </SheetHeader>

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "collection" | "send")}
          className="h-full"
        >
          <TabsList className="w-full bg-muted/30 rounded-none h-11 p-1 gap-1">
            <TabsTrigger
              value="collection"
              className="flex-1 data-[state=active]:bg-background rounded-lg gap-1.5"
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
              className="flex-1 data-[state=active]:bg-background rounded-lg gap-1.5"
            >
              <Send className="w-4 h-4" />
              Send Gift
            </TabsTrigger>
          </TabsList>

          {/* Collection Tab */}
          <TabsContent value="collection" className="p-4 h-[calc(100%-3rem)] overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : userGifts.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-4xl mb-3">🎁</div>
                <p className="text-muted-foreground text-sm">No gifts yet</p>
                <p className="text-muted-foreground/60 text-xs mt-1">
                  Receive gifts from other users!
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Total Value Header */}
                <div className="flex items-center justify-between bg-gradient-to-r from-amber-500/10 to-amber-600/5 rounded-xl p-4 border border-amber-500/20">
                  <div>
                    <p className="text-xs text-muted-foreground">Total Value</p>
                    <p className="text-2xl font-bold text-amber-500">
                      ${formatNumber(totalInventoryValue, 2)}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      80% of purchase price
                    </p>
                  </div>
                  <Button
                    onClick={handleSellAll}
                    disabled={selling || totalInventoryValue === 0}
                    className="bg-amber-500 hover:bg-amber-600 text-black font-medium"
                  >
                    {selling ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>Sell All</>
                    )}
                  </Button>
                </div>

                {/* Gift Grid */}
                <div className="grid grid-cols-4 gap-3">
                  {userGifts.map((ug) => {
                    const item = giftItems.find((g) => g.id === ug.gift_item_id);
                    if (!item) return null;

                    return (
                      <div
                        key={ug.id}
                        className={`gift-card relative flex flex-col items-center p-3 rounded-xl bg-card border ${rarityBorders[item.rarity]} ${rarityColors[item.rarity]} transition-all hover:scale-105`}
                      >
                        <span className="text-3xl mb-1">{item.emoji}</span>
                        <span className="text-[10px] text-muted-foreground truncate w-full text-center">
                          {item.name}
                        </span>
                        <span className="text-xs font-medium text-foreground">
                          x{ug.quantity}
                        </span>
                        <span className="text-[10px] text-emerald-400 mt-1">
                          ${formatNumber(item.resale_value * ug.quantity, 2)}
                        </span>
                        <button
                          onClick={() => handleSellGift(ug, 1)}
                          disabled={selling}
                          className="mt-2 text-[9px] px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors"
                        >
                          Sell 1
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </TabsContent>

          {/* Send Tab */}
          <TabsContent value="send" className="p-4 h-[calc(100%-3rem)] overflow-y-auto">
            <div className="space-y-4">
              {/* Balance Display */}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Your Balance:</span>
                <span className="font-medium text-primary">${formatNumber(balance, 2)}</span>
              </div>

              {/* Recipient Email */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Recipient Email
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    type="email"
                    placeholder="Enter recipient's email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="pl-10 pr-10"
                  />
                  {searchingUser && (
                    <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
                  )}
                  {recipientFound === true && (
                    <Check className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500" />
                  )}
                </div>
                {recipientFound === false && recipientEmail.length >= 3 && (
                  <p className="text-xs text-destructive">User not found</p>
                )}
              </div>

              {/* Gift Selection by Rarity */}
              <div className="space-y-4">
                <label className="text-xs font-medium text-muted-foreground">
                  Select Gift
                </label>

                {rarityOrder.map((rarity) => {
                  const gifts = groupedGifts[rarity];
                  if (!gifts || gifts.length === 0) return null;

                  return (
                    <div key={rarity} className="space-y-2">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                        {rarity}
                      </p>
                      <div className="grid grid-cols-5 gap-2">
                        {gifts.map((gift) => (
                          <button
                            key={gift.id}
                            onClick={() => setSelectedGift(gift)}
                            className={`gift-card flex flex-col items-center p-2 rounded-xl border transition-all ${
                              selectedGift?.id === gift.id
                                ? `ring-2 ring-primary ${rarityBorders[gift.rarity]} gift-selected`
                                : `border-border/50 hover:border-border ${rarityColors[gift.rarity]}`
                            }`}
                          >
                            <span className="text-2xl">{gift.emoji}</span>
                            <span className="text-[9px] text-muted-foreground mt-0.5">
                              ${gift.price}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quantity Selector */}
              {selectedGift && (
                <div className="space-y-3 p-3 bg-muted/30 rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      {selectedGift.emoji} {selectedGift.name}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center hover:bg-muted/80"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="text-lg font-medium w-8 text-center">{quantity}</span>
                      <button
                        onClick={() => setQuantity(quantity + 1)}
                        className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center hover:bg-muted/80"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      ${selectedGift.price} × {quantity} + $0.10 fee
                    </span>
                    <span className="font-bold text-foreground">
                      ${(selectedGift.price * quantity + 0.1).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {/* Send Button */}
              <Button
                onClick={handleSendGift}
                disabled={
                  sending ||
                  !selectedGift ||
                  !recipientId ||
                  balance < (selectedGift?.price || 0) * quantity + 0.1
                }
                className="w-full h-12 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-black font-semibold"
              >
                {sending ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : selectedGift ? (
                  <>
                    Send {selectedGift.emoji} {selectedGift.name}
                  </>
                ) : (
                  "Select a gift"
                )}
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
};
