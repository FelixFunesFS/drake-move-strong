import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ExternalLink, AlertCircle } from "lucide-react";

interface ScheduleFallbackBannerProps {
  hoursStale?: number;
  isEmpty?: boolean;
}

export function ScheduleFallbackBanner({ hoursStale, isEmpty }: ScheduleFallbackBannerProps) {
  return (
    <Alert className="mb-6 border-warning/40 bg-warning/10">
      <AlertCircle className="h-5 w-5 text-warning" />
      <AlertTitle className="text-warning">
        {isEmpty ? 'Schedule Unavailable' : 'Schedule May Be Outdated'}
      </AlertTitle>
      <AlertDescription className="mt-2 text-foreground/85">
        <p className="mb-3">
          {isEmpty
            ? "We're having trouble loading the class schedule."
            : `The schedule was last updated ${hoursStale} hours ago and may not reflect current availability.`}
        </p>
        <Button asChild variant="outline" size="sm" className="border-warning/60 text-warning hover:bg-warning/15">
          <a
            href="https://drakefitness.punchpass.com/classes"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2"
          >
            View Live Schedule on PunchPass
            <ExternalLink className="h-4 w-4" />
          </a>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
