import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PortalSplashProps {
  label?: string;
  /** For the always-dark studio screens, which sit outside the Light/Dark scope. */
  dark?: boolean;
}

/** Full-screen placeholder while the account or a portal shell is loading. Follows the member's Light/Dark choice. */
export function PortalSplash({ label = 'Opening your account…', dark = false }: PortalSplashProps) {
  return (
    <div
      className={cn('flex min-h-dvh items-center justify-center bg-background px-6 text-foreground', dark && 'app-shell dark')}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="font-hero text-2xl uppercase tracking-[0.18em]">Drake Fitness</p>
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
