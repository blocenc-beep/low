import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";
import { DollarSign, Bot, User, Coins, Upload, X, Image } from "lucide-react";

// Exchange listing fee (fixed)
const EXCHANGE_FEE = 1000;

// Compress image to low quality
const compressImage = (file: File, maxWidth = 256, quality = 0.4): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new window.Image();
    
    img.onload = () => {
      // Calculate new dimensions
      let width = img.width;
      let height = img.height;
      
      if (width > maxWidth) {
        height = (height * maxWidth) / width;
        width = maxWidth;
      }
      
      canvas.width = width;
      canvas.height = height;
      
      // Draw and compress
      ctx?.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Compression failed'));
        },
        'image/jpeg',
        quality
      );
    };
    
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(file);
  });
};

// Generate unique algorithm config for each token
const generateUniqueAlgorithm = () => {
  const seed = Date.now() + Math.random() * 1000000;
  
  const seededRandom = (min: number, max: number, offset: number = 0) => {
    const x = Math.sin(seed + offset) * 10000;
    const rand = x - Math.floor(x);
    return min + rand * (max - min);
  };

  const baseLevels = [
    { spread: 0.002, sizePercent: 0.05 },
    { spread: 0.005, sizePercent: 0.10 },
    { spread: 0.01, sizePercent: 0.15 },
    { spread: 0.02, sizePercent: 0.25 },
    { spread: 0.05, sizePercent: 0.45 },
  ];

  const customLevels = baseLevels.map((level, i) => ({
    spread: level.spread * seededRandom(0.5, 2.0, i * 100),
    sizePercent: level.sizePercent * seededRandom(0.6, 1.4, i * 200),
    label: ['tight', 'near', 'mid', 'far', 'wall'][i]
  }));

  const whalePercent = seededRandom(2, 8, 1000);
  const bigPercent = seededRandom(10, 20, 2000);
  const midPercent = seededRandom(25, 40, 3000);
  const smallPercent = 100 - whalePercent - bigPercent - midPercent;

  return {
    spread_multiplier: seededRandom(0.6, 1.8, 100),
    volatility_factor: seededRandom(0.5, 2.0, 200),
    whale_activity: seededRandom(0.4, 1.6, 300),
    bot_aggression: seededRandom(0.5, 1.5, 400),
    wash_trade_interval: Math.floor(seededRandom(15, 60, 500)),
    trade_frequency: seededRandom(0.7, 1.5, 600),
    trend_bias: seededRandom(-0.3, 0.3, 700),
    momentum_factor: seededRandom(0.5, 1.5, 800),
    liquidity_depth: seededRandom(0.6, 1.8, 900),
    order_levels: customLevels,
    tier_distribution: {
      whale_percent: Number(whalePercent.toFixed(1)),
      big_percent: Number(bigPercent.toFixed(1)),
      mid_percent: Number(midPercent.toFixed(1)),
      small_percent: Number(smallPercent.toFixed(1)),
    },
    order_size_multipliers: {
      whale: seededRandom(0.7, 1.5, 1100),
      big: seededRandom(0.7, 1.4, 1200),
      mid: seededRandom(0.8, 1.3, 1300),
      small: seededRandom(0.8, 1.2, 1400),
    },
    algorithm_version: 'v2-unique',
    generated_at: new Date().toISOString(),
  };
};

export const CreateTokenModal = ({ userId, open, setOpen }: { userId: string; open: boolean; setOpen: (open: boolean) => void }) => {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [supply, setSupply] = useState("10000000");
  const [marketCap, setMarketCap] = useState("100000");
  const [ownerReservePercent, setOwnerReservePercent] = useState("0");
  const [botPercent, setBotPercent] = useState("0");
  const [loading, setLoading] = useState(false);
  const [userBalance, setUserBalance] = useState(0);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Calculated values
  const totalSupply = parseFloat(supply) || 0;
  const marketCapValue = parseFloat(marketCap) || 0;
  const ownerPercent = parseFloat(ownerReservePercent) || 0;
  const botPercentValue = parseFloat(botPercent) || 0;

  // Market Price = Market Cap / Total Supply
  const marketPrice = totalSupply > 0 ? marketCapValue / totalSupply : 0;
  
  // Bot allocation: same % from tokens AND market cap
  const botTokens = (totalSupply * botPercentValue) / 100;
  const botUsdt = (marketCapValue * botPercentValue) / 100;
  
  // Owner reserve tokens and their dollar value
  const ownerTokens = (totalSupply * ownerPercent) / 100;
  const ownerTokensCost = ownerTokens * marketPrice;
  
  // Total cost = Exchange Fee + Market Cap + Bot USDT + Owner Tokens Cost
  const totalCost = EXCHANGE_FEE + marketCapValue + botUsdt + ownerTokensCost;

  // Check if has enough balance
  const hasEnoughBalance = userBalance >= totalCost;
  const neededMore = totalCost - userBalance;

  useEffect(() => {
    if (open && userId) {
      loadBalance();
    }
  }, [open, userId]);

  // Cleanup preview URL on unmount
  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  const loadBalance = async () => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("balance")
      .eq("id", userId)
      .single();
    
    if (profile) {
      setUserBalance(parseFloat(String(profile.balance)));
    }
  };

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    
    // Validate file size (max 10MB before compression)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image must be less than 10MB');
      return;
    }
    
    setLogoFile(file);
    // Create preview
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setLogoPreview(URL.createObjectURL(file));
  };

  const removeLogo = () => {
    setLogoFile(null);
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setLogoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCreate = async () => {
    // Validation
    if (!name.trim()) {
      toast.error("Token name is required");
      return;
    }
    
    if (!symbol.trim()) {
      toast.error("Token symbol is required");
      return;
    }

    if (totalSupply <= 0) {
      toast.error("Total supply must be greater than 0");
      return;
    }
    
    if (marketCapValue <= 0) {
      toast.error("Market cap must be greater than 0");
      return;
    }

    if (ownerPercent < 0 || ownerPercent > 100) {
      toast.error("Owner reserve must be 0-100%");
      return;
    }

    if (botPercentValue < 0 || botPercentValue > 50) {
      toast.error("Bot % must be 0-50%");
      return;
    }

    if (!hasEnoughBalance) {
      toast.error(`Insufficient balance. Need $${formatNumber(neededMore)} more.`);
      return;
    }

    const circulatingSupply = totalSupply - ownerTokens;
    const uniqueAlgorithm = generateUniqueAlgorithm();

    setLoading(true);

    try {
      let logoUrl: string | null = null;

      // Compress and upload logo if provided
      if (logoFile) {
        try {
          const compressedBlob = await compressImage(logoFile, 256, 0.4);
          const fileName = `${userId}/${Date.now()}-${symbol.toLowerCase()}.jpg`;
          
          const { data: uploadData, error: uploadError } = await supabase.storage
            .from('token-logos')
            .upload(fileName, compressedBlob, {
              contentType: 'image/jpeg',
              upsert: false
            });
          
          if (uploadError) throw uploadError;
          
          // Get public URL
          const { data: urlData } = supabase.storage
            .from('token-logos')
            .getPublicUrl(fileName);
          
          logoUrl = urlData.publicUrl;
        } catch (logoError) {
          console.error('Logo upload error:', logoError);
          toast.error('Failed to upload logo, continuing without it');
        }
      }

      // Create token
      const { data: token, error } = await supabase
        .from("tokens")
        .insert({
          name: name.trim(),
          symbol: symbol.toUpperCase().trim(),
          total_supply: totalSupply,
          circulating_supply: circulatingSupply,
          liquidity: 0,
          market_cap: marketCapValue,
          current_price: marketPrice,
          market_price: marketPrice,
          owner_reserve: ownerTokens,
          creator_id: userId,
          status: 'listed',
          algorithm_config: uniqueAlgorithm,
          bot_token_allocation_percent: botPercentValue,
          bot_initial_liquidity_usdt: botUsdt,
          logo_url: logoUrl,
        })
        .select()
        .single();

      if (error) throw error;

      // Deduct total cost from user balance
      await supabase
        .from("profiles")
        .update({ balance: userBalance - totalCost })
        .eq("id", userId);

      // Create holding for owner if they have reserve
      if (ownerTokens > 0) {
        await supabase
          .from("holdings")
          .insert({
            user_id: userId,
            token_id: token.id,
            amount: ownerTokens,
            buy_price: marketPrice,
          });
      }

      // Initialize market maker bots if bot % is set
      if (botPercentValue > 0) {
        await supabase.functions.invoke('init-trading', {
          body: {
            tokenId: token.id,
            tokenAllocation: botTokens,
            usdtAllocation: botUsdt,
            initialPrice: marketPrice,
          }
        });
      }

      toast.success(`Token ${symbol.toUpperCase()} listed successfully!`);
      setOpen(false);
      
      // Reset form
      setName("");
      setSymbol("");
      setSupply("10000000");
      setMarketCap("100000");
      setOwnerReservePercent("0");
      setBotPercent("0");
      removeLogo();
    } catch (error) {
      const appError = error as { message?: string };
      toast.error(appError.message || "Failed to create token");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="bg-[#1a1a1a] border-[#2a2a2a] text-white max-w-sm max-h-[90vh] overflow-y-auto p-4">
        <DialogHeader className="pb-2">
          <DialogTitle className="flex items-center gap-2 text-white text-base">
            <Coins className="w-4 h-4 text-emerald-400" />
            List New Token
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-3">
          {/* Logo Upload & Name/Symbol Row */}
          <div className="flex gap-3">
            {/* Logo Upload */}
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="w-16 h-16 shrink-0 rounded-lg border-2 border-dashed border-[#3a3a3a] hover:border-emerald-500/50 bg-[#0d0d0d] flex items-center justify-center cursor-pointer relative overflow-hidden transition-colors"
            >
              {logoPreview ? (
                <>
                  <img src={logoPreview} alt="Logo" className="w-full h-full object-cover" />
                  <button
                    onClick={(e) => { e.stopPropagation(); removeLogo(); }}
                    className="absolute top-0.5 right-0.5 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center"
                  >
                    <X className="w-3 h-3 text-white" />
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center text-gray-500">
                  <Image className="w-5 h-5" />
                  <span className="text-[8px] mt-0.5">Logo</span>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoSelect}
                className="hidden"
              />
            </div>

            {/* Name & Symbol */}
            <div className="flex-1 grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-gray-400 mb-1 block">Name</label>
                <Input
                  placeholder="Bitcoin"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-8 text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] text-gray-400 mb-1 block">Symbol</label>
                <Input
                  placeholder="BTC"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  maxLength={10}
                  className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-8 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Supply & Market Cap */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-gray-400 mb-1 block">Total Supply</label>
              <Input
                type="number"
                placeholder="10,000,000"
                value={supply}
                onChange={(e) => setSupply(e.target.value)}
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-8 text-sm"
              />
            </div>
            <div>
              <label className="text-[10px] text-gray-400 mb-1 block">Market Cap ($)</label>
              <Input
                type="number"
                placeholder="100000"
                value={marketCap}
                onChange={(e) => setMarketCap(e.target.value)}
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-8 text-sm"
              />
            </div>
          </div>

          {/* Market Price Display */}
          <div className="bg-[#0d0d0d] rounded-lg px-3 py-2 border border-emerald-500/30 flex justify-between items-center">
            <span className="text-[10px] text-gray-400">Price</span>
            <span className="text-emerald-400 font-bold">
              ${marketPrice > 0 ? (marketPrice < 0.000001 ? marketPrice.toExponential(2) : formatNumber(marketPrice, 6)) : '0'}
            </span>
          </div>

          {/* Owner Reserve & Bot % */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-gray-400 mb-1 flex items-center gap-1">
                <User className="w-3 h-3" /> Owner %
              </label>
              <Input
                type="number"
                placeholder="0"
                value={ownerReservePercent}
                onChange={(e) => setOwnerReservePercent(e.target.value)}
                min="0"
                max="100"
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-8 text-sm"
              />
            </div>
            <div>
              <label className="text-[10px] text-gray-400 mb-1 flex items-center gap-1">
                <Bot className="w-3 h-3" /> Bot %
              </label>
              <Input
                type="number"
                placeholder="0"
                value={botPercent}
                onChange={(e) => setBotPercent(e.target.value)}
                min="0"
                max="50"
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-8 text-sm"
              />
            </div>
          </div>

          {/* Cost Summary */}
          <div className="bg-[#0d0d0d] rounded-lg p-2.5 space-y-1.5 border border-[#2a2a2a] text-xs">
            <div className="flex justify-between">
              <span className="text-gray-500">Exchange Fee</span>
              <span className="text-white">${formatNumber(EXCHANGE_FEE)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Market Cap</span>
              <span className="text-white">${formatNumber(marketCapValue)}</span>
            </div>
            {ownerPercent > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-500">Owner Tokens</span>
                <span className="text-blue-400">${formatNumber(ownerTokensCost)}</span>
              </div>
            )}
            {botPercentValue > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-500">Bot Liquidity</span>
                <span className="text-purple-400">${formatNumber(botUsdt)}</span>
              </div>
            )}
            <div className="border-t border-[#2a2a2a] pt-1.5 mt-1.5">
              <div className="flex justify-between">
                <span className="text-white font-medium">Total Cost</span>
                <span className={`font-bold ${hasEnoughBalance ? 'text-emerald-400' : 'text-red-400'}`}>
                  ${formatNumber(totalCost)}
                </span>
              </div>
              <div className="flex justify-between mt-1">
                <span className="text-gray-600 text-[10px]">Your Balance</span>
                <span className={`text-[10px] ${hasEnoughBalance ? 'text-gray-400' : 'text-red-400'}`}>
                  ${formatNumber(userBalance)}
                </span>
              </div>
            </div>
          </div>

          {/* List Button */}
          <Button
            onClick={handleCreate}
            disabled={loading || !hasEnoughBalance}
            className={`w-full h-10 text-sm font-semibold transition-all ${
              hasEnoughBalance
                ? "bg-emerald-500 hover:bg-emerald-600 text-white"
                : "bg-red-500/50 text-white/70 cursor-not-allowed"
            }`}
          >
            <DollarSign className="w-4 h-4 mr-1" />
            {loading ? "Listing..." : `List Token ($${formatNumber(totalCost)})`}
          </Button>

          {/* Insufficient Balance Warning */}
          {!hasEnoughBalance && totalCost > 0 && (
            <p className="text-red-400 text-[10px] text-center">
              Need ${formatNumber(neededMore)} more
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
