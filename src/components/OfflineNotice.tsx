import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { cn } from '@/lib/utils';

/** Shown while the device is offline. Nothing private is stored on the device, so actions wait for the connection to return. */
export default function OfflineNotice({ action = 'Booking, check-in and payments', className }: { action?: string; className?: string }) {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center gap-3 rounded-xl border border-accent bg-accent/15 p-4 text-sm text-foreground', className)}>
      <WifiOff className="h-5 w-5 shrink-0 text-accent" aria-hidden />
      <p><strong>You are offline.</strong> {action} will work again when your connection is back. What you see may be out of date.</p>
    </div>
  );
}
