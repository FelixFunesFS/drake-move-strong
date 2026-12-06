import { Suspense, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { ThemeProvider, useTheme } from 'next-themes';
import { PortalSplash } from '@/components/portal/PortalSplash';
import { APP_THEME_PALETTES, APP_THEME_STORAGE_KEY } from '@/lib/appTheme';

const PUBLIC_THEME_COLOR = '#1A1A1A';

function setBrowserThemeColor(color: string) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

function ThemeDocumentSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('app-shell');
    return () => {
      // The theme library leaves its class and colour scheme behind; public pages must get neither.
      root.classList.remove('app-shell', 'dark', 'light');
      root.style.colorScheme = '';
      setBrowserThemeColor(PUBLIC_THEME_COLOR);
    };
  }, []);

  useEffect(() => {
    setBrowserThemeColor(APP_THEME_PALETTES[resolvedTheme === 'dark' ? 'dark' : 'light'].ground);
  }, [resolvedTheme]);

  return null;
}

/**
 * Layout route around every app surface (sign-in, Member, Coach, Owner, front desk). It stays mounted while
 * people move between them, so the Light/Dark tokens on <html> never drop mid-session.
 */
export default function AppThemeScope() {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey={APP_THEME_STORAGE_KEY} disableTransitionOnChange>
      <ThemeDocumentSync />
      <Suspense fallback={<PortalSplash />}>
        <Outlet />
      </Suspense>
    </ThemeProvider>
  );
}
