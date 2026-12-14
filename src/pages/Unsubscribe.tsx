import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, MailX } from 'lucide-react';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { BrandWordmark } from "@/components/BrandWordmark";

type Scope = 'marketing' | 'all' | 'resubscribe';
type State = { step: 'loading' } | { step: 'invalid'; message: string } | { step: 'ready'; email: string } | { step: 'done'; email: string; scope: Scope };

const DONE_COPY: Record<Scope, string> = {
  marketing: 'You will no longer get tips, offers or milestone emails. Class reminders still arrive.',
  all: 'You will no longer get reminders, tips or offers by email.',
  resubscribe: 'You are subscribed again to reminders, tips and offers.',
};

/** Landing page for the unsubscribe link in emails; works without signing in. */
export default function Unsubscribe() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<State>({ step: 'loading' });
  const [busy, setBusy] = useState<Scope | null>(null);

  async function call(scope: 'check' | Scope) {
    const { data, error } = await supabase.functions.invoke('email-unsubscribe', { body: { token, scope } });
    if (error || !data?.email) throw new Error('This unsubscribe link is not valid or has expired.');
    return data.email as string;
  }
  useEffect(() => {
    call('check').then(email => setState({ step: 'ready', email })).catch((error: Error) => setState({ step: 'invalid', message: error.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function apply(scope: Scope) {
    setBusy(scope);
    try { setState({ step: 'done', email: await call(scope), scope }); }
    catch (error) { setState({ step: 'invalid', message: (error as Error).message }); }
    finally { setBusy(null); }
  }

  return (
    <>
      <SEO title="Email Preferences | Drake Fitness" description="Manage the emails you receive from Drake Fitness." noindex />
      <main className="flex min-h-dvh items-center justify-center bg-drake-dark px-4 py-12">
        <div className="w-full max-w-md rounded-2xl bg-card p-8 text-center shadow-card" aria-live="polite">
          <BrandWordmark tone="white" alt="Drake Fitness" className="mx-auto mb-6 w-40 rounded-lg bg-drake-dark p-3" />
          {state.step === 'loading' && <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" aria-label="Checking your link" />}
          {state.step === 'invalid' && (
            <>
              <MailX className="mx-auto mb-3 h-10 w-10 text-destructive" />
              <h1 className="font-hero text-2xl uppercase">Link not recognised</h1>
              <p role="alert" className="mt-2 text-muted-foreground">{state.message} You can change your email settings any time in the member app under Membership &amp; Billing.</p>
              <Button asChild className="mt-6"><Link to="/member/billing">Open member app</Link></Button>
            </>
          )}
          {state.step === 'ready' && (
            <>
              <h1 className="font-hero text-2xl uppercase">Email preferences</h1>
              <p className="mt-2 text-muted-foreground">Choose what to stop for <strong className="text-foreground">{state.email}</strong>. Booking confirmations, class changes and billing notices are always sent.</p>
              <div className="mt-6 grid gap-3">
                <Button disabled={Boolean(busy)} onClick={() => apply('marketing')}>{busy === 'marketing' ? 'Saving…' : 'Stop tips and offers'}</Button>
                <Button variant="outline" disabled={Boolean(busy)} onClick={() => apply('all')}>{busy === 'all' ? 'Saving…' : 'Stop reminders too'}</Button>
              </div>
            </>
          )}
          {state.step === 'done' && (
            <>
              <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-primary" />
              <h1 className="font-hero text-2xl uppercase">{state.scope === 'resubscribe' ? 'Welcome back' : 'You are unsubscribed'}</h1>
              <p className="mt-2 text-muted-foreground">{DONE_COPY[state.scope]}</p>
              {state.scope !== 'resubscribe' && <Button variant="link" disabled={Boolean(busy)} onClick={() => apply('resubscribe')} className="mt-4">{busy ? 'Saving…' : 'That was a mistake — resubscribe'}</Button>}
            </>
          )}
        </div>
      </main>
    </>
  );
}
