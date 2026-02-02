import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ChatBubble } from "@/components/ChatBubble";
import { CubeLoader } from "@/components/ui/cube-loader";
import { useWakeLock } from "@/hooks/useWakeLock";
import { useUserHeartbeat } from "@/hooks/useUserHeartbeat";

// Lazy load pages for code splitting
const Trade = lazy(() => import("./pages/Trade"));
const Auth = lazy(() => import("./pages/Auth"));
const Admin = lazy(() => import("./pages/Admin"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Loading component with skeleton + glass effect
const PageLoader = () => (
  <div className="h-screen w-screen bg-background/80 backdrop-blur-xl overflow-hidden">
    {/* Top Header Skeleton */}
    <div className="h-14 border-b border-border/20 bg-card/30 backdrop-blur-md flex items-center justify-between px-4">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl bg-muted/40 animate-pulse" />
        <div className="w-24 h-5 rounded-lg bg-muted/30 animate-pulse" />
      </div>
      <div className="flex items-center gap-2">
        <div className="w-20 h-8 rounded-full bg-muted/30 animate-pulse" />
        <div className="w-10 h-10 rounded-full bg-muted/40 animate-pulse" />
      </div>
    </div>
    
    {/* Main Content Skeleton */}
    <div className="p-4 space-y-4">
      {/* Balance Card Skeleton */}
      <div className="h-32 rounded-2xl bg-gradient-to-br from-card/50 to-card/30 border border-border/20 backdrop-blur-sm p-5 animate-pulse">
        <div className="w-16 h-3 rounded bg-muted/30 mb-3" />
        <div className="w-32 h-8 rounded-lg bg-muted/40 mb-4" />
        <div className="flex gap-2">
          <div className="w-20 h-8 rounded-full bg-muted/30" />
          <div className="w-20 h-8 rounded-full bg-muted/30" />
        </div>
      </div>
      
      {/* Action Buttons Skeleton */}
      <div className="flex gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex-1 h-16 rounded-2xl bg-card/40 border border-border/20 animate-pulse" />
        ))}
      </div>
      
      {/* Chart Area Skeleton */}
      <div className="h-48 rounded-2xl bg-card/30 border border-border/20 backdrop-blur-sm animate-pulse flex items-end justify-center p-4">
        <div className="flex items-end gap-1.5 h-full w-full">
          {[40, 60, 35, 80, 55, 70, 45, 90, 65, 50, 75, 85].map((h, i) => (
            <div 
              key={i} 
              className="flex-1 bg-muted/20 rounded-t"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
      
      {/* List Items Skeleton */}
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-card/30 border border-border/20 flex items-center px-4 gap-3 animate-pulse">
            <div className="w-10 h-10 rounded-full bg-muted/40" />
            <div className="flex-1">
              <div className="w-24 h-4 rounded bg-muted/30 mb-2" />
              <div className="w-16 h-3 rounded bg-muted/20" />
            </div>
            <div className="w-16 h-5 rounded bg-muted/30" />
          </div>
        ))}
      </div>
    </div>
    
    {/* Center Loader */}
    <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
      <div className="p-4 rounded-2xl bg-card/60 backdrop-blur-xl border border-border/30 shadow-2xl">
        <CubeLoader size={40} />
      </div>
    </div>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000, // Increased from 10s to 30s
      gcTime: 120000, // Increased from 60s to 120s
      refetchOnWindowFocus: false,
    },
  },
});

// Wake Lock and User Activity wrapper component
const AppProviders = ({ children }: { children: React.ReactNode }) => {
  useWakeLock();
  useUserHeartbeat(); // Track user activity for auto-pause bots
  return <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AppProviders>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Trade />} />
              <Route path="/auth" element={<Auth />} />
              {/* Hidden admin portal - security through obscurity */}
              <Route path="/nexus-vault-786-ctrl" element={<Admin />} />
              {/* Decoy routes - all redirect to 404 */}
              <Route path="/admin" element={<NotFound />} />
              <Route path="/dashboard" element={<NotFound />} />
              <Route path="/login" element={<NotFound />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          <ChatBubble />
        </BrowserRouter>
      </AppProviders>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
