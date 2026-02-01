

# প্রোমোশনাল ব্যানার রিডিজাইন প্ল্যান

## বর্তমান সমস্যা
1. **রঙ ও সাইজ** - থিমের সাথে মিলছে না
2. **সোয়াইপ** - হাত দিয়ে ডান/বাম সোয়াইপ করা যায় না
3. **স্টাইলিং** - প্রফেশনাল দেখাচ্ছে না

## প্রস্তাবিত সমাধান

### ১. Embla Carousel দিয়ে সোয়াইপ যোগ
প্রজেক্টে ইতিমধ্যে `embla-carousel-react` আছে এবং `Carousel` component আছে। এটা ব্যবহার করে:
- ডান-বাম সোয়াইপ করা যাবে
- টাচ + মাউস ড্র্যাগ সাপোর্ট
- অটো-প্লে সাথে সোয়াইপ একসাথে কাজ করবে

### ২. Phantom Wallet থিম (Dark Mode ম্যাচ)
প্রজেক্টের `.dark` থিম অনুযায়ী:
```
Background: hsl(0, 0%, 8%) - গাঢ় কালো
Primary: hsl(142, 76%, 36%) - সবুজ (success color)
Card: hsl(0, 0%, 10%) - গাঢ় কার্ড ব্যাকগ্রাউন্ড
Border: hsl(0, 0%, 18%)
```

নতুন ব্যানার স্টাইল:
- **Base gradient**: গভীর বেগুনি থেকে নীল (`from-slate-900 via-violet-950/80 to-slate-900`)
- **Accent glow**: সবুজ (primary) এবং বেগুনি হাইলাইট
- **Glassmorphism**: `backdrop-blur + border-white/10`
- **Subtle animation**: শিমার ইফেক্ট

### ৩. সাইজ ও লেআউট উন্নতি
```
বর্তমান:
- Icon: 12x12 (48px)
- Height: ~72px
- Title: text-base (16px)

নতুন:
- Icon: 14x14 (56px) বড় আইকন
- Height: ~96-104px (আরও স্পেসিং)
- Title: text-lg (18px)
- Subtitle: text-sm (14px)
- Better padding: px-5 py-5
- Rounded corners: rounded-2xl
```

### ৪. ক্যারোজেল ইন্ডিকেটর আপগ্রেড
বর্তমান dots → নতুন প্রগ্রেস বার স্টাইল:
- অ্যাক্টিভ: প্রাইমারি কালার সহ গ্লো
- ইনঅ্যাক্টিভ: সাবটল muted ডট
- সোয়াইপ অবস্থা দেখাবে

---

## ফাইল পরিবর্তন

### `src/components/trading/HomePage.tsx`

**১. নতুন ইমপোর্ট যোগ:**
```tsx
import { Carousel, CarouselContent, CarouselItem, CarouselApi } from "@/components/ui/carousel";
import Autoplay from "embla-carousel-autoplay";
```

**২. ব্যানার গ্রেডিয়েন্ট আপডেট (banners array):**

প্রতিটি ব্যানারের জন্য নতুন থিম-ম্যাচিং গ্রেডিয়েন্ট:
```
gradient: "from-slate-900 via-violet-950/80 to-slate-900" (base)
icon_bg: "bg-gradient-to-br from-violet-500/30 to-fuchsia-500/20"
border: "border border-violet-500/20"
glow: "ring-1 ring-violet-500/20"
```

প্রতিটি ব্যানারে একটি accent color থাকবে (সবুজ, বেগুনি, গোলাপি ইত্যাদি) যা আইকন এবং ব্যাজে ব্যবহার হবে।

**৩. ক্যারোজেল কম্পোনেন্ট রিপ্লেস:**

বর্তমান:
```tsx
<div className="relative overflow-hidden rounded-2xl">
  {banners.map((banner, index) => (
    <button className={`${activeBanner === index ? "flex" : "hidden"}`}>
      ...
    </button>
  ))}
</div>
```

নতুন:
```tsx
<Carousel 
  opts={{ loop: true, align: "start" }}
  plugins={[Autoplay({ delay: 8000, stopOnInteraction: false })]}
  setApi={setCarouselApi}
  className="w-full"
>
  <CarouselContent className="-ml-2">
    {banners.map((banner) => (
      <CarouselItem key={banner.id} className="pl-2 basis-full">
        <button className="w-full bg-gradient-to-r ... rounded-2xl px-5 py-5">
          {/* Enhanced banner content */}
        </button>
      </CarouselItem>
    ))}
  </CarouselContent>
</Carousel>
```

**৪. নতুন State যোগ:**
```tsx
const [carouselApi, setCarouselApi] = useState<CarouselApi>();

// Sync carousel with activeBanner
useEffect(() => {
  if (!carouselApi) return;
  
  carouselApi.on("select", () => {
    setActiveBanner(carouselApi.selectedScrollSnap());
  });
}, [carouselApi]);
```

**৫. প্রগ্রেস ডটস আপডেট:**
```tsx
<div className="flex justify-center gap-1.5 mt-3">
  {banners.map((_, index) => (
    <button
      onClick={() => carouselApi?.scrollTo(index)}
      className={`rounded-full transition-all duration-300 ${
        activeBanner === index 
          ? "bg-primary w-5 h-1.5 shadow-lg shadow-primary/40" 
          : "bg-muted-foreground/20 w-1.5 h-1.5 hover:bg-muted-foreground/40"
      }`}
    />
  ))}
</div>
```

---

## নতুন ব্যানার ডিজাইন (ভিজ্যুয়াল)

```
┌─────────────────────────────────────────────────────────┐
│  ╔═══════╗                                             │
│  ║  🎰  ║   Mega Jackpot          ┌────────┐          │
│  ║ icon ║   Win up to $10,000     │  LIVE  │          │
│  ╚═══════╝                        └────────┘          │
│                                                        │
│  Gradient: slate-900 → violet-950 → slate-900         │
│  Icon: violet-500/30 glow + border                    │
│  Badge: primary/success color                          │
└─────────────────────────────────────────────────────────┘
   ●━━━━●  ●  ●  ●  ●  (swipeable dots)
```

---

## প্রত্যাশিত ফলাফল

1. **সোয়াইপ** - ডান/বাম টাচ সোয়াইপ করে ব্যানার চেঞ্জ করা যাবে
2. **থিম ম্যাচ** - গভীর বেগুনি + সবুজ accent যা dark mode এর সাথে পারফেক্ট
3. **বড় সাইজ** - আরও স্পেসিং, বড় আইকন, পড়তে সহজ
4. **গ্লাসমরফিজম** - আধুনিক, ক্লিন লুক
5. **স্মুথ অ্যানিমেশন** - সোয়াইপ + অটো-প্লে একসাথে কাজ করবে

