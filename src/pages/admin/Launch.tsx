import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { ChecklistPanel } from '@/components/admin/launch/ChecklistPanel';
import { ImportedMembersPanel } from '@/components/admin/launch/ImportedMembersPanel';
import { ImportPanel } from '@/components/admin/launch/ImportPanel';
import { PilotPanel } from '@/components/admin/launch/PilotPanel';
import { TestAccountsPanel } from '@/components/admin/launch/TestAccountsPanel';
import { SEO } from '@/components/SEO';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getStripeEnvironment } from '@/lib/stripe';

const TABS = [{ value: 'checklist', label: 'Checklist' }, { value: 'import', label: 'Import members' }, { value: 'members', label: 'Imported members' }, { value: 'pilot', label: 'Pilot & test accounts' }];
function defaultEnvironment(): 'sandbox' | 'live' {
  try { return getStripeEnvironment(); } catch { return 'live'; }
}

/** Everything for moving off PunchPass: readiness checklist, member import and invites, and the pilot group. */
export default function Launch() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(item => item.value === params.get('tab')) ? params.get('tab')! : 'checklist';
  const [environment, setEnvironment] = useState<'sandbox' | 'live'>(defaultEnvironment);
  const scoped = tab === 'import' || tab === 'members';
  return (
    <>
      <SEO title="Launch & Migration" description="Move Drake Fitness members from PunchPass: checklist, import, invites and pilot group." />
      <AdminLayout>
        <div className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-hero text-3xl uppercase md:text-4xl">Launch &amp; Migration</h1>
              <p className="mt-1 text-muted-foreground">Bring your PunchPass members over without anyone paying twice, try it with a pilot group, then switch.</p>
            </div>
            {scoped && (
              <div className="space-y-1.5 sm:w-56">
                <Label htmlFor="launch-environment">Payments</Label>
                <Select value={environment} onValueChange={value => setEnvironment(value as 'sandbox' | 'live')}>
                  <SelectTrigger id="launch-environment"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="live">Live (real members)</SelectItem><SelectItem value="sandbox">Test mode</SelectItem></SelectContent>
                </Select>
              </div>
            )}
          </div>
          <Tabs value={tab} onValueChange={value => setParams({ tab: value })}>
            <TabsList className="h-auto flex-wrap justify-start">{TABS.map(item => <TabsTrigger key={item.value} value={item.value}>{item.label}</TabsTrigger>)}</TabsList>
            <TabsContent value="checklist" className="mt-6"><ChecklistPanel /></TabsContent>
            <TabsContent value="import" className="mt-6"><ImportPanel environment={environment} /></TabsContent>
            <TabsContent value="members" className="mt-6"><ImportedMembersPanel environment={environment} /></TabsContent>
            <TabsContent value="pilot" className="mt-6 space-y-6"><PilotPanel /><TestAccountsPanel /></TabsContent>
          </Tabs>
        </div>
      </AdminLayout>
    </>
  );
}
