import type { Metadata, Viewport } from "next";
import {
  Anek_Bangla, Anek_Devanagari, Anek_Gujarati, Anek_Gurmukhi, Anek_Kannada, Anek_Malayalam, Anek_Odia, Anek_Tamil,
  Anek_Telugu, Instrument_Sans, Martel, Newsreader,
} from "next/font/google";
import { Around } from "@/components/tour/Around";
import { BRAND } from "@/lib/brand";
import "./globals.css";

// Newsreader and Instrument Sans set the Latin, so only they are fetched ahead of the page.
// Martel and Anek carry the Indian scripts, and arrive on the pages that print them.
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"] });
const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });
const anek = Anek_Devanagari({ variable: "--font-anek", subsets: ["devanagari"], preload: false });
const martel = Martel({ variable: "--font-martel", subsets: ["devanagari"], weight: ["200", "300", "600"], preload: false });
const bangla = Anek_Bangla({ variable: "--font-bangla", subsets: ["bengali"], preload: false });
const gujarati = Anek_Gujarati({ variable: "--font-gujarati", subsets: ["gujarati"], preload: false });
const gurmukhi = Anek_Gurmukhi({ variable: "--font-gurmukhi", subsets: ["gurmukhi"], preload: false });
const kannada = Anek_Kannada({ variable: "--font-kannada", subsets: ["kannada"], preload: false });
const malayalam = Anek_Malayalam({ variable: "--font-malayalam", subsets: ["malayalam"], preload: false });
const odia = Anek_Odia({ variable: "--font-odia", subsets: ["oriya"], preload: false });
const tamil = Anek_Tamil({ variable: "--font-tamil", subsets: ["tamil"], preload: false });
const telugu = Anek_Telugu({ variable: "--font-telugu", subsets: ["telugu"], preload: false });
const fonts = [newsreader, instrument, anek, martel, bangla, gujarati, gurmukhi, kannada, malayalam, odia, tamil, telugu];

function resolveMetadataBase(): URL | undefined {
  const raw = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (!raw) return undefined;
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return undefined;
  }
}

const about = "Say something you believe, and a real line from a book answers you. Step into a story, or let a chapter mark itself for what you already know.";
const metadataBase = resolveMetadataBase();
export const metadata: Metadata = {
  ...(metadataBase ? { metadataBase } : {}),
  title: { default: `${BRAND.name}: the first book that reads you`, template: `%s | ${BRAND.name}` },
  description: about,
  openGraph: { siteName: BRAND.name, type: "website", description: about },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#fdfcfa" };

// Runs before the first paint, so a palette chosen by address never flashes the default one.
const PALETTE = `try{var p=new URLSearchParams(location.search).get("palette")||sessionStorage.getItem("palette");if(p==="b"||p==="c"||p==="a"){document.documentElement.dataset.palette=p;sessionStorage.setItem("palette",p)}if(localStorage.getItem("limn:lamp")==="on"||/^\\/palace(\\/|$)/.test(location.pathname))document.documentElement.dataset.lamp="on"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fonts.map((f) => f.variable).join(" ")} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: PALETTE }} />
        {children}
        <Around />
      </body>
    </html>
  );
}
