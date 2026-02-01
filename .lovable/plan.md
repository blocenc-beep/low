
# Gift Page UI/UX উন্নতি পরিকল্পনা

## বর্তমান সমস্যা
- গিফট কার্ড গুলো অনেক ছোট দেখাচ্ছে
- 4 columns এ সব গিফট cramped লাগছে
- Emoji সাইজ ছোট (`text-3xl`)
- Padding কম (`p-3`)
- সব গিফট ঠিকমতো দেখা যাচ্ছে না

## সমাধান

### 1. Grid Layout পরিবর্তন
- 4 columns থেকে 3 columns করবো (বড় কার্ড)
- Mobile এ গিফট গুলো ভালোমতো দেখা যাবে

### 2. গিফট কার্ড সাইজ বড় করা
```
আগে:
- padding: p-3
- emoji: text-3xl
- price: text-xs

এখন:
- padding: p-4
- emoji: text-5xl
- price: text-sm font-bold
```

### 3. কার্ড ডিজাইন উন্নতি
- গিফটের নাম দেখানো হবে
- Rarity badge আরো সুন্দর
- Hover effect বাড়ানো
- Shadow ও glow effect

### 4. Rarity Section সুন্দর করা
- Rarity header বড় ও সুন্দর
- Section এর মধ্যে ভালো spacing

## কোড পরিবর্তন

### GiftPage.tsx - Send Tab এর গিফট গ্রিড

```tsx
// আগে (line 509)
<div className="grid grid-cols-4 gap-2.5">

// এখন
<div className="grid grid-cols-3 gap-3">
```

```tsx
// আগে (line 514-530)
<button className="gift-card ... p-3 ...">
  <span className="text-3xl mb-1">{gift.emoji}</span>
  <span className="text-xs ...">${price}</span>
</button>

// এখন - বড় ও সুন্দর কার্ড
<button className="gift-card ... p-4 min-h-[100px] ...">
  <span className="text-5xl mb-2">{gift.emoji}</span>
  <span className="text-[10px] text-muted-foreground truncate w-full text-center">
    {gift.name}
  </span>
  <span className="text-sm font-bold">${price}</span>
</button>
```

### Collection Tab এর গিফট গ্রিড ও উন্নতি
- একই ভাবে কার্ড সাইজ বড় করা
- `text-4xl` থেকে `text-5xl` emoji

## ভিজ্যুয়াল তুলনা

```
আগে (4 columns, ছোট):
┌───┐ ┌───┐ ┌───┐ ┌───┐
│ 🌟 │ │ ❤️ │ │ 🎂 │ │ 💎 │
│ $1│ │ $2│ │ $3│ │ $5│
└───┘ └───┘ └───┘ └───┘

এখন (3 columns, বড়):
┌─────┐ ┌─────┐ ┌─────┐
│     │ │     │ │     │
│ 🌟  │ │ ❤️  │ │ 🎂  │
│Star │ │Heart│ │Cake │
│ $1  │ │ $2  │ │ $3  │
└─────┘ └─────┘ └─────┘
```

## ফাইল পরিবর্তন
- `src/components/trading/GiftPage.tsx`
  - Grid columns: 4 → 3
  - Card padding: p-3 → p-4
  - Emoji size: text-3xl → text-5xl
  - নাম দেখানো
  - Rarity section styling
