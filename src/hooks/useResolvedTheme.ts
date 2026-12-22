import { useState, useEffect } from "react";
import { useAppStore } from "../store/appStore.ts";

export function useResolvedTheme() {
  const { theme } = useAppStore();
  const [resolved, setResolved] = useState<"light" | "dark">("dark");

  useEffect(() => {
    if (theme === "dark") {
      setResolved("dark");
    } else if (theme === "light") {
      setResolved("light");
    } else {
      const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
      setResolved(prefersLight ? "light" : "dark");
      
      const mediaQuery = window.matchMedia("(prefers-color-scheme: light)");
      const handler = (e: MediaQueryListEvent) => {
        setResolved(e.matches ? "light" : "dark");
      };
      mediaQuery.addEventListener("change", handler);
      return () => mediaQuery.removeEventListener("change", handler);
    }
  }, [theme]);

  return resolved;
}
