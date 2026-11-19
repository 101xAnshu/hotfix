"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type LoginInput, loginSchema, type SignupInput, signupSchema } from "@hotfix/shared";
import { ArrowRightIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/api-client";
import { useAuthConfig, useLogin, useSignup } from "../hooks/use-auth";

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h1 className="text-[24px] leading-tight font-medium tracking-[-0.03em]">{title}</h1>
      <p className="mt-1.5 text-[14px] text-muted-foreground">{subtitle}</p>
    </div>
  );
}

function SwitchLink({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <p className="mt-6 text-center text-[13.5px] text-muted-foreground">
      {text}{" "}
      <Link href={href} className="font-medium text-foreground underline-offset-4 hover:underline">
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
      <Heading title="Sign in" subtitle="Welcome back to Hotfix." />
      <form onSubmit={form.handleSubmit((v) => login.mutate(v))} noValidate className="mt-7">
        <FieldGroup>
          {login.isError && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage(login.error)}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              className="h-11"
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
              className="h-11"
              id="password"
              type="password"
              autoComplete="current-password"
              {...form.register("password")}
              aria-invalid={!!errors.password}
            />
            <FieldError errors={[errors.password]} />
          </Field>
          <Button
            type="submit"
            size="lg"
            disabled={login.isPending}
            className="mt-1 h-11 w-full border-0 shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.16),3px_3px_0_0_#0c0c0e] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.16),1px_1px_0_0_#0c0c0e]"
          >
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
          title="Sign-ups are closed"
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
      <Heading
        title="Create your account"
        subtitle="The first account becomes the owner of this instance."
      />
      <form onSubmit={form.handleSubmit((v) => signup.mutate(v))} noValidate className="mt-7">
        <FieldGroup>
          {signup.isError && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage(signup.error)}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input
              className="h-11"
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
              className="h-11"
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
              className="h-11"
              id="password"
              type="password"
              autoComplete="new-password"
              {...form.register("password")}
              aria-invalid={!!errors.password}
            />
            <FieldError errors={[errors.password]} />
          </Field>
          <Button
            type="submit"
            size="lg"
            disabled={signup.isPending}
            className="mt-1 h-11 w-full border-0 shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.16),3px_3px_0_0_#0c0c0e] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.16),1px_1px_0_0_#0c0c0e]"
          >
            {signup.isPending ? <Spinner /> : null} Create account{" "}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </FieldGroup>
      </form>
      <SwitchLink text="Already have an account?" href="/login" label="Log in" />
    </>
  );
}
