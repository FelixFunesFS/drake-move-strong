import { useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Loader2, MonitorPlay, NotebookPen } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SessionNoteForm } from '@/components/workouts/SessionNoteForm';
import { FEEL_LABELS, useSessionHistory, type SessionRecord } from '@/hooks/useWorkouts';
import { formatClassStart } from '@/lib/studioTime';

const minutesRun = (record: SessionRecord) =>
  record.startedAt && record.endedAt ? Math.max(1, Math.round((Date.parse(record.endedAt) - Date.parse(record.startedAt)) / 60_000)) : null;

/** Class log: what was put on the studio screen, how long it ran, and the coach's note for next time. */
export function SessionHistory() {
  const history = useSessionHistory();
  const [editing, setEditing] = useState<SessionRecord | null>(null);

  if (history.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading class log" /></div>;
  if (history.isError) return <p role="alert" className="text-destructive">The class log could not be loaded. Check your connection and reload the page.</p>;
  if (!history.data?.length) {
    return (
      <Card className="shadow-card">
        <CardContent className="py-12 text-center">
          <History className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden />
          <p className="font-medium">No workout has been presented yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Every workout you put on the studio screen is listed here, with room for a note on what to change next time.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {history.data.map(record => {
          const ended = record.status === 'ended';
          const minutes = minutesRun(record);
          return (
            <li key={record.id}>
              <Card className="shadow-card">
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">
                      {formatClassStart(record.classStart ?? record.createdAt)} ET · {record.className ?? 'Practice run'}
                    </p>
                    <h2 className="mt-0.5 font-semibold leading-snug">{record.title}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {ended
                        ? <Badge variant="outline">{minutes ? `Ran ${minutes} min` : 'Not started'}</Badge>
                        : <Badge variant="info">{record.status === 'ready' ? 'Loaded' : record.status === 'paused' ? 'Paused' : 'Running'}</Badge>}
                      {record.feel && <Badge variant={record.feel === 'right' ? 'success' : 'warning'}>{FEEL_LABELS[record.feel]}</Badge>}
                    </div>
                    {record.note && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{record.note}</p>}
                  </div>
                  {ended ? (
                    <Button variant="outline" className="h-11 shrink-0" onClick={() => setEditing(record)}>
                      <NotebookPen className="mr-2 h-4 w-4" aria-hidden />{record.feel || record.note ? 'Edit note' : 'Add note'}
                    </Button>
                  ) : (
                    <Button variant="outline" className="h-11 shrink-0" asChild>
                      <Link to={`/coach/remote/${record.id}`}><MonitorPlay className="mr-2 h-4 w-4" aria-hidden />Open remote</Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
      <Dialog open={Boolean(editing)} onOpenChange={open => { if (!open) setEditing(null); }}>
        <DialogContent className="max-h-[92dvh] max-w-md overflow-y-auto text-foreground">
          <DialogHeader>
            <DialogTitle>Class note</DialogTitle>
            <DialogDescription>{editing ? `${editing.title} · ${formatClassStart(editing.classStart ?? editing.createdAt)} ET` : ''}</DialogDescription>
          </DialogHeader>
          {editing && <SessionNoteForm sessionId={editing.id} onSaved={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
