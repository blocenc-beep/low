import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Palette, Sun, Moon, Monitor, Check } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";

interface AppearanceSettingsProps {
  open: boolean;
  onClose: () => void;
}

const themes = [
  { 
    id: 'light', 
    name: 'Light', 
    icon: Sun, 
    description: 'Light mode for daytime',
    preview: 'bg-white border-gray-200'
  },
  { 
    id: 'dark', 
    name: 'Dark', 
    icon: Moon, 
    description: 'Dark mode for night',
    preview: 'bg-gray-900 border-gray-700'
  },
  { 
    id: 'system', 
    name: 'System', 
    icon: Monitor, 
    description: 'Follow system preference',
    preview: 'bg-gradient-to-r from-white to-gray-900 border-gray-400'
  },
];

export const AppearanceSettings = ({ open, onClose }: AppearanceSettingsProps) => {
  const { theme, setTheme } = useTheme();

  const handleSelectTheme = (themeId: string) => {
    setTheme(themeId);
    toast.success(`Theme changed to ${themes.find(t => t.id === themeId)?.name}`);
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="bottom" className="h-[50vh] rounded-t-3xl">
        <SheetHeader className="pb-4 border-b border-border">
          <SheetTitle className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-primary" />
            Appearance
          </SheetTitle>
        </SheetHeader>

        <div className="py-6 space-y-4">
          <p className="text-sm text-muted-foreground">Choose your preferred theme</p>
          
          <div className="grid grid-cols-3 gap-3">
            {themes.map((t) => {
              const Icon = t.icon;
              const isSelected = theme === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => handleSelectTheme(t.id)}
                  className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${
                    isSelected 
                      ? 'border-primary bg-primary/5' 
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className={`w-12 h-12 rounded-xl border-2 ${t.preview} flex items-center justify-center`}>
                    <Icon className={`w-5 h-5 ${t.id === 'light' ? 'text-amber-500' : t.id === 'dark' ? 'text-blue-400' : 'text-gray-500'}`} />
                  </div>
                  <span className="text-xs font-medium">{t.name}</span>
                  {isSelected && (
                    <Check className="w-4 h-4 text-primary" />
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-muted-foreground text-center pt-4">
            {theme === 'system' 
              ? "Theme will automatically adjust based on your device settings"
              : `Currently using ${theme} mode`}
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
};
