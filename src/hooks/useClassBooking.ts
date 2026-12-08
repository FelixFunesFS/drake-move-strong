import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { flushQueuedMessages } from '@/lib/messagingClient';
import { getStripeEnvironment } from '@/lib/stripe';

/** Sandbox in previews, live on the published site (also when live payments are not switched on yet). */
export function billingEnvironment(): 'sandbox' | 'live' {
  try { return getStripeEnvironment(); } catch { return 'live'; }
}

/** One-tap book and cancel through the checked booking functions; refreshes every member view that shows credits or classes. */
export function useClassBooking(onChange?: () => void) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const pending = useRef(false);

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['member-home'] });
    void queryClient.invalidateQueries({ queryKey: ['billing'] });
    flushQueuedMessages(); // confirmation or cancellation email goes out now, not at the next hourly run
    onChange?.();
  }, [queryClient, onChange]);

  const book = useCallback(async (scheduleId: string) => {
    if (pending.current) return false;
    pending.current = true;
    setBusyId(scheduleId);
    try {
    const { data, error } = await supabase.rpc('book_class_atomic', { _schedule_id: scheduleId, _environment: billingEnvironment() });
    if (error) { toast.error(error.message); return false; }
    const result = data as { outcome?: string; waitlist_position?: number } | null;
    toast.success(result?.outcome === 'waitlisted' ? `Class is full — you're #${result.waitlist_position} on the waitlist` : "You're booked. See you in class!");
    refresh();
    return true;
    } catch { toast.error('Could not book class. Please try again.'); return false; }
    finally { pending.current = false; setBusyId(null); }
  }, [refresh]);

  const cancel = useCallback(async (bookingId: string) => {
    if (pending.current) return false;
    pending.current = true;
    setBusyId(bookingId);
    try {
    const { data, error } = await supabase.rpc('cancel_booking_atomic', { _booking_id: bookingId, _environment: billingEnvironment() });
    if (error) { toast.error(error.message); return false; }
    const result = data as { refunded_credits?: number } | null;
    toast.success(result?.refunded_credits ? 'Booking cancelled — your credit is back' : 'Booking cancelled');
    refresh();
    return true;
    } catch { toast.error('Could not cancel booking. Please try again.'); return false; }
    finally { pending.current = false; setBusyId(null); }
  }, [refresh]);

  return { book, cancel, busyId };
}
