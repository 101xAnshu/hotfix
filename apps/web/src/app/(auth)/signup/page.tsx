import type { Metadata } from "next";
import { SignupForm } from "@/modules/auth/components/auth-forms";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return <SignupForm />;
}
