import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MobileBottomBar } from "@/components/MobileBottomBar";
import { SettingsMenu } from "@/components/SettingsMenu";
import { assetPath } from "@/lib/asset";
import { CartProvider } from "@/lib/cart";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Injera — Ethiopian Diaspora Marketplace",
  description:
    "A marketplace connecting Ethiopians living abroad, starting in the United Kingdom and South Korea.",
  manifest: assetPath("/manifest.webmanifest"),
};

const THEME_INIT_SCRIPT = `(function(){try{var r=document.documentElement;var t=localStorage.getItem("injera-theme");if(t==="light"||t==="dark"){r.dataset.theme=t;}var raw=localStorage.getItem("injera-palette");if(raw){var p=JSON.parse(raw);var ok=function(v){return typeof v==="string"&&/^#[0-9a-fA-F]{6}$/.test(v);};if(p&&p.light){if(ok(p.light.bg))r.style.setProperty("--light-bg",p.light.bg);if(ok(p.light.fg))r.style.setProperty("--light-fg",p.light.fg);if(ok(p.light.accent))r.style.setProperty("--light-accent",p.light.accent);}if(p&&p.dark){if(ok(p.dark.bg))r.style.setProperty("--dark-bg",p.dark.bg);if(ok(p.dark.fg))r.style.setProperty("--dark-fg",p.dark.fg);if(ok(p.dark.accent))r.style.setProperty("--dark-accent",p.dark.accent);}}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <I18nProvider>
          <CartProvider>
            <SettingsMenu />
            {children}
            <MobileBottomBar />
          </CartProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
