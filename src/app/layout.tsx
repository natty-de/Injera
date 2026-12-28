import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { GlobalThemeToggle } from "@/components/ThemeToggle";
import { MarketplaceProvider } from "@/lib/store";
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
    "A simple, trusted marketplace connecting Ethiopians living abroad in the United Kingdom and South Korea.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("injera-theme");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <MarketplaceProvider>
          <GlobalThemeToggle />
          {children}
        </MarketplaceProvider>
      </body>
    </html>
  );
}
