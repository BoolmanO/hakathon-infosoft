import Moon from "lucide-react/icons/moon";
import Sun from "lucide-react/icons/sun";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { Toggle } from "@/components/ui/toggle";

type Theme = "light" | "dark";

const themeKey = "kerno.theme";
const systemScheme = window.matchMedia("(prefers-color-scheme: dark)");

function readTheme(): Theme | null {
  try {
    const value = localStorage.getItem(themeKey);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function subscribeToSystemScheme(onChange: () => void) {
  systemScheme.addEventListener("change", onChange);
  return () => systemScheme.removeEventListener("change", onChange);
}

function prefersDark() {
  return systemScheme.matches;
}

export function ThemeToggle({
  className,
  compact = false,
  iconClassName = "size-5",
}: {
  className?: string;
  /** Свёрнутое меню: остаётся только значок, подпись уходит в скрытый текст. */
  compact?: boolean;
  iconClassName?: string;
}) {
  const [theme, setTheme] = useState(readTheme);
  const systemIsDark = useSyncExternalStore(subscribeToSystemScheme, prefersDark);
  const isDark = theme === null ? systemIsDark : theme === "dark";
  const Icon = isDark ? Moon : Sun;
  const label = isDark ? "Тёмная тема" : "Светлая тема";
  const nextThemeLabel = isDark ? "светлую" : "тёмную";

  useLayoutEffect(() => {
    if (theme !== null) document.documentElement.dataset.theme = theme;
  }, [theme]);

  function changeTheme(dark: boolean) {
    const nextTheme = dark ? "dark" : "light";
    setTheme(nextTheme);
    try {
      localStorage.setItem(themeKey, nextTheme);
    } catch {
      // The selection still applies for the current session.
    }
  }

  return (
    <Toggle
      className={className}
      pressed={isDark}
      onPressedChange={changeTheme}
      aria-label={`${label}. Переключить на ${nextThemeLabel}`}
      aria-pressed={undefined}
    >
      <Icon aria-hidden="true" className={iconClassName} />
      <span className={compact ? "sr-only" : "sr-only sm:not-sr-only"}>{label}</span>
    </Toggle>
  );
}
