import kamikaze from "@/assets/kamikaze.ttf";
import oswald600 from "@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import oswald700 from "@fontsource/oswald/files/oswald-latin-700-normal.woff2";
import inter400 from "@fontsource/inter/files/inter-latin-400-normal.woff2";
import inter600 from "@fontsource/inter/files/inter-latin-600-normal.woff2";

/**
 * Generated graphics use their own copies of the brand fonts under their own names. The preview and the exported
 * file then read the very same font files, so a line that fits on screen fits in the download.
 */
export const GRAPHIC_FONTS = {
  wordmark: "'Drake Kamikaze', sans-serif",
  display: "'Drake Display', Oswald, 'Arial Narrow', sans-serif",
  text: "'Drake Text', Inter, system-ui, sans-serif",
} as const;

const FACES = [
  { family: "Drake Kamikaze", weight: 400, url: kamikaze, format: "truetype" },
  { family: "Drake Display", weight: 600, url: oswald600, format: "woff2" },
  { family: "Drake Display", weight: 700, url: oswald700, format: "woff2" },
  { family: "Drake Text", weight: 400, url: inter400, format: "woff2" },
  { family: "Drake Text", weight: 600, url: inter600, format: "woff2" },
];

let installed: Promise<void> | null = null;

/** Registers the fonts with the page once. Safe to call on every render. */
export function installGraphicFonts(): Promise<void> {
  if (!installed) {
    installed = Promise.all(
      FACES.map(async ({ family, weight, url, format }) => {
        const face = new FontFace(family, `url(${url}) format("${format}")`, { weight: String(weight), style: "normal", display: "block" });
        document.fonts.add(await face.load());
      }),
    ).then(() => undefined, (error) => { installed = null; throw error; });
  }
  return installed;
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

let embedded: Promise<string> | null = null;

/** The same fonts as inline CSS, for the exporter: an exported image cannot reach font files on the network. */
export function embeddedFontCss(): Promise<string> {
  if (!embedded) {
    embedded = Promise.all(
      FACES.map(async ({ family, weight, url, format }) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error("The brand fonts could not be loaded. Check your connection and try again.");
        const data = await toDataUrl(await response.blob());
        return `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};src:url(${data}) format('${format}');}`;
      }),
    ).then((rules) => rules.join("\n"), (error) => { embedded = null; throw error; });
  }
  return embedded;
}
