

# KuCoin-Style Sticky Top Price (Bold ছাড়া)

## কি চেঞ্জ হবে

চার্টের উপরে একটা **clean, subtle** প্রাইস ডিসপ্লে যোগ হবে যেটা:
- Real-time আপডেট হবে
- দাম বাড়লে **সবুজ**, কমলে **লাল** হবে
- **Bold না** - normal font weight থাকবে
- চার্টের সাথে সুন্দর করে integrate হবে

## ভিজুয়াল প্রিভিউ

```text
┌─────────────────────────────────────────────┐
│ [Chart] [Coin Info]  1m 5m 15m 1h 4h 1D     │
├─────────────────────────────────────────────┤
│                                             │
│           $0.00125678 ▲                     │  ← NEW: Subtle Price (Green, NOT bold)
│                                             │
│     ┌───┐                                   │
│     │   │    ┌───┐                          │
│   ┌─┴───┴─┐  │   │     (Clean Chart)        │
│   │       │  └─┬─┘                          │
│   └───────┘    │                            │
└─────────────────────────────────────────────┘
```

## টেকনিক্যাল চেঞ্জ

### ফাইল: `src/components/trading/TradingChart.tsx`

### ১. নতুন State যোগ করা
```typescript
const [prevPrice, setPrevPrice] = useState(0);
const [priceDirection, setPriceDirection] = useState<'up' | 'down' | 'neutral'>('neutral');
```

### ২. Price Direction Track করা
```typescript
useEffect(() => {
  if (currentPrice > 0 && prevPrice > 0) {
    if (currentPrice > prevPrice) setPriceDirection('up');
    else if (currentPrice < prevPrice) setPriceDirection('down');
  }
  setPrevPrice(currentPrice);
}, [currentPrice]);
```

### ৩. Sticky Price Display (NOT Bold)
```tsx
{activeView === 'chart' && currentPrice > 0 && (
  <div className="absolute top-10 left-1/2 -translate-x-1/2 z-30 
                  flex items-center gap-1.5 px-3 py-1.5 
                  bg-background/70 backdrop-blur-sm rounded-lg 
                  border border-border/30">
    <span className={`text-base sm:text-lg font-normal tabular-nums ${
      priceDirection === 'up' ? 'text-green-500' : 
      priceDirection === 'down' ? 'text-red-500' : 
      'text-foreground'
    }`}>
      ${formatPrice(currentPrice)}
    </span>
    {priceDirection !== 'neutral' && (
      <span className={`text-xs ${
        priceDirection === 'up' ? 'text-green-500' : 'text-red-500'
      }`}>
        {priceDirection === 'up' ? '▲' : '▼'}
      </span>
    )}
  </div>
)}
```

## মূল পার্থক্য (Bold vs Non-Bold)

| আগের প্ল্যান | এই প্ল্যান |
|-------------|-----------|
| `font-bold` | `font-normal` |
| `text-lg sm:text-xl` (বড়) | `text-base sm:text-lg` (মিডিয়াম) |
| Heavy shadow | Subtle border |
| Prominent look | Clean, subtle look |

## সারসংক্ষেপ

- ✅ Real-time price update
- ✅ Green/Red color change
- ✅ **Normal font weight (Bold না)**
- ✅ Clean, KuCoin-style design
- ✅ Chart clutter-free থাকবে

