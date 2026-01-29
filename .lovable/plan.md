

# $RAIN Button যোগ করা HomePage-এ

## কাজের সারাংশ
"Daily" button এর বদলে "$RAIN" (Watch & Earn) button বসাবো যেটা click করলে Earn tab-এ $RAIN section-এ নিয়ে যাবে।

---

## বর্তমান অবস্থা

```
features1 = [
  Savings, Daily, Quests, Bank, Mining
]
```

"Daily" button এর কোনো functionality নেই - শুধু placeholder।

---

## করতে হবে

### ১. features1 Array আপডেট

**আগে:**
```typescript
{ id: "daily", label: "Daily", icon: CalendarDays, color: "text-orange-400", bgColor: "bg-orange-400/20" }
```

**পরে:**
```typescript
{ id: "rain", label: "$RAIN", icon: DollarSign, color: "text-emerald-400", bgColor: "bg-emerald-400/20" }
```

- Icon: `DollarSign` (EarnPage-এর $RAIN section থেকে নেওয়া)
- Color: Emerald/Green ($RAIN এর theme অনুযায়ী)

### ২. Click Handler যোগ করা

features1 এর button-এ onClick handler যোগ করতে হবে যাতে:
- "$RAIN" click করলে `onTabChange("earn")` call হবে
- Earn tab open হবে এবং $RAIN section দেখাবে

### ৩. Icon Import

`DollarSign` icon import করতে হবে (lucide-react থেকে)।

---

## ফাইল পরিবর্তন

| File | Change |
|------|--------|
| `src/components/trading/HomePage.tsx` | features1 এ "daily" → "rain", onClick handler যোগ |

---

## UI Preview

```text
আগে:
[Savings] [Daily] [Quests] [Bank] [Mining]

পরে:
[Savings] [$RAIN] [Quests] [Bank] [Mining]
           ↑
     Green icon, "$RAIN" label
     Click = Earn tab এ যাবে
```

