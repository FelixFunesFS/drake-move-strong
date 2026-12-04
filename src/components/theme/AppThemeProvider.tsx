import { ReactNode, useEffect } from "react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { APP_THEME_PALETTES, APP_THEME_STORAGE_KEY } from "@/lib/appTheme";

const PUBLIC_THEME_COLOR = "#1A1A1A";

function AppThemeSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("app-shell");
    return () => {
      root.classList.remove("app-shell", "dark");
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", PUBLIC_THEME_COLOR);
    };
  }, []);

  useEffect(() => {
    const mode = resolvedTheme === "dark" ? "dark" : "light";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", APP_THEME_PALETTES[mode].ground);
  }, [resolvedTheme]);

  return null;
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey={APP_THEME_STORAGE_KEY}
      disableTransitionOnChange
    >
      <AppThemeSync />
      {children}
    </NextThemesProvider>
  );
}