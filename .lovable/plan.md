
# Anti-Prediction Bot System Implementation Plan

## সমস্যা বিশ্লেষণ

বর্তমান বট সিস্টেমে কিছু সমস্যা আছে যা টোকেনকে শুধু পাম্প করাচ্ছে:

1. **Pattern Selection Bias**: `selectNewPattern()` ফাংশনে 45% bullish, 25% bearish, 30% neutral - এটা balanced কিন্তু বাস্তবে bullish patterns বেশি execute হচ্ছে
2. **MeanReversionGuard Weakness**: শুধু 2% cumulative gain-এ correction force করে, কিন্তু এটা যথেষ্ট নয়
3. **Pattern Predictability**: একই pattern বারবার repeat হলেও block করা হচ্ছে না
4. **No Fake-Out System**: ইউজাররা সহজেই trend follow করতে পারছে

## প্রস্তাবিত সমাধান

### 1. Anti-Pattern Memory System (UltraHardPredictionBlocker)

গত ২০টি price movement pattern মনে রাখবে এবং ৮০% সম্ভাবনায় repeated pattern block করবে।

```text
┌─────────────────────────────────────────┐
│         Pattern Memory System           │
├─────────────────────────────────────────┤
│ Token: GHF                              │
│ Memory: [UP, UP, DOWN, UP, UP, ...]     │
│ If next predicted: UP                   │
│ Pattern found in memory: YES            │
│ Block probability: 80%                  │
│ Action: REVERSE to DOWN                 │
└─────────────────────────────────────────┘
```

### 2. Fake-Out Move System (15% সর্বোচ্চ)

১৫% সম্ভাবনায় ভুল দিকে যাবে, তারপর উল্টে যাবে। এটা ইউজারদের trend follow করতে বাধা দেবে।

```text
Normal Flow:   Price: $1.00 → $1.01 → $1.02
Fake-Out:      Price: $1.00 → $0.99 (fake) → $1.02 (real)
```

### 3. Time-Zone Trap System

র্যান্ডম "trap hours" যেখানে volatility 2.5x-4x বাড়বে, পরের ঘন্টায় সব reverse হবে।

### 4. Enhanced Logging System

প্রতিটি গুরুত্বপূর্ণ decision log হবে debugging-এর জন্য।

### 5. Daily Cap ±5% Enforcement

প্রতিদিন সর্বোচ্চ ±5% price change enforce করা হবে।

---

## Technical Implementation

### File: `supabase/functions/smart-market-maker/index.ts`

#### নতুন Class: AntiPredictionEngine

```typescript
// Anti-Pattern Memory System
class AntiPredictionEngine {
  static patternMemory: Map<string, string[]> = new Map();
  static readonly MEMORY_LIMIT = 20;
  static readonly BLOCK_PROBABILITY = 0.8;
  
  // Check if pattern should be blocked
  static shouldBlockPattern(tokenId: string, predictedMove: 'UP' | 'DOWN' | 'FLAT'): boolean {
    const memory = this.patternMemory.get(tokenId) || [];
    if (memory.length < 5) return false;
    
    // Count how many times this move appeared in recent memory
    const recentMoves = memory.slice(-10);
    const matchCount = recentMoves.filter(m => m === predictedMove).length;
    
    // Block if pattern is too predictable (appeared > 60% of time)
    if (matchCount > 6) {
      return Math.random() < this.BLOCK_PROBABILITY;
    }
    
    return false;
  }
  
  // Update memory with actual move
  static updateMemory(tokenId: string, actualMove: 'UP' | 'DOWN' | 'FLAT'): void {
    let memory = this.patternMemory.get(tokenId) || [];
    memory.push(actualMove);
    
    if (memory.length > this.MEMORY_LIMIT) {
      memory = memory.slice(-this.MEMORY_LIMIT);
    }
    
    this.patternMemory.set(tokenId, memory);
    console.log(`[Anti-Predict] ${tokenId}: Move=${actualMove}, Memory=${memory.length}`);
  }
  
  // Fake-Out System (15% chance)
  static shouldApplyFakeOut(): boolean {
    return Math.random() < 0.15;
  }
  
  static generateFakeOutMove(intendedDirection: number): number {
    // Go opposite direction first, then return stronger
    const fakeStrength = 0.3 + Math.random() * 0.4; // 30-70% of intended move
    return -intendedDirection * fakeStrength;
  }
}
```

#### নতুন Class: TimeZoneTrapSystem

```typescript
// Time-Zone Trap System
class TimeZoneTrapSystem {
  static trapHours: Map<string, number[]> = new Map();
  static trapVolatility: Map<string, number> = new Map();
  
  // Generate random trap hours for each token (changes daily)
  static generateTrapHours(tokenId: string): number[] {
    const today = new Date().toDateString();
    const key = `${tokenId}-${today}`;
    
    if (!this.trapHours.has(key)) {
      // Random 2-4 hours of traps
      const trapCount = 2 + Math.floor(Math.random() * 3);
      const hours: number[] = [];
      
      for (let i = 0; i < trapCount; i++) {
        hours.push(Math.floor(Math.random() * 24));
      }
      
      this.trapHours.set(key, hours);
    }
    
    return this.trapHours.get(key)!;
  }
  
  static isTrapHour(tokenId: string): boolean {
    const currentHour = new Date().getHours();
    const trapHours = this.generateTrapHours(tokenId);
    return trapHours.includes(currentHour);
  }
  
  static getTrapVolatilityMultiplier(tokenId: string): number {
    if (this.isTrapHour(tokenId)) {
      return 2.5 + Math.random() * 1.5; // 2.5x - 4x volatility
    }
    return 1;
  }
  
  static shouldReverseTrap(tokenId: string): boolean {
    const currentHour = new Date().getHours();
    const trapHours = this.generateTrapHours(tokenId);
    const prevHour = (currentHour - 1 + 24) % 24;
    
    // Reverse if previous hour was a trap hour
    return trapHours.includes(prevHour);
  }
}
```

#### নতুন Class: DailyCapEnforcer

```typescript
// Daily Cap ±5% Enforcement
class DailyCapEnforcer {
  static dailyOpenPrices: Map<string, { price: number; date: string }> = new Map();
  static readonly MAX_DAILY_CHANGE = 0.05; // ±5%
  
  static getDailyOpenPrice(tokenId: string, currentPrice: number): number {
    const today = new Date().toDateString();
    const cached = this.dailyOpenPrices.get(tokenId);
    
    if (!cached || cached.date !== today) {
      this.dailyOpenPrices.set(tokenId, { price: currentPrice, date: today });
      return currentPrice;
    }
    
    return cached.price;
  }
  
  static enforceDailyCap(tokenId: string, proposedPrice: number): number {
    const openPrice = this.dailyOpenPrices.get(tokenId)?.price;
    if (!openPrice) return proposedPrice;
    
    const maxPrice = openPrice * (1 + this.MAX_DAILY_CHANGE);
    const minPrice = openPrice * (1 - this.MAX_DAILY_CHANGE);
    
    if (proposedPrice > maxPrice) {
      console.log(`[Daily Cap] ${tokenId}: Capped at +5% (${maxPrice.toFixed(4)})`);
      return maxPrice;
    }
    
    if (proposedPrice < minPrice) {
      console.log(`[Daily Cap] ${tokenId}: Capped at -5% (${minPrice.toFixed(4)})`);
      return minPrice;
    }
    
    return proposedPrice;
  }
}
```

#### Main Logic Update

Main processing loop-এ এই changes যোগ করা হবে:

```typescript
// 1. Record daily open price
DailyCapEnforcer.getDailyOpenPrice(token.id, anchorPrice);

// 2. Check if pattern should be blocked
const predictedMove = patternPrice > anchorPrice ? 'UP' : patternPrice < anchorPrice ? 'DOWN' : 'FLAT';
if (AntiPredictionEngine.shouldBlockPattern(token.id, predictedMove)) {
  // Reverse the pattern direction
  patternPrice = anchorPrice - (patternPrice - anchorPrice);
  console.log(`[Anti-Predict] ${token.symbol}: Pattern BLOCKED! Reversed to ${predictedMove === 'UP' ? 'DOWN' : 'UP'}`);
}

// 3. Apply Fake-Out (15% chance)
if (AntiPredictionEngine.shouldApplyFakeOut()) {
  const direction = patternPrice > anchorPrice ? 1 : -1;
  const fakeMove = AntiPredictionEngine.generateFakeOutMove(direction);
  patternPrice = anchorPrice + (anchorPrice * fakeMove * 0.001);
  console.log(`[Fake-Out] ${token.symbol}: Applied fake-out move!`);
}

// 4. Time-Zone Trap
if (TimeZoneTrapSystem.isTrapHour(token.id)) {
  const trapMultiplier = TimeZoneTrapSystem.getTrapVolatilityMultiplier(token.id);
  const move = patternPrice - anchorPrice;
  patternPrice = anchorPrice + (move * trapMultiplier);
  console.log(`[Trap Hour] ${token.symbol}: Volatility ${trapMultiplier.toFixed(1)}x!`);
} else if (TimeZoneTrapSystem.shouldReverseTrap(token.id)) {
  // Reverse previous trap hour gains
  patternPrice = anchorPrice - (patternPrice - anchorPrice) * 0.7;
  console.log(`[Trap Reverse] ${token.symbol}: Reversing trap hour gains!`);
}

// 5. Enforce Daily ±5% Cap
patternPrice = DailyCapEnforcer.enforceDailyCap(token.id, patternPrice);

// 6. Update pattern memory
const actualMove = patternPrice > anchorPrice ? 'UP' : patternPrice < anchorPrice ? 'DOWN' : 'FLAT';
AntiPredictionEngine.updateMemory(token.id, actualMove);
```

---

## Summary of Changes

| Component | Purpose |
|-----------|---------|
| `AntiPredictionEngine` | ২০-pattern memory, ৮০% block rate, ১৫% fake-out |
| `TimeZoneTrapSystem` | Random trap hours (2.5x-4x volatility), next-hour reversal |
| `DailyCapEnforcer` | ±5% daily price cap enforcement |
| Enhanced Logging | প্রতিটি decision log করা |

## What Will NOT Change

- ✅ 100% unpredictable করা হবে না (কিছু predictability থাকবে)
- ✅ সব correlation ভাঙা হবে না  
- ✅ অতিরিক্ত reversal দেওয়া হবে না
- ✅ Daily cap ±5% রাখা হবে

## Expected Behavior

এই changes-এর পরে:
- বট শুধু পাম্প করতে পারবে না
- ইউজাররা সহজে profit নিতে পারবে না
- চার্টে realistic activity দেখা যাবে
- কিন্তু চার্ট পুরোপুরি unpredictable হবে না - কিছু pattern থাকবে
