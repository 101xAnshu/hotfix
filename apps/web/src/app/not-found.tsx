import Link from "next/link";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-dots px-4 text-center">
      <Logo />
      <div className="border border-border-strong bg-background px-10 py-10">
        <div className="font-mono text-xs text-destructive">⨯ Error 404: route not found</div>
        <h1 className="heading-display mt-4 text-[44px]">Nothing to fix here.</h1>
        <p className="mt-3 text-muted-foreground">
          This page doesn't exist — and no PR can change that.
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Back home</Link>
        </Button>
      </div>
    </div>
  );
}
