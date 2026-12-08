import { Link } from 'react-router-dom';
import { Archive, ArchiveRestore, Clock, Copy, Dumbbell, Monitor, Pencil, Star, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { canEditTemplate, FOCUS_LABELS, LEVEL_LABELS, type WorkoutTemplate } from '@/hooks/useWorkouts';
import { formatClassDay } from '@/lib/studioTime';
import { cn } from '@/lib/utils';
import { countSteps, VISIBILITY_LABELS } from '@/lib/workoutProgram';

interface WorkoutCardProps {
  item: WorkoutTemplate;
  userId: string | undefined;
  isAdmin: boolean;
  usage?: { count: number; last: string };
  favorite: boolean;
  busy: boolean;
  pendingAction?: 'copy' | 'restore';
  onFavorite: (on: boolean) => void;
  onPresent: () => void;
  onCopy: () => void;
  onRestore: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

/** One workout in the coach library: what it is, how often it ran, and the actions this account may take. */
export function WorkoutCard({ item, userId, isAdmin, usage, favorite, busy, pendingAction, onFavorite, onPresent, onCopy, onRestore, onArchive, onDelete }: WorkoutCardProps) {
  const editable = canEditTemplate(item, userId, isAdmin);
  const steps = countSteps(item.content);
  const archived = item.status === 'archived';
  const builder = `/coach/templates/builder/${item.id}`;

  return (
    <Card className="flex h-full flex-col shadow-card transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none">
      <CardContent className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <Badge variant={item.visibility === 'official' ? 'default' : item.visibility === 'shared' ? 'info' : 'outline'}>{VISIBILITY_LABELS[item.visibility].label}</Badge>
              {item.status === 'draft' && <Badge variant="warning">Draft</Badge>}
              {item.status === 'published' && item.unpublishedChanges && editable && <Badge variant="warning">Unpublished changes</Badge>}
              {archived && <Badge variant="secondary">Archived</Badge>}
            </div>
            {!archived && (
              <button
                type="button" aria-pressed={favorite} onClick={() => onFavorite(!favorite)}
                aria-label={favorite ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`}
                className="-mr-2.5 -mt-2.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
              >
                <Star className={cn('h-5 w-5', favorite && 'fill-focal-strong text-focal-strong')} aria-hidden />
              </button>
            )}
          </div>
          <h2 className="mt-2 text-lg font-semibold leading-snug">
            <Link to={builder} className="rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{item.name}</Link>
          </h2>
          {item.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1"><Dumbbell className="h-4 w-4" aria-hidden />{steps} movement{steps === 1 ? '' : 's'}</span>
          {item.minutes ? <span className="flex items-center gap-1"><Clock className="h-4 w-4" aria-hidden />about {item.minutes} min</span> : null}
          {item.focus && <span>{FOCUS_LABELS[item.focus]}</span>}
          {item.level && item.level !== 'all_levels' && <span>{LEVEL_LABELS[item.level]}</span>}
        </div>
        <p className="text-xs text-muted-foreground">
          {[item.classType, item.ownerId !== userId && item.author ? `by ${item.author}` : null,
            usage ? `Presented ${usage.count}× · last ${formatClassDay(usage.last)}` : 'Not presented yet'].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-auto flex flex-wrap gap-2 border-t pt-4">
          {!archived && <Button size="sm" className="h-10" disabled={steps === 0} onClick={onPresent}><Monitor className="mr-1.5 h-4 w-4" />Present</Button>}
          <Button size="sm" variant="outline" className="h-10" asChild>
            <Link to={builder}>{editable && !archived ? <><Pencil className="mr-1.5 h-4 w-4" />Edit</> : 'View'}</Link>
          </Button>
          <Button size="sm" variant="ghost" className="h-10" disabled={busy} loading={pendingAction === 'copy'} loadingText="Copying…" onClick={onCopy}><Copy className="mr-1.5 h-4 w-4" />Copy</Button>
          {editable && (archived
            ? <Button size="sm" variant="ghost" className="h-10" disabled={busy} loading={pendingAction === 'restore'} loadingText="Restoring…" onClick={onRestore}><ArchiveRestore className="mr-1.5 h-4 w-4" />Restore</Button>
            : item.currentVersionId
              ? <Button size="sm" variant="ghost" className="h-10" onClick={onArchive}><Archive className="mr-1.5 h-4 w-4" />Archive</Button>
              : <Button size="sm" variant="ghost" className="h-10 text-destructive hover:text-destructive" onClick={onDelete}><Trash2 className="mr-1.5 h-4 w-4" />Delete</Button>)}
        </div>
      </CardContent>
    </Card>
  );
}
