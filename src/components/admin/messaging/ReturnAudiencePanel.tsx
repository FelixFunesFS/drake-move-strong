import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { NURTURE_EMAILS, renderNurtureEmail } from '../../../../supabase/functions/_shared/nurtureEmails';
import type { Tables } from '@/integrations/supabase/types';

const LABELS: Record<string,string> = {all:'Everyone',warm:'This year',recent:'Last year',archive:'Earlier years',legacy:'Legacy contacts',active:'Current clients'};
const PAGE_SIZE = 25;
export default function ReturnAudiencePanel() {
  const client = useQueryClient();
  const [segment,setSegment] = useState('all');
  const [search,setSearch] = useState('');
  const [page,setPage] = useState(0);
  const [preview,setPreview] = useState<number | null>(null);
  const emails = NURTURE_EMAILS.filter(item=>item.sequence==='win-back');
  const audience = useQuery({queryKey:['return-audience'],queryFn:async()=>{
    const {data,error}=await supabase.from('winback_contacts').select('*').order('full_name').limit(2000);
    if(error) throw error;
    return data ?? [];
  }});
  const saved = useQuery({queryKey:['return-drafts'],queryFn:async()=>{
    const {data,error}=await supabase.from('message_sequences').select('id,name,is_active').in('name',['Return — Recent members','Return — Rediscover Drake']);
    if(error) throw error; return data ?? [];
  }});
  const save = useMutation({mutationFn:async()=>{
    for(const name of ['Return — Recent members','Return — Rediscover Drake']) {
      if(saved.data?.some(item=>item.name===name)) continue;
      const steps=emails.map((email,index)=>({subject:email.subject,heading:email.heading,body:email.paragraphs.join('\n\n'),cta_label:email.cta?.label,cta_path:'/schedule',delay_hours:[0,96,192,336][index]}));
      if(name==='Return — Recent members') steps[0]={...steps[0],subject:'A fresh reason to come back to Drake Fitness',body:"Hi {{first_name}} — it’s David. If training has slipped out of your routine, you don’t need to return at your old pace.\n\nOur studio space has tripled in size, while classes are still kept small at 8–12 people. We’ve also been building new ways to book, follow your progress and connect with the studio.\n\nReply and we’ll help you choose a class that fits your life now."};
      const {data,error}=await supabase.rpc('admin_create_sequence',{_name:name,_description:'Launch-only return invitation. Contacts remain in audience review until marketing permission and launch readiness are confirmed.',_stop_condition:'has_booking',_steps:steps});
      if(error) throw error;
      const paused=await supabase.from('message_sequences').update({is_active:false}).eq('id',String(data));
      if(paused.error) throw paused.error;
    }
  },onSuccess:()=>{toast.success('Both return sequences saved and paused'); void client.invalidateQueries({queryKey:['return-drafts']});void client.invalidateQueries({queryKey:['message-sequences']});},onError:(error:Error)=>toast.error(error.message)});
  const rows=(audience.data??[]).filter(row=>(segment==='all'||row.segment===segment)&&`${row.full_name} ${row.email??''}`.toLowerCase().includes(search.toLowerCase()));
  const exportRows=()=>{
    const fields: (keyof Tables<'winback_contacts'>)[]=['full_name','email','phone','segment','review_status','classes','last_attended','source'];
    const quote=(value:unknown)=>{const text=String(value??'');return '"'+(/^[=+@-]/.test(text)?"'"+text:text).replace(/"/g,'""')+'"';};
    const csv=[fields.join(','),...rows.map(row=>fields.map(field=>quote(row[field])).join(','))].join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const a=document.createElement('a');a.href=url;a.download=`drake-return-review-${segment}.csv`;a.click();URL.revokeObjectURL(url);
  };
  if(audience.isLoading) return <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading audience"/>;
  if(audience.isError) return <div role="alert"><p>Could not load the audience.</p><Button variant="outline" onClick={()=>void audience.refetch()}>Retry</Button></div>;
  return <div className="space-y-6">
    <div className="border-l-2 border-accent pl-4"><h2 className="font-heading text-xl">Return to Drake</h2><p className="mt-1 text-sm text-muted-foreground">Planning only. No contacts enrolled or messages scheduled. Attendance does not establish marketing consent. Current pass holders stay excluded.</p></div>
    <div className="flex flex-wrap gap-2">{Object.entries(LABELS).filter(([key])=>key!=='all').map(([key,label])=><span key={key} className="text-sm text-muted-foreground">{label}: <strong className="text-foreground">{audience.data?.filter(row=>row.segment===key).length??0}</strong></span>)}</div>
    <div className="flex flex-col gap-3 sm:flex-row"><Input aria-label="Search return contacts" placeholder="Search contacts" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} className="sm:max-w-sm"/><Select value={segment} onValueChange={value=>{setSegment(value);setPage(0);}}><SelectTrigger className="sm:w-48" aria-label="Audience segment"><SelectValue/></SelectTrigger><SelectContent>{Object.entries(LABELS).map(([key,label])=><SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select><Button variant="outline" onClick={exportRows} disabled={!rows.length}><Download className="h-4 w-4"/>Export review list</Button></div>
    <ul className="divide-y border-y">{rows.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(row=><li key={row.contact_key} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"><div className="min-w-0"><p className="font-medium break-words">{row.full_name||'Name not supplied'}</p><p className="text-sm text-muted-foreground break-all">{row.email||row.phone||'No email supplied'}</p></div><div className="text-sm sm:text-right"><p>{LABELS[row.segment]} · {row.classes} classes</p><p className="text-muted-foreground">{row.review_status==='excluded_active'?'Excluded: current client':row.review_status==='no_email'?'No valid email: held back':'Marketing permission: needs review'}{row.last_attended?` · Last class ${row.last_attended}`:''}</p></div></li>)}</ul>
    {!rows.length&&<p className="text-muted-foreground">No contacts match.</p>}
    <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{rows.length} contacts · Page {page+1} of {Math.max(1,Math.ceil(rows.length/PAGE_SIZE))}</p><div className="flex gap-2"><Button variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button variant="outline" disabled={(page+1)*PAGE_SIZE>=rows.length} onClick={()=>setPage(p=>p+1)}>Next</Button></div></div>
    <section className="space-y-3 border-t pt-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><h3 className="font-heading text-lg">What’s new: four personal invitations</h3><Button loading={save.isPending} loadingText="Saving drafts…" disabled={save.isPending||saved.isLoading||saved.isError||saved.data?.length===2} onClick={()=>save.mutate()}><Save className="h-4 w-4"/>{saved.data?.length===2?'Drafts saved':'Save paused sequences'}</Button></div><p className="text-sm text-muted-foreground">Day 0, 4, 8 and 14. Launch-only app and challenge messages; confirm availability before release. No assumed free-class eligibility.</p>{saved.isError&&<Button variant="outline" onClick={()=>void saved.refetch()}>Retry draft status</Button>}{emails.map((email,index)=><div key={email.dayLabel} className="flex items-center justify-between gap-3 border-b py-3"><div className="min-w-0"><p className="text-xs text-muted-foreground">{email.dayLabel}</p><p className="font-medium">{email.subject}</p></div><Button size="icon" variant="ghost" aria-label={`Preview ${email.dayLabel}`} onClick={()=>setPreview(index)}><Eye className="h-4 w-4"/></Button></div>)}</section>
    <Dialog open={preview!==null} onOpenChange={open=>{if(!open)setPreview(null);}}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle>{preview!==null?emails[preview]?.subject:'Email preview'}</DialogTitle></DialogHeader>{preview!==null&&emails[preview]&&<iframe title="Return email preview" srcDoc={renderNurtureEmail(emails[preview])} sandbox="" className="h-[65vh] w-full border-0"/>}</DialogContent></Dialog>
  </div>;
}
