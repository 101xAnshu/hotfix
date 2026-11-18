import type { Metadata, Viewport } from "next";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import { cn } from "@/lib/utils";
import { Providers } from "@/providers";
import "./globals.css";

const generalSans = localFont({
  variable: "--font-general",
  display: "swap",
  src: [
    { path: "../fonts/GeneralSans-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/GeneralSans-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/GeneralSans-600.woff2", weight: "600", style: "normal" },
  ],
});

const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Hotfix — self-healing production, open source",
    template: "%s · Hotfix",
  },
  description:
    "Hotfix watches your production errors, finds the root cause in your code, and opens a pull request with the fix. You tap merge from your phone. Open source, bring your own key.",
  openGraph: {
    title: "Hotfix — your prod breaks, a PR shows up",
    description:
      "Open-source AI on-call engineer. Logs → root cause → fix PR → one-tap merge. BYOK.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#111111",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn("dark h-full antialiased", generalSans.variable, geistMono.variable)}
      suppressHydrationWarning
    >
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
