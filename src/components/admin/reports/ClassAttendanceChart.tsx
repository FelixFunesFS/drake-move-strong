import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { attendanceChartRows } from '@/lib/attendanceChart';
import type { SnapshotSessionGroup } from '@/lib/pulseSnapshot';

export function ClassAttendanceChart({ rows }: { rows: SnapshotSessionGroup[] }) {
  const data = attendanceChartRows(rows);
  if (!data.length) return <p className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">No recorded classes in this period.</p>;
  return <>
    <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-primary" />In studio</span><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-muted-foreground" />Zoom</span><span>Average attendees / recorded class</span></div>
    <div className="min-w-0" style={{ height: Math.max(240, data.length * 68 + 40) }} aria-label="Average attendance by recorded class">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" accessibilityLayer margin={{ top: 4, right: 28, left: 0, bottom: 16 }}>
          <CartesianGrid stroke="hsl(var(--border))" horizontal={false} />
          <XAxis type="number" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
          <YAxis type="category" dataKey="label" width={114} interval={0} tick={({ x, y, payload }) => <foreignObject x={Number(x) - 110} y={Number(y) - 30} width={102} height={60}><div className="flex h-full items-center justify-end break-words text-right text-xs leading-tight text-foreground">{payload.value}</div></foreignObject>} />
          <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.5)' }} content={({ active, payload }) => {
            const row = payload?.[0]?.payload as ReturnType<typeof attendanceChartRows>[number] | undefined;
            return active && row ? <div className="max-w-64 space-y-1 rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-card"><p className="break-words font-medium">{row.label}</p><p>{row.average.toFixed(1)} average · {row.sessions} recorded classes</p><p>{row.studio} studio · {row.zoom} Zoom visits</p><p className="text-xs text-muted-foreground">{row.first_day} – {row.last_day}</p></div> : null;
          }} />
          <Bar dataKey="studioAverage" name="In studio" stackId="attendance" fill="hsl(var(--primary))" maxBarSize={26} isAnimationActive={false} />
          <Bar dataKey="zoomAverage" name="Zoom" stackId="attendance" fill="hsl(var(--muted-foreground))" maxBarSize={26} radius={[0, 4, 4, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  </>;
}