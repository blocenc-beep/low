
# এডমিন পোর্টাল অপটিমাইজেশন প্ল্যান

## বর্তমান সমস্যা বিশ্লেষণ

### 1. কোড স্প্লিটিং নেই
- `AdminRequestsPanel` সরাসরি `WalletPage.tsx` এ import করা আছে
- সব ইউজার এডমিন কোড লোড করছে যদিও ৯৯% ইউজার এটা use করে না

### 2. সিকিউরিটি দুর্বলতা (Critical)
- কোন `user_roles` টেবিল নেই
- `deposit_requests` এবং `withdrawal_requests` এর RLS পলিসি `USING (true)` দিয়ে সেট করা
- **যেকোন authenticated user এডমিন অপারেশন করতে পারছে!**
- UI-তে admin button hide করলেও API-তে protection নেই

### 3. পারফরম্যান্স সমস্যা
- কোন pagination নেই (শুধু `.limit(50)` আছে)
- ১০,০০০+ requests হলে slow হবে

---

## সমাধান আর্কিটেকচার

```text
┌─────────────────────────────────────────────────────────────┐
│                    ADMIN PORTAL SYSTEM                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   ┌──────────────┐    ┌──────────────┐    ┌──────────────┐  │
│   │  user_roles  │────│  has_role()  │────│  RLS Policies │  │
│   │    Table     │    │   Function   │    │   (Secure)   │  │
│   └──────────────┘    └──────────────┘    └──────────────┘  │
│                                                              │
│   ┌──────────────────────────────────────────────────────┐  │
│   │              React.lazy() Admin Route               │  │
│   │                                                      │  │
│   │   /admin (lazy loaded) ─── Protected Route Guard    │  │
│   │         │                       │                    │  │
│   │         ▼                       ▼                    │  │
│   │   AdminDashboard          useAdminRole Hook         │  │
│   │         │                       │                    │  │
│   │         ▼                       ▼                    │  │
│   │   Paginated Tables        Database Role Check       │  │
│   └──────────────────────────────────────────────────────┘  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## ধাপ ১: ডাটাবেস - Role System তৈরি

### 1.1 Enum এবং Table তৈরি

```sql
-- Role enum তৈরি
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

-- user_roles টেবিল তৈরি
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, role)
);

-- RLS Enable
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Policy: শুধু admin রা দেখতে পারবে
CREATE POLICY "Admins can view all roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
```

### 1.2 Security Definer Function

```sql
-- Recursive RLS এড়াতে security definer function
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;
```

### 1.3 Deposit/Withdraw RLS Update

```sql
-- পুরাতন unsafe policies drop করা
DROP POLICY IF EXISTS "Admins can view all deposit requests" ON deposit_requests;
DROP POLICY IF EXISTS "Admins can update deposit requests" ON deposit_requests;

-- নতুন secure policies
CREATE POLICY "Admins can view all deposit requests"
  ON deposit_requests FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Admins can update deposit requests"
  ON deposit_requests FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Same for withdrawal_requests
DROP POLICY IF EXISTS "Admins can view all withdrawal requests" ON withdrawal_requests;
DROP POLICY IF EXISTS "Admins can update withdraw requests" ON withdrawal_requests;

CREATE POLICY "Admins can view all withdrawal requests"
  ON withdrawal_requests FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Admins can update withdrawal requests"
  ON withdrawal_requests FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
```

---

## ধাপ ২: React Code Splitting

### 2.1 নতুন Admin Page তৈরি

**ফাইল:** `src/pages/Admin.tsx`

```typescript
// Lazy loaded admin dashboard
// শুধু admin রা access করলে এই কোড লোড হবে
```

### 2.2 App.tsx Route Update

```typescript
// Lazy load Admin page
const Admin = lazy(() => import("./pages/Admin"));

// Routes এ যোগ করা
<Route path="/admin" element={<Admin />} />
```

### 2.3 useAdminRole Hook তৈরি

**ফাইল:** `src/hooks/useAdminRole.ts`

```typescript
export const useAdminRole = () => {
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    const checkRole = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setLoading(false);
      
      // Database থেকে role check
      const { data } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .eq('role', 'admin')
        .maybeSingle();
      
      setIsAdmin(!!data);
      setLoading(false);
    };
    checkRole();
  }, []);
  
  return { isAdmin, loading };
};
```

### 2.4 Protected Route Guard

```typescript
// Admin page এ unauthorized access redirect করবে
const Admin = () => {
  const { isAdmin, loading } = useAdminRole();
  const navigate = useNavigate();
  
  useEffect(() => {
    if (!loading && !isAdmin) {
      toast.error("Access Denied");
      navigate("/");
    }
  }, [isAdmin, loading]);
  
  if (loading) return <CubeLoader />;
  if (!isAdmin) return null;
  
  return <AdminDashboard />;
};
```

---

## ধাপ ৩: Paginated Data Tables

### 3.1 Server-Side Pagination

```typescript
const ITEMS_PER_PAGE = 20;

const loadRequests = async (page: number, status?: string) => {
  const from = page * ITEMS_PER_PAGE;
  const to = from + ITEMS_PER_PAGE - 1;
  
  let query = supabase
    .from("deposit_requests")
    .select("*, profiles!inner(email)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  
  if (status) {
    query = query.eq("status", status);
  }
  
  const { data, count, error } = await query;
  return { data, totalCount: count };
};
```

### 3.2 Pagination UI Component

```typescript
// Simple pagination controls
<div className="flex items-center justify-between">
  <span>Showing {from + 1}-{to} of {totalCount}</span>
  <div className="flex gap-2">
    <Button onClick={() => setPage(p => p - 1)} disabled={page === 0}>
      Previous
    </Button>
    <Button onClick={() => setPage(p => p + 1)} disabled={!hasMore}>
      Next
    </Button>
  </div>
</div>
```

---

## ধাপ ৪: WalletPage থেকে Admin Access সরানো

### 4.1 Old Admin Access Remove

`WalletPage.tsx` থেকে `AdminRequestsPanel` import এবং related code সরিয়ে দেওয়া হবে। Admin শুধু `/admin` route থেকে access করতে পারবে।

### 4.2 Admin Button শুধু Admin দের জন্য

```typescript
// ProfileSettingsSheet বা Menu তে
const { isAdmin } = useAdminRole();

{isAdmin && (
  <Button onClick={() => navigate('/admin')}>
    Admin Panel
  </Button>
)}
```

---

## ফাইল পরিবর্তন Summary

| ফাইল | পরিবর্তন |
|------|----------|
| `src/App.tsx` | `/admin` route যোগ (lazy loaded) |
| `src/pages/Admin.tsx` | নতুন ফাইল - Protected admin dashboard |
| `src/hooks/useAdminRole.ts` | নতুন ফাইল - Role check hook |
| `src/components/admin/AdminDashboard.tsx` | নতুন ফাইল - Paginated tables |
| `src/components/trading/WalletPage.tsx` | Admin access সরানো |
| Database Migration | user_roles, has_role(), RLS policies |

---

## সিকিউরিটি গ্যারান্টি

1. **Database Level Protection:** RLS policies `has_role()` function ব্যবহার করে
2. **No Client-Side Bypass:** localStorage বা hardcoded credentials নেই
3. **Role Separation:** `user_roles` আলাদা টেবিলে (profiles এ নয়)
4. **Code Isolation:** Admin code শুধু admin দের জন্য লোড হয়

---

## পারফরম্যান্স উন্নতি

| Metric | আগে | পরে |
|--------|-----|-----|
| Initial Bundle Size | Admin code সবার জন্য | Admin code আলাদা chunk |
| Data Load | সব ৫০টা একসাথে | ২০টা করে pagination |
| 10,000 Records | Slow/Crash | Smooth scrolling |
| Role Check | None | Server-side validated |
