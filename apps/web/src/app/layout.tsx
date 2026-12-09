import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Geist_Pixel } from "next/font/google";
import { HOSTED } from "@/lib/hosted";
import { cn } from "@/lib/utils";
import { Providers } from "@/providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const geistPixel = Geist_Pixel({ variable: "--font-geist-pixel", subsets: ["latin"] });

export const metadata: Metadata = {
  // Makes the share image's URL absolute. A self-hosted build doesn't know its address, so Next
  // falls back to localhost and link previews of it show no image.
  metadataBase: HOSTED ? new URL("https://usehotfix.com") : undefined,
  title: {
    default: "Hotfix: self-healing production, open source",
    template: "%s · Hotfix",
  },
  description:
    "Hotfix watches your production errors, finds the root cause in your code, and opens a pull request with the fix. You tap merge from your phone. Open source, bring your own key.",
  openGraph: {
    title: "Hotfix: your prod breaks, a PR shows up",
    description:
      "Open-source AI on-call engineer. From logs and root cause to a fix PR and one-tap merge. BYOK.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#111111",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn(
        "dark h-full antialiased",
        geistSans.variable,
        geistMono.variable,
        geistPixel.variable,
      )}
      suppressHydrationWarning
    >
      <body className="min-h-full" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
