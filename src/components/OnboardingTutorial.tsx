import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { X, ChevronRight, ChevronLeft, Sparkles } from "lucide-react";

interface TutorialStep {
  target: string;
  title: string;
  description: string;
  position: "top" | "bottom" | "left" | "right" | "center";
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
  const [elementFound, setElementFound] = useState(false);

  const step = TUTORIAL_STEPS[currentStep];

  const updateHighlight = useCallback(() => {
    const element = document.querySelector(step.target);
    if (element) {
      const rect = element.getBoundingClientRect();
      // Only update if element is visible in viewport
      if (rect.width > 0 && rect.height > 0) {
        setHighlightRect(rect);
        setElementFound(true);
        return;
      }
    }
    setElementFound(false);
    setHighlightRect(null);
  }, [step.target]);

  useEffect(() => {
    updateHighlight();
    
    // Multiple attempts to find element
    const intervals = [100, 300, 500, 1000];
    const timeouts = intervals.map(delay => 
      setTimeout(updateHighlight, delay)
    );

    window.addEventListener('resize', updateHighlight);
    window.addEventListener('scroll', updateHighlight, true);

    return () => {
      window.removeEventListener('resize', updateHighlight);
      window.removeEventListener('scroll', updateHighlight, true);
      timeouts.forEach(clearTimeout);
    };
  }, [currentStep, updateHighlight]);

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

  const getTooltipPosition = (): React.CSSProperties => {
    const tooltipWidth = 300;
    const tooltipHeight = 180;
    const padding = 20;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // If element not found, center the tooltip
    if (!highlightRect || !elementFound) {
      return {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      };
    }

    let top: number;
    let left: number;

    const elementCenterX = highlightRect.left + highlightRect.width / 2;
    const elementCenterY = highlightRect.top + highlightRect.height / 2;

    switch (step.position) {
      case "bottom":
        top = highlightRect.bottom + padding;
        left = elementCenterX - tooltipWidth / 2;
        // If goes below viewport, try top
        if (top + tooltipHeight > viewportHeight - padding) {
          top = highlightRect.top - tooltipHeight - padding;
        }
        break;

      case "top":
        top = highlightRect.top - tooltipHeight - padding;
        left = elementCenterX - tooltipWidth / 2;
        // If goes above viewport, try bottom
        if (top < padding) {
          top = highlightRect.bottom + padding;
        }
        break;

      case "left":
        top = elementCenterY - tooltipHeight / 2;
        left = highlightRect.left - tooltipWidth - padding;
        // If goes off left side, try right
        if (left < padding) {
          left = highlightRect.right + padding;
        }
        break;

      case "right":
        top = elementCenterY - tooltipHeight / 2;
        left = highlightRect.right + padding;
        // If goes off right side, try left
        if (left + tooltipWidth > viewportWidth - padding) {
          left = highlightRect.left - tooltipWidth - padding;
        }
        break;

      default:
        return {
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
        };
    }

    // Clamp to viewport bounds
    left = Math.max(padding, Math.min(left, viewportWidth - tooltipWidth - padding));
    top = Math.max(padding, Math.min(top, viewportHeight - tooltipHeight - padding));

    return {
      position: 'fixed',
      top: `${top}px`,
      left: `${left}px`,
    };
  };

  return (
    <div className="fixed inset-0 z-[9999] pointer-events-none">
      {/* Semi-transparent overlay */}
      <div className="absolute inset-0 bg-black/75 pointer-events-auto" onClick={(e) => e.stopPropagation()} />
      
      {/* Highlighted area cutout */}
      {highlightRect && elementFound && (
        <div
          className="absolute border-2 border-primary rounded-lg z-[10000] pointer-events-none"
          style={{
            top: highlightRect.top - 6,
            left: highlightRect.left - 6,
            width: highlightRect.width + 12,
            height: highlightRect.height + 12,
            boxShadow: `
              0 0 0 4px rgba(251, 191, 36, 0.3),
              0 0 20px rgba(251, 191, 36, 0.4),
              0 0 0 9999px rgba(0, 0, 0, 0.75)
            `,
          }}
        />
      )}

      {/* Tooltip Card */}
      <div
        className="w-[300px] bg-card border border-border rounded-2xl p-5 shadow-2xl pointer-events-auto z-[10001]"
        style={getTooltipPosition()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              Step {currentStep + 1} of {TUTORIAL_STEPS.length}
            </span>
          </div>
          <button
            onClick={handleComplete}
            className="p-1.5 hover:bg-secondary rounded-lg transition-colors"
            aria-label="Close tutorial"
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {/* Content */}
        <h3 className="font-bold text-lg mb-2 text-foreground">{step.title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed mb-5">
          {step.description}
        </p>

        {/* Actions */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleComplete}
            className="text-muted-foreground hover:text-foreground"
          >
            Skip
          </Button>
          <div className="flex gap-2">
            {currentStep > 0 && (
              <Button 
                variant="outline" 
                size="sm" 
                onClick={handlePrev}
                className="h-9 w-9 p-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
            )}
            <Button 
              size="sm" 
              onClick={handleNext}
              className="h-9 px-4 bg-primary hover:bg-primary/90"
            >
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
        <div className="flex justify-center gap-1.5 mt-4">
          {TUTORIAL_STEPS.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrentStep(index)}
              className={`w-2 h-2 rounded-full transition-all ${
                index === currentStep 
                  ? 'bg-primary w-4' 
                  : 'bg-muted hover:bg-muted-foreground/50'
              }`}
              aria-label={`Go to step ${index + 1}`}
            />
          ))}
        </div>

        {/* Element not found message */}
        {!elementFound && (
          <p className="text-xs text-amber-500 mt-3 text-center">
            Scroll to see the highlighted element
          </p>
        )}
      </div>
    </div>
  );
};
