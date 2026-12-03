import { useEffect, useRef } from 'react';

/** Shows a rendered email exactly as it will arrive, isolated from the admin page's styles. */
export default function EmailPreview({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.open(); doc.write(html); doc.close();
  }, [html]);
  return <iframe ref={frame} title="Email preview" sandbox="allow-same-origin" className="h-[520px] w-full rounded-lg border bg-white" />;
}
