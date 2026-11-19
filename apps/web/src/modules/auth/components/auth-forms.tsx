"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type LoginInput, loginSchema, type SignupInput, signupSchema } from "@hotfix/shared";
import { ArrowRightIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { LogoMark } from "@/components/common/logo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/api-client";
import { useAuthConfig, useLogin, useSignup } from "../hooks/use-auth";

function Heading({ lead, subtitle }: { lead: string; subtitle?: React.ReactNode }) {
  return (
    <div className="mb-9 flex flex-col items-center text-center">
      <Link
        href="/"
        aria-label="Hotfix home"
        className="flex size-16 items-center justify-center rounded-2xl bg-[#3eeba3] shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.15),0_0_48px_rgb(62_235_163/0.35)]"
      >
        <LogoMark className="size-8 text-[#03140c]" />
      </Link>
      <h1 className="mt-8 text-[32px] leading-tight font-medium tracking-[-0.035em] sm:text-[36px]">
        {lead}
        <span className="mt-1.5 block">
          <span className="inline-block border-l-[3px] border-[#3eeba3] bg-[linear-gradient(90deg,rgb(62_235_163/0.18),rgb(62_235_163/0.04))] px-3 font-pixel text-[38px] font-normal tracking-[-0.02em] text-[#3eeba3] sm:text-[44px]">
            Hotfix
          </span>
        </span>
      </h1>
      {subtitle && <p className="mt-5 text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  );
}

function SwitchLink({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <p className="mt-6 text-center text-sm text-muted-foreground">
      {text}{" "}
      <Link href={href} className="font-medium text-foreground hover:text-mint">
        {label}
      </Link>
    </p>
  );
}

export function LoginForm() {
  const next = useSearchParams().get("next");
  const login = useLogin(next);
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors } = form.formState;

  return (
    <>
      <Heading lead="Welcome back to" />
      <form onSubmit={form.handleSubmit((v) => login.mutate(v))} noValidate>
        <FieldGroup>
          {login.isError && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage(login.error)}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              className="h-11 bg-[#0d1018]"
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              {...form.register("email")}
              aria-invalid={!!errors.email}
            />
            <FieldError errors={[errors.email]} />
          </Field>
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              className="h-11 bg-[#0d1018]"
              id="password"
              type="password"
              autoComplete="current-password"
              {...form.register("password")}
              aria-invalid={!!errors.password}
            />
            <FieldError errors={[errors.password]} />
          </Field>
          <Button type="submit" size="lg" disabled={login.isPending} className="mt-1 h-11 w-full">
            {login.isPending ? <Spinner /> : null} Sign in <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </FieldGroup>
      </form>
      <SwitchLink text="New here?" href="/signup" label="Create an account" />
    </>
  );
}

export function SignupForm() {
  const signup = useSignup();
  const config = useAuthConfig();
  const form = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const { errors } = form.formState;

  if (config.data && !config.data.signupAllowed) {
    return (
      <>
        <Heading
          lead="Sign-ups are closed on"
          subtitle="This instance is private. Ask the owner for access."
        />
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <Heading lead="Welcome to" subtitle="Create the first account to own this instance." />
      <form onSubmit={form.handleSubmit((v) => signup.mutate(v))} noValidate>
        <FieldGroup>
          {signup.isError && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage(signup.error)}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input
              className="h-11 bg-[#0d1018]"
              id="name"
              autoComplete="name"
              autoFocus
              {...form.register("name")}
              aria-invalid={!!errors.name}
            />
            <FieldError errors={[errors.name]} />
          </Field>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              className="h-11 bg-[#0d1018]"
              id="email"
              type="email"
              autoComplete="email"
              {...form.register("email")}
              aria-invalid={!!errors.email}
            />
            <FieldError errors={[errors.email]} />
          </Field>
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              className="h-11 bg-[#0d1018]"
              id="password"
              type="password"
              autoComplete="new-password"
              {...form.register("password")}
              aria-invalid={!!errors.password}
            />
            <FieldError errors={[errors.password]} />
          </Field>
          <Button type="submit" size="lg" disabled={signup.isPending} className="mt-1 h-11 w-full">
            {signup.isPending ? <Spinner /> : null} Create account{" "}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </FieldGroup>
      </form>
      <SwitchLink text="Already have an account?" href="/login" label="Log in" />
    </>
  );
}
