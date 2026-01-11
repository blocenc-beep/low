import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { X, ChevronRight, ChevronLeft, Sparkles } from "lucide-react";

interface TutorialStep {
  target: string;
  title: string;
  description: string;
  position: "top" | "bottom" | "left" | "right";
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    target: ".trading-chart",
    title: "📈 Price Chart",
    description: "Real-time candlestick chart showing price movements. Drag to scroll back in time.",
    position: "bottom"
  },
  {
    target: ".orderbook",
    title: "📊 Order Book",
    description: "Live buy and sell orders. Click any price to set it as your limit order price.",
    position: "left"
  },
  {
    target: ".trade-panel",
    title: "💱 Trade Panel",
    description: "Place market or limit orders here. Use the percentage buttons to quickly set amounts.",
    position: "top"
  },
  {
    target: ".earn-tab",
    title: "🎁 Earn",
    description: "Play games, join lottery, and claim rewards to earn more USDT!",
    position: "top"
  },
  {
    target: ".menu-button",
    title: "⚙️ Menu",
    description: "Access your profile, create tokens, send money, and adjust settings.",
    position: "left"
  }
];

interface OnboardingTutorialProps {
  onComplete: () => void;
}

export const OnboardingTutorial = ({ onComplete }: OnboardingTutorialProps) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);
  const [isVisible, setIsVisible] = useState(true);

  const step = TUTORIAL_STEPS[currentStep];

  useEffect(() => {
    const updateHighlight = () => {
      const element = document.querySelector(step.target);
      if (element) {
        const rect = element.getBoundingClientRect();
        setHighlightRect(rect);
      }
    };

    updateHighlight();
    window.addEventListener('resize', updateHighlight);
    
    // Small delay to ensure elements are rendered
    const timeout = setTimeout(updateHighlight, 100);

    return () => {
      window.removeEventListener('resize', updateHighlight);
      clearTimeout(timeout);
    };
  }, [currentStep, step.target]);

  const handleNext = () => {
    if (currentStep < TUTORIAL_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleComplete = () => {
    localStorage.setItem('onboarding-complete', 'true');
    setIsVisible(false);
    onComplete();
  };

  if (!isVisible) return null;

  const getTooltipPosition = () => {
    if (!highlightRect) return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };

    const padding = 16;
    const tooltipWidth = 280;
    const tooltipHeight = 150;

    switch (step.position) {
      case "bottom":
        return {
          top: `${highlightRect.bottom + padding}px`,
          left: `${Math.min(Math.max(highlightRect.left + highlightRect.width / 2 - tooltipWidth / 2, padding), window.innerWidth - tooltipWidth - padding)}px`,
        };
      case "top":
        return {
          top: `${highlightRect.top - tooltipHeight - padding}px`,
          left: `${Math.min(Math.max(highlightRect.left + highlightRect.width / 2 - tooltipWidth / 2, padding), window.innerWidth - tooltipWidth - padding)}px`,
        };
      case "left":
        return {
          top: `${Math.min(Math.max(highlightRect.top + highlightRect.height / 2 - tooltipHeight / 2, padding), window.innerHeight - tooltipHeight - padding)}px`,
          left: `${Math.max(highlightRect.left - tooltipWidth - padding, padding)}px`,
        };
      case "right":
        return {
          top: `${Math.min(Math.max(highlightRect.top + highlightRect.height / 2 - tooltipHeight / 2, padding), window.innerHeight - tooltipHeight - padding)}px`,
          left: `${Math.min(highlightRect.right + padding, window.innerWidth - tooltipWidth - padding)}px`,
        };
      default:
        return { top: '50%', left: '50%' };
    }
  };

  return (
    <div className="fixed inset-0 z-[100]">
      {/* Overlay with cutout */}
      <div className="absolute inset-0 bg-black/70" />
      
      {/* Highlighted area */}
      {highlightRect && (
        <div
          className="absolute border-2 border-primary rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.7)] pointer-events-none animate-pulse"
          style={{
            top: highlightRect.top - 4,
            left: highlightRect.left - 4,
            width: highlightRect.width + 8,
            height: highlightRect.height + 8,
          }}
        />
      )}

      {/* Tooltip */}
      <div
        className="absolute w-[280px] bg-card border border-border rounded-xl p-4 shadow-2xl animate-in fade-in slide-in-from-bottom-2"
        style={getTooltipPosition()}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">
              Step {currentStep + 1} of {TUTORIAL_STEPS.length}
            </span>
          </div>
          <button
            onClick={handleComplete}
            className="p-1 hover:bg-secondary rounded"
            aria-label="Skip tutorial"
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <h3 className="font-semibold text-lg mb-1">{step.title}</h3>
        <p className="text-sm text-muted-foreground mb-4">{step.description}</p>

        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleComplete}
            className="text-muted-foreground"
          >
            Skip
          </Button>
          <div className="flex gap-2">
            {currentStep > 0 && (
              <Button variant="outline" size="sm" onClick={handlePrev}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
            )}
            <Button size="sm" onClick={handleNext}>
              {currentStep === TUTORIAL_STEPS.length - 1 ? (
                "Done"
              ) : (
                <>
                  Next <ChevronRight className="w-4 h-4 ml-1" />
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Progress dots */}
        <div className="flex justify-center gap-1 mt-3">
          {TUTORIAL_STEPS.map((_, index) => (
            <div
              key={index}
              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                index === currentStep ? 'bg-primary' : 'bg-muted'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};