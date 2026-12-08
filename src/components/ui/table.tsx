import * as React from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

type TableElement = React.ReactElement<{ children?: React.ReactNode; colSpan?: number }>;
function elements(children: React.ReactNode): TableElement[] {
  return React.Children.toArray(children).flatMap(child => {
    if (!React.isValidElement<{ children?: React.ReactNode; colSpan?: number }>(child)) return [];
    return child.type === React.Fragment ? elements(child.props.children) : [child];
  });
}
function partName(element: TableElement): string {
  return typeof element.type === 'string' ? element.type : (element.type as { displayName?: string }).displayName || '';
}
function labelText(node: React.ReactNode): string {
  return React.Children.toArray(node).map(child => React.isValidElement<{ children?: React.ReactNode }>(child) ? labelText(child.props.children) : String(child)).join(' ').trim();
}

const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, children, ...props }, ref) => {
    const wrapper = React.useRef<HTMLDivElement>(null);
    const [compact, setCompact] = React.useState(false);
    const [visible, setVisible] = React.useState(12);
    React.useLayoutEffect(() => {
      const target = wrapper.current;
      if (!target) return;
      const observer = new ResizeObserver(entries => {
        const width = entries[0]?.contentRect.width ?? target.clientWidth;
        setCompact(width <= 800 && Boolean(target.closest('.app-shell')));
      });
      observer.observe(target);
      return () => observer.disconnect();
    }, []);
    const parts = elements(children);
    const header = parts.find(part => ['TableHeader', 'thead'].includes(partName(part)));
    const body = parts.find(part => ['TableBody', 'tbody'].includes(partName(part)));
    const headers = elements(elements(header?.props.children)[0]?.props.children).map(cell => labelText(cell.props.children));
    const rows = elements(body?.props.children);
    const useCompact = compact && headers.length > 0 && body;
    return (
      <div ref={wrapper} className="relative w-full min-w-0">
        {useCompact ? <div className="space-y-0 text-sm text-foreground">
          {rows.slice(0, visible).map((row, index) => {
            const cells = elements(row.props.children);
            if (cells.length === 1 && cells[0].props.colSpan) return <div key={row.key ?? index} className="p-4">{cells[0].props.children}</div>;
            const action = headers.findIndex(label => /^(actions?|controls?)$/i.test(label));
            const primary = headers.findIndex(label => Boolean(label) && !/^(actions?|controls?)$/i.test(label));
            const lead = primary < 0 ? 0 : primary;
            const secondary = cells.map((cell, cellIndex) => ({ cell, cellIndex })).filter(({ cellIndex }) => cellIndex !== lead && cellIndex !== action && headers[cellIndex]);
            return <div key={row.key ?? index} className="min-w-0 space-y-3 border-b p-4 last:border-b-0 [&_.truncate]:whitespace-normal [&_.truncate]:overflow-visible [&_.truncate]:text-clip [&_p]:break-words [&_a]:break-words [&_button]:max-w-full">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                {lead > 0 && !headers[0] && <div className="shrink-0">{cells[0]?.props.children}</div>}
                <div className="min-w-0 min-w-[8rem] flex-1">{!['name', 'title', 'movement', 'page', 'post', 'member'].includes(headers[lead]?.toLowerCase()) && <p className="mb-1 text-xs text-muted-foreground">{headers[lead]}</p>}<div className="font-medium">{cells[lead]?.props.children}</div></div>
                {action >= 0 && <div className="flex max-w-full flex-wrap items-center gap-2">{cells[action]?.props.children}</div>}
              </div>
              {secondary.length > 0 && <Accordion type="single" collapsible><AccordionItem value="details" className="border-0"><AccordionTrigger className="py-2 text-sm">Details</AccordionTrigger><AccordionContent className="pb-1"><dl className="space-y-3">{secondary.map(({ cell, cellIndex }) => <div key={cellIndex} className="grid min-w-0 grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-start gap-3"><dt className="text-muted-foreground">{headers[cellIndex]}</dt><dd className="min-w-0 break-words [&_img]:max-w-full">{cell.props.children}</dd></div>)}</dl></AccordionContent></AccordionItem></Accordion>}
            </div>;
          })}
          {visible < rows.length && <div className="p-4"><Button variant="outline" className="w-full" onClick={() => setVisible(count => count + 12)}>Show more · {rows.length - visible} remaining</Button></div>}
        </div> : <div className="w-full overflow-auto"><table ref={ref} className={cn("w-full caption-bottom text-sm", className)} {...props}>{children}</table></div>}
      </div>
    );
  },
);
Table.displayName = "Table";

const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <thead ref={ref} className={cn("[&_tr]:border-b", className)} {...props} />,
);
TableHeader.displayName = "TableHeader";

const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tbody ref={ref} className={cn("[&_tr:last-child]:border-0", className)} {...props} />
  ),
);
TableBody.displayName = "TableBody";

const TableFooter = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tfoot ref={ref} className={cn("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", className)} {...props} />
  ),
);
TableFooter.displayName = "TableFooter";

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn("border-b transition-colors data-[state=selected]:bg-muted hover:bg-muted/50", className)}
      {...props}
    />
  ),
);
TableRow.displayName = "TableRow";

const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <th
      ref={ref}
      className={cn(
        "h-12 px-4 text-left align-middle font-medium text-muted-foreground [&:has([role=checkbox])]:pr-0",
        className,
      )}
      {...props}
    />
  ),
);
TableHead.displayName = "TableHead";

const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <td ref={ref} className={cn("p-4 align-middle [&:has([role=checkbox])]:pr-0", className)} {...props} />
  ),
);
TableCell.displayName = "TableCell";

const TableCaption = React.forwardRef<HTMLTableCaptionElement, React.HTMLAttributes<HTMLTableCaptionElement>>(
  ({ className, ...props }, ref) => (
    <caption ref={ref} className={cn("mt-4 text-sm text-muted-foreground", className)} {...props} />
  ),
);
TableCaption.displayName = "TableCaption";

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption };
