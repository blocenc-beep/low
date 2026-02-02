import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { HelpCircle, MessageCircle, Mail, FileText, ExternalLink, ChevronRight } from "lucide-react";

interface HelpCenterProps {
  open: boolean;
  onClose: () => void;
}

const faqItems = [
  {
    question: "How do I buy tokens?",
    answer: "Go to Trade tab, select a token, enter amount and click Buy. Your order will be executed at market price or queued if limit order."
  },
  {
    question: "How do I withdraw funds?",
    answer: "Navigate to Wallet → Withdraw. Enter your wallet address and amount. Withdrawals are processed within 24 hours."
  },
  {
    question: "What is the conversion fee?",
    answer: "Instant conversions have a 0.5% fee. Trading on the orderbook has lower fees starting at 0.1%."
  },
  {
    question: "How do I create my own token?",
    answer: "Go to Menu → Create Token. Fill in the details and pay the listing fee. Your token will be reviewed and listed within 24-48 hours."
  },
  {
    question: "How does mining work?",
    answer: "Mining allows you to earn passive income by staking your funds. Higher hash rates mean more earnings."
  },
];

const supportOptions = [
  {
    icon: MessageCircle,
    label: "Live Chat",
    description: "Chat with support team",
    action: () => window.open('https://t.me/support', '_blank')
  },
  {
    icon: Mail,
    label: "Email Support",
    description: "support@cube3.app",
    action: () => window.location.href = 'mailto:support@cube3.app'
  },
  {
    icon: FileText,
    label: "Documentation",
    description: "Read our guides",
    action: () => window.open('/docs', '_blank')
  },
];

export const HelpCenter = ({ open, onClose }: HelpCenterProps) => {
  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="bottom" className="h-[85vh] rounded-t-3xl">
        <SheetHeader className="pb-4 border-b border-border">
          <SheetTitle className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-primary" />
            Help Center
          </SheetTitle>
        </SheetHeader>

        <div className="py-4 space-y-6 overflow-y-auto max-h-[calc(85vh-100px)]">
          {/* Support Options */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground px-1">Contact Support</p>
            {supportOptions.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.label}
                  onClick={option.action}
                  className="w-full flex items-center gap-3 p-4 rounded-xl hover:bg-muted/50 transition-colors group"
                >
                  <div className="p-2 rounded-lg bg-primary/10">
                    <Icon className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium">{option.label}</p>
                    <p className="text-xs text-muted-foreground">{option.description}</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              );
            })}
          </div>

          {/* FAQ Section */}
          <div className="space-y-3">
            <p className="text-sm font-medium text-muted-foreground px-1">Frequently Asked Questions</p>
            {faqItems.map((faq, index) => (
              <details
                key={index}
                className="group rounded-xl border border-border bg-muted/20 overflow-hidden"
              >
                <summary className="flex items-center justify-between p-4 cursor-pointer list-none">
                  <span className="text-sm font-medium pr-4">{faq.question}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 transition-transform group-open:rotate-90" />
                </summary>
                <div className="px-4 pb-4 text-sm text-muted-foreground">
                  {faq.answer}
                </div>
              </details>
            ))}
          </div>

          {/* App Info */}
          <div className="pt-4 border-t border-border text-center">
            <p className="text-xs text-muted-foreground">Cube3 Exchange v1.0.0</p>
            <p className="text-xs text-muted-foreground">© 2026 All rights reserved</p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};
