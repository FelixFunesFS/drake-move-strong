import { Link } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ChallengeCard } from '@/components/challenges/ChallengeCard';
import { useChallengeOverview } from '@/hooks/useChallenges';
import { challengePhase, type Challenge } from '@/lib/challenges';

export default function MemberChallenges() {
  const overview = useChallengeOverview();
  const today = overview.data?.today ?? '';
  const all = overview.data?.challenges ?? [];
  const live = (challenge: Challenge) => challenge.status === 'published' && challengePhase(challenge, today) !== 'closed';
  const mine = all.filter(challenge => challenge.me && live(challenge));
  const open = all.filter(challenge => !challenge.me && live(challenge));
  const past = all.filter(challenge => challenge.me && !live(challenge));

  const group = (id: string, title: string, items: Challenge[]) => items.length > 0 && (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="font-hero text-xl uppercase">{title}</h2>
      <div className="grid gap-3 lg:grid-cols-2">{items.map(challenge => <ChallengeCard key={challenge.id} challenge={challenge} today={today} />)}</div>
    </section>
  );

  return (
    <>
      <SEO title="Challenges" description="Studio challenges at Drake Fitness, free with your membership." canonical="https://www.drake.fitness/member/challenges" />
      <div className="space-y-6">
        <header>
          <p className="app-kicker">Free with your membership</p>
          <h1 className="font-hero text-3xl uppercase md:text-4xl">Challenges</h1>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">Join in, log as you go and finish alongside the rest of the studio.</p>
        </header>

        {overview.isLoading ? (
          <div className="grid gap-3 lg:grid-cols-2"><Skeleton className="h-36 rounded-xl" /><Skeleton className="h-36 rounded-xl" /></div>
        ) : overview.isError ? (
          <div role="alert" className="rounded-xl border border-destructive p-5 text-sm">
            <p className="text-destructive">We couldn't load the challenges.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => overview.refetch()}>Try again</Button>
          </div>
        ) : (
          <>
            {overview.data && !overview.data.eligible && all.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-sm text-foreground">
                <p className="min-w-0 flex-1"><strong className="block font-semibold">Challenges come with every membership.</strong><span className="text-muted-foreground">Start a membership to join in and log your progress.</span></p>
                <Button asChild><Link to="/member/billing">See memberships</Link></Button>
              </div>
            )}
            {group('your-challenges', 'Your challenges', mine)}
            {group('open-challenges', mine.length ? 'More to join' : 'Open to join', open)}
            {group('past-challenges', 'Finished and past', past)}
            {all.length === 0 && (
              <div className="rounded-xl border border-dashed bg-card p-8 text-center text-foreground">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-highlight text-highlight-foreground"><Trophy className="h-6 w-6" aria-hidden /></span>
                <p className="mt-3 font-hero text-xl uppercase">No challenge running right now</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">The next one will appear here and on your home screen as soon as it opens.</p>
                <Button asChild variant="outline" className="mt-4"><Link to="/member/bookings">Book a class</Link></Button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
