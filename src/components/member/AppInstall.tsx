import { Download, Share, PlusSquare, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerTrigger, DrawerClose } from '@/components/ui/drawer';
import { useAppInstall } from '@/hooks/useAppInstall';

export default function AppInstall() {
  const { installed, ios, canPrompt, install } = useAppInstall();
  if (installed) return null;
  return (
    <Drawer shouldScaleBackground={false}>
      <DrawerTrigger asChild>
        <Button variant="ghost" className="min-h-12 text-inherit normal-case tracking-normal"><Smartphone /> Add to home screen</Button>
      </DrawerTrigger>
      <DrawerContent className="max-h-[85dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-md p-4">
          <DrawerHeader className="px-0">
            <DrawerTitle className="font-hero text-2xl uppercase tracking-normal">Drake Fitness on your home screen</DrawerTitle>
            <DrawerDescription>Open your classes, membership and workouts directly from your phone.</DrawerDescription>
          </DrawerHeader>
          {canPrompt ? <Button onClick={() => void install()} className="my-4 min-h-12 w-full"><Download /> Install Drake Fitness</Button> : (
            <ol className="space-y-4 py-4 text-sm">
              <li className="flex items-center gap-3"><Share className="h-5 w-5 shrink-0 text-primary" /><span>{ios ? 'Open www.drake.fitness/member/dashboard in Safari, then tap Share.' : 'Open www.drake.fitness/member/dashboard in your phone’s browser, then open the browser menu.'}</span></li>
              <li className="flex items-center gap-3"><PlusSquare className="h-5 w-5 shrink-0 text-primary" /><span>Choose Add to Home Screen{ios ? ', then tap Add.' : ' or Install App, if available.'}</span></li>
            </ol>
          )}
          <p className="mb-4 text-xs text-muted-foreground">An internet connection is required for bookings and payments.</p>
          <DrawerClose asChild><Button variant="outline" className="min-h-12 w-full">Done</Button></DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}