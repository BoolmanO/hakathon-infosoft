import Monitor from "lucide-react/icons/monitor";
import Moon from "lucide-react/icons/moon";
import Sun from "lucide-react/icons/sun";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type Theme = "light" | "dark" | "system";

const themeKey = "kerno.theme";
const themes = {
  light: { Icon: Sun, label: "Светлая тема", next: "dark" },
  dark: { Icon: Moon, label: "Тёмная тема", next: "system" },
  system: { Icon: Monitor, label: "Системная тема", next: "light" },
} as const satisfies Record<Theme, { Icon: typeof Sun; label: string; next: Theme }>;

function readTheme(): Theme {
  try {
    const value = localStorage.getItem(themeKey);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

let selectedTheme = readTheme();
applyTheme(selectedTheme);

const themeTransitionClass = "theme-transition";
const themeTransitionMs = 320;
let themeTransitionTimer = 0;

// Запасной вариант, когда View Transitions не поддерживаются: общая смена цветов.
function playFallbackTransition() {
  const root = document.documentElement;
  root.classList.add(themeTransitionClass);
  window.clearTimeout(themeTransitionTimer);
  themeTransitionTimer = window.setTimeout(() => {
    root.classList.remove(themeTransitionClass);
  }, themeTransitionMs);
}

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Плавное растворение: без перелистывания, новый слой мягко проявляется (см. styles.css).
function applyThemeChange(apply: () => void) {
  if (reduceMotion.matches) {
    apply();
    return;
  }
  if (typeof document.startViewTransition !== "function") {
    playFallbackTransition();
    apply();
    return;
  }
  document.startViewTransition(apply);
}

export function ThemeToggle({
  className,
  compact = false,
  sidebar = false,
}: {
  className?: string;
  compact?: boolean;
  sidebar?: boolean;
}) {
  const [theme, setTheme] = useState(selectedTheme);
  const { Icon, label, next } = themes[theme];

  function changeTheme() {
    applyThemeChange(() => {
      selectedTheme = next;
      applyTheme(next);
      setTheme(next);
      try {
        localStorage.setItem(themeKey, next);
      } catch {
        // The selection still applies for the current session.
      }
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      className={`min-h-9 min-w-9 border-transparent bg-transparent px-(--space-6) hover:bg-fill ${sidebar ? "[&_svg]:size-6" : "[&_svg]:size-5"} ${className ?? ""}`}
      onClick={changeTheme}
      aria-label={`${label}. Следующая: ${themes[next].label.toLowerCase()}`}
    >
      <Icon aria-hidden="true" className={sidebar ? "sidebar-glyph" : undefined} />
      <span className={sidebar ? "sidebar-label" : compact ? "sr-only" : "sr-only sm:not-sr-only"}>{label}</span>
    </Button>
  );
}
