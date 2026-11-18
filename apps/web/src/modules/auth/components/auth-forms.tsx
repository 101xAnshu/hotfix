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

function Heading({ title, subtitle }: { title: string; subtitle: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="heading-section text-[32px]">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
    </div>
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
      <Heading
        title="Welcome back"
        subtitle={
          <>
            New here?{" "}
            <Link href="/signup" className="text-mint hover:underline">
              Create an account
            </Link>
          </>
        }
      />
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
              id="password"
              type="password"
              autoComplete="current-password"
              {...form.register("password")}
              aria-invalid={!!errors.password}
            />
            <FieldError errors={[errors.password]} />
          </Field>
          <Button type="submit" size="lg" disabled={login.isPending} className="w-full">
            {login.isPending ? <Spinner /> : null} Sign in <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </FieldGroup>
      </form>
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
          subtitle="This Hotfix instance is private. Ask the owner for access."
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
        title="Create your instance"
        subtitle={
          <>
            Already have an account?{" "}
            <Link href="/login" className="text-mint hover:underline">
              Sign in
            </Link>
          </>
        }
      />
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
              id="password"
              type="password"
              autoComplete="new-password"
              {...form.register("password")}
              aria-invalid={!!errors.password}
            />
            <FieldError errors={[errors.password]} />
          </Field>
          <Button type="submit" size="lg" disabled={signup.isPending} className="w-full">
            {signup.isPending ? <Spinner /> : null} Create account{" "}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
          <p className="text-center text-xs text-faint">
            The first account on an instance becomes its owner.
          </p>
        </FieldGroup>
      </form>
    </>
  );
}
