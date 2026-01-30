
# OrderBook Price → TP/SL Input Integration

## সারসংক্ষেপ

বর্তমানে OrderBook এ price click করলে শুধু main limit price input এ যায়। এই feature টা extend করবো যাতে:
- TP input focus/active থাকলে → OrderBook price → TP input এ যাবে
- SL input focus/active থাকলে → OrderBook price → SL input এ যাবে
- অন্যথায় → main price input এ যাবে (current behavior)

---

## Technical Implementation

### 1. Add Active Input Tracking State

**File:** `src/components/trading/MobileTradePanel.tsx`

```typescript
// নতুন state - কোন input active আছে track করবে
const [activeTPSLInput, setActiveTPSLInput] = useState<'tp' | 'sl' | null>(null);
```

### 2. Update OrderBook Event Listener

**File:** `src/components/trading/MobileTradePanel.tsx`

```typescript
// Extended event handler
useEffect(() => {
  const handlePriceClick = (e: any) => {
    const clickedPrice = e.detail;
    const formatted = formatPriceByRange(clickedPrice);
    
    // Check if TP or SL input is active
    if (activeTPSLInput === 'tp' && orderType === 'tp_sl') {
      setTpPrice(formatted);
      setTpEnabled(true); // Auto-enable when price is set
      setActiveTPSLInput(null); // Clear active state
    } else if (activeTPSLInput === 'sl' && orderType === 'tp_sl') {
      setSlPrice(formatted);
      setSlEnabled(true); // Auto-enable when price is set
      setActiveTPSLInput(null); // Clear active state
    } else {
      // Default behavior - set main price
      setPrice(formatted);
      if (orderType === "market") {
        setOrderType("limit");
      }
    }
  };
  
  window.addEventListener("orderbook-price-click", handlePriceClick);
  return () => window.removeEventListener("orderbook-price-click", handlePriceClick);
}, [orderType, activeTPSLInput]);
```

### 3. Add Click/Focus Handlers to TP/SL Inputs

**File:** `src/components/trading/MobileTradePanel.tsx`

Take Profit Input:
```typescript
<Input 
  type="text" 
  inputMode="decimal"
  value={tpPrice}
  onChange={...}
  onFocus={() => setActiveTPSLInput('tp')}
  onClick={() => setActiveTPSLInput('tp')}
  disabled={!tpEnabled}
  placeholder="0.00"
  className={`... ${activeTPSLInput === 'tp' ? 'ring-2 ring-success' : ''}`}
/>
```

Stop Loss Input:
```typescript
<Input 
  type="text" 
  inputMode="decimal"
  value={slPrice}
  onChange={...}
  onFocus={() => setActiveTPSLInput('sl')}
  onClick={() => setActiveTPSLInput('sl')}
  disabled={!slEnabled}
  placeholder="0.00"
  className={`... ${activeTPSLInput === 'sl' ? 'ring-2 ring-danger' : ''}`}
/>
```

### 4. Visual Indicator for Active Input

When TP input active:
- Green ring indicator (`ring-2 ring-success`)
- Shows user which input will receive the OrderBook price

When SL input active:
- Red ring indicator (`ring-2 ring-danger`)
- Clear visual feedback

---

## User Flow

```text
1. User opens TP/SL order type
2. User clicks on TP input field
   └─ TP input gets green ring (active indicator)
3. User scrolls to OrderBook
4. User clicks on a price (e.g., $1.0050)
   └─ Price automatically fills TP input
   └─ TP toggle auto-enables
   └─ Active state clears
5. User can repeat for SL input
```

---

## Data Flow

```text
┌──────────────────┐          ┌────────────────────┐
│  TP/SL Input     │ onClick  │ activeTPSLInput    │
│  (focus/click)   │ ───────► │ = 'tp' or 'sl'     │
└──────────────────┘          └────────────────────┘
                                       │
                                       ▼
┌──────────────────┐          ┌────────────────────┐
│  OrderBook       │ dispatch │ orderbook-price-   │
│  Price Row       │ ───────► │ click Event        │
└──────────────────┘          └────────────────────┘
                                       │
                                       ▼
                              ┌────────────────────┐
                              │ Event Listener     │
                              │ checks active      │
                              │ input state        │
                              └────────┬───────────┘
                                       │
              ┌────────────────────────┼────────────────────────┐
              ▼                        ▼                        ▼
      activeTPSLInput          activeTPSLInput          activeTPSLInput
         === 'tp'                === 'sl'                === null
              │                        │                        │
              ▼                        ▼                        ▼
      setTpPrice(price)        setSlPrice(price)        setPrice(price)
      setTpEnabled(true)       setSlEnabled(true)       (default behavior)
```

---

## Files to Modify

| File | Changes |
|------|---------|
| `src/components/trading/MobileTradePanel.tsx` | Add `activeTPSLInput` state, update event listener, add click/focus handlers to TP/SL inputs |
| `src/components/trading/TradePanel.tsx` | Same changes for desktop version (if TP/SL exists there) |

---

## Implementation Steps

1. Add `activeTPSLInput` state in MobileTradePanel
2. Update `orderbook-price-click` event listener to check active input
3. Add `onFocus` and `onClick` handlers to TP and SL Input components
4. Add visual ring indicator for active input
5. Auto-enable TP/SL toggle when price is set from OrderBook
6. Clear active state after price is set
