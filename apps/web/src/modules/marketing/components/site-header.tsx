import { GithubLogoIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { LogoMark } from "@/components/common/logo";
import { GITHUB_URL } from "../constants";
import { Container, Cta } from "./ui";

const LINKS = [
  { href: "#night-shift", label: "Night shift" },
  { href: "#how", label: "How it works" },
  { href: "#integrations", label: "Integrations" },
  { href: "#features", label: "Features" },
  { href: "#faq", label: "FAQ" },
];

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={className} aria-label="Hotfix home">
      <span className="flex items-center gap-2">
        <LogoMark className="size-[22px] text-[#3eeba3]" />
        <span className="font-pixel text-[19px] leading-none tracking-tight">Hotfix</span>
      </span>
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header
      className="night sticky top-0 z-40 border-b border-white/[0.06]"
      style={{ background: "#04070f" }}
    >
      <Container className="flex h-[60px] items-center gap-8">
        <Wordmark />
        <nav className="hidden items-center gap-6 md:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-[13.5px] text-muted-foreground transition-colors hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 text-[13.5px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <GithubLogoIcon className="size-4" /> GitHub
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/login"
            className="px-2 text-[13.5px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Sign in
          </Link>
          <Cta href="/signup" className="h-8 px-3 text-[13px]">
            Start free
          </Cta>
        </div>
      </Container>
    </header>
  );
}
