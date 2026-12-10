/** Public location facts. Omit coordinates until the new entrance pin is verified. */
export const STUDIO_LOCATION = {
  streetAddress: '95 Tall Oak Ave, Suite 102',
  addressLocality: 'Charleston',
  addressRegion: 'SC',
  postalCode: '29407',
  addressCountry: 'US',
} as const;
export const STUDIO_ADDRESS = `${STUDIO_LOCATION.streetAddress}, ${STUDIO_LOCATION.addressLocality}, ${STUDIO_LOCATION.addressRegion} ${STUDIO_LOCATION.postalCode}`;
const mapQuery = encodeURIComponent(`Drake Fitness, ${STUDIO_ADDRESS}`);
export const STUDIO_MAP_URL = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;
export const STUDIO_MAP_EMBED_URL = `https://www.google.com/maps?q=${mapQuery}&output=embed`;
export const RELOCATION_FAQ = {
  q: 'Where is Drake Fitness located after the move?',
  a: `Drake Fitness has moved to ${STUDIO_ADDRESS} in West Ashley. Our studio space has tripled in size, while classes remain small at 8–12 people. We welcome members from West Ashley, Avondale and the wider Charleston area.`,
};
