import { Link, useLocation } from 'react-router-dom';
import { motion, MotionConfig } from 'framer-motion';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { warmOnIntent } from '@/lib/portalScreens';

export interface PortalDockItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

interface PortalDockProps {
  /** Accessible name of the navigation; also keeps each portal's sliding highlight separate. */
  label: string;
  items: PortalDockItem[];
  onOpenMore?: () => void;
}

const slot = 'relative flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium transition-colors';
const idle = 'text-muted-foreground hover:bg-muted hover:text-foreground';

/** Fixed phone navigation shared by the Member, Coach and Owner portals. */
export function PortalDock({ label, items, onOpenMore }: PortalDockProps) {
  const { pathname } = useLocation();

  return (
    <MotionConfig reducedMotion="user">
      <nav
        aria-label={label}
        className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t bg-surface-1/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-dock backdrop-blur-xl md:hidden"
      >
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              to={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(slot, active ? 'font-semibold text-highlight-foreground' : idle)}
              {...warmOnIntent(item.href)}
            >
              {active && (
                <motion.span
                  layoutId={`${label}-active`}
                  className="absolute inset-x-1.5 inset-y-0 rounded-lg bg-highlight"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <item.icon className="relative h-5 w-5" aria-hidden />
              <span className="relative max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
        {onOpenMore && (
          <button type="button" onClick={onOpenMore} className={cn(slot, idle)}>
            <MoreHorizontal className="h-5 w-5" aria-hidden />
            <span>More</span>
          </button>
        )}
      </nav>
    </MotionConfig>
  );
}
