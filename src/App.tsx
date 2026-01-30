import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ChatBubble } from "@/components/ChatBubble";
import { CubeLoader } from "@/components/ui/cube-loader";

// Lazy load pages for code splitting
const Trade = lazy(() => import("./pages/Trade"));
const Auth = lazy(() => import("./pages/Auth"));
const TokenAdmin = lazy(() => import("./pages/TokenAdmin"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Loading component with cube animation
const PageLoader = () => (
  <div className="h-screen w-screen flex items-center justify-center bg-background">
    <CubeLoader size={50} />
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

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Trade />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/admin/token/:tokenId" element={<TokenAdmin />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        <ChatBubble />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
