import { useSearchParams } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import PoliciesPanel from '@/components/admin/billing/PoliciesPanel';
import RequestsPanel from '@/components/admin/billing/RequestsPanel';
import RulesPanel from '@/components/admin/billing/RulesPanel';
import { SEO } from '@/components/SEO';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const TABS = [
  { value: 'requests', label: 'Requests' },
  { value: 'rules', label: 'Credits & booking rules' },
  { value: 'policies', label: 'Studio policies' },
];

export default function BillingSettings() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(item => item.value === params.get('tab')) ? params.get('tab')! : 'requests';
  return (
    <>
      <SEO title="Membership Settings | Drake Fitness" description="Member requests, credit and booking rules, and studio policies." />
      <AdminLayout>
        <div className="space-y-6">
          <div>
            <h1 className="font-hero text-3xl uppercase md:text-4xl">Membership Settings</h1>
            <p className="mt-1 text-muted-foreground">Hold and consultation requests, credit and booking rules, and the policies members accept.</p>
          </div>
          <Tabs value={tab} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; })}>
            <TabsList className="h-auto flex-wrap justify-start">{TABS.map(item => <TabsTrigger key={item.value} value={item.value}>{item.label}</TabsTrigger>)}</TabsList>
            <TabsContent value="requests" className="mt-6"><RequestsPanel /></TabsContent>
            <TabsContent value="rules" className="mt-6"><RulesPanel /></TabsContent>
            <TabsContent value="policies" className="mt-6"><PoliciesPanel /></TabsContent>
          </Tabs>
        </div>
      </AdminLayout>
    </>
  );
}
