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
    default: "Hotfix: production errors, fixed with proof",
    template: "%s · Hotfix",
  },
  description:
    "Hotfix reproduces your production errors, finds the root cause in your code, proves the fix with a regression test and opens a pull request for you to review and merge. Open source, bring your own key.",
  openGraph: {
    title: "Hotfix: production errors, fixed with proof",
    description:
      "An open-source AI on-call engineer. It finds the root cause, proves the fix with a regression test and opens a PR for you to merge. BYOK.",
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
