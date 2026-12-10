import { useSearchParams } from 'react-router-dom';
import ReturnAudiencePanel from '@/components/admin/messaging/ReturnAudiencePanel';
import ActivityPanel from '@/components/admin/messaging/ActivityPanel';
import EnrollmentsPanel from '@/components/admin/messaging/EnrollmentsPanel';
import SequencesPanel from '@/components/admin/messaging/SequencesPanel';
import TemplatesPanel from '@/components/admin/messaging/TemplatesPanel';
import LeadAlertSettings from '@/components/admin/messaging/LeadAlertSettings';
import { SEO } from '@/components/SEO';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const TABS = [
  { value: 'sequences', label: 'Sequences' },
  { value: 'emails', label: 'Emails & texts' },
  { value: 'members', label: 'Enrolled members' },
  { value: 'activity', label: 'Activity' },
  { value: 'return', label: 'Return campaigns' },
];

/** Sequence manager: turn sequences on or off, edit copy and timing, preview, manage enrolled members, and watch delivery. */
export default function MessagingMonitor() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(item => item.value === params.get('tab')) ? params.get('tab') ?? 'sequences' : 'sequences';
  return (
    <>
      <SEO title="Messaging" description="Automated emails and texts for Drake Fitness members." />
      <div className="space-y-6">
        <div>
          <h1 className="font-hero text-3xl uppercase md:text-4xl">Messaging</h1>
          <p className="mt-1 text-muted-foreground">Automated emails and texts: sequences, wording, who is enrolled, and what was sent.</p>
        </div>
        <Tabs value={tab} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; })}>
          <TabsList className="h-auto flex-wrap justify-start">{TABS.map(item => <TabsTrigger key={item.value} value={item.value}>{item.label}</TabsTrigger>)}</TabsList>
          <TabsContent value="sequences" className="mt-6"><SequencesPanel /></TabsContent>
          <TabsContent value="emails" className="mt-6 space-y-5"><LeadAlertSettings /><TemplatesPanel /></TabsContent>
          <TabsContent value="members" className="mt-6"><EnrollmentsPanel /></TabsContent>
          <TabsContent value="return" className="mt-6"><ReturnAudiencePanel /></TabsContent>
          <TabsContent value="activity" className="mt-6"><ActivityPanel /></TabsContent>
        </Tabs>
      </div>
    </>
  );
}
