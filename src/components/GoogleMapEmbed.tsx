import { STUDIO_ADDRESS, STUDIO_MAP_EMBED_URL } from '@/data/studioLocation';
import { useRef } from "react";
import { trackMetaEvent } from "@/hooks/useMetaPixel";

interface GoogleMapEmbedProps {
  height?: string;
  className?: string;
}

export function GoogleMapEmbed({ height = "400px", className = "" }: GoogleMapEmbedProps) {
  const hasFired = useRef(false);

  const handleMapInteraction = () => {
    if (!hasFired.current) {
      hasFired.current = true;
      trackMetaEvent('FindLocation', { content_name: 'Google Map' });
    }
  };

  return (
    <div className={`rounded-2xl overflow-hidden shadow-lg ${className}`} style={{ minHeight: height }} onClick={handleMapInteraction}>
      <iframe
        src={STUDIO_MAP_EMBED_URL}
        width="100%"
        height="100%"
        style={{ border: 0, minHeight: height }}
        allowFullScreen
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        title={`Drake Fitness Location - ${STUDIO_ADDRESS}`}
      />
    </div>
  );
}

export default GoogleMapEmbed;
