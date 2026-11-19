import Link from "next/link";
import { PixelField } from "@/modules/marketing/components/iso/pixels";
import { Ground } from "@/modules/marketing/components/site-footer";
import { Wordmark } from "@/modules/marketing/components/site-header";

/**
 * Auth uses the landing page's world: night sky, the form in a white pixel
 * card, and the ground strip at the bottom.
 */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div
      className="marketing relative flex min-h-screen flex-col overflow-hidden"
      style={{
        background:
          "linear-gradient(#04070f 0 22%, #060a14 22% 44%, #080d1a 44% 66%, #0a1121 66% 100%)",
      }}
    >
      <PixelField seed={9} count={36} tones={["#f3ecd2", "#ffffff", "#8fd0ff"]} sizes={[4, 6]} />
      <header className="night relative flex h-16 items-center justify-between bg-transparent! px-6 sm:px-10">
        <Wordmark />
        <Link
          href="/"
          className="text-[13px] text-muted-foreground transition-colors hover:text-foreground"
        >
          Back to home
        </Link>
      </header>
      <main className="relative flex flex-1 items-center justify-center px-5 py-12">
        <div className="w-full max-w-[400px] bg-white p-7 shadow-[inset_0_0_0_1px_#0c0c0e,6px_6px_0_0_#3eeba3] sm:p-8">
          {children}
        </div>
      </main>
      <Ground />
      <div className="night bg-[#101b25]! pb-6 text-center text-[12px] text-muted-foreground">
        Open source · MIT · Your keys stay encrypted on your server
      </div>
    </div>
  );
}
