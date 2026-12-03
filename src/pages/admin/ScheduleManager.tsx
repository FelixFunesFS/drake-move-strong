import { useSearchParams } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import ScheduleSyncHealth from '@/components/admin/ScheduleSyncHealth';
import CheckInPanel from '@/components/admin/schedule/CheckInPanel';
import InstructorsPanel from '@/components/admin/schedule/InstructorsPanel';
import SessionsPanel from '@/components/admin/schedule/SessionsPanel';
import TemplatesPanel from '@/components/admin/schedule/TemplatesPanel';
import { SEO } from '@/components/SEO';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const TABS = [
  { value: 'sessions', label: 'Sessions' },
  { value: 'recurring', label: 'Recurring' },
  { value: 'instructors', label: 'Instructors & staff' },
  { value: 'checkin', label: 'Check-in & public page' },
  { value: 'punchpass', label: 'PunchPass sync' },
];

export default function ScheduleManager() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(item => item.value === params.get('tab')) ? params.get('tab')! : 'sessions';
  return (
    <>
      <SEO title="Schedule Manager" description="Manage Drake Fitness classes, recurring schedule, instructors and check-in." />
      <AdminLayout>
        <div className="space-y-6">
          <div>
            <h1 className="font-hero text-3xl uppercase md:text-4xl">Schedule</h1>
            <p className="mt-1 text-muted-foreground">Classes, recurring schedule, coach assignments and check-in. All times are Eastern.</p>
          </div>
          <Tabs value={tab} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; })}>
            <TabsList className="h-auto flex-wrap justify-start">
              {TABS.map(item => <TabsTrigger key={item.value} value={item.value}>{item.label}</TabsTrigger>)}
            </TabsList>
            <TabsContent value="sessions" className="mt-6"><SessionsPanel /></TabsContent>
            <TabsContent value="recurring" className="mt-6"><TemplatesPanel /></TabsContent>
            <TabsContent value="instructors" className="mt-6"><InstructorsPanel /></TabsContent>
            <TabsContent value="checkin" className="mt-6"><CheckInPanel /></TabsContent>
            <TabsContent value="punchpass" className="mt-6"><ScheduleSyncHealth /></TabsContent>
          </Tabs>
        </div>
      </AdminLayout>
    </>
  );
}
