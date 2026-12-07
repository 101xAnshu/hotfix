import { HOSTED_PRICES } from "@hotfix/shared";

/**
 * The hosted instance's terms, privacy policy and refund policy. Plain language, written for
 * this service. Review them (and the operator details below) before going live.
 */
const OPERATOR = "Anshu (github.com/101xAnshu)";
// Required for hosted builds (next.config.ts checks), where these pages exist.
const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";
const UPDATED = "December 2026";
const SERVICE = "Hotfix at hotfix.101xanshu.com";

export interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; body: string[] }[];
}

export const TERMS: LegalDoc = {
  title: "Terms of service",
  updated: UPDATED,
  intro: `These terms cover your use of ${SERVICE}, run by ${OPERATOR} ("we"). By signing in you agree to them. If you run Hotfix on your own server, these terms don't apply: the Apache 2.0 license does.`,
  sections: [
    {
      heading: "The service",
      body: [
        "Hotfix watches the errors your apps send it, asks the AI model you choose to diagnose them, tests proposed fixes in a sandbox you provide, and opens pull requests on GitHub repositories you connect. You decide what gets merged.",
        "Diagnoses and patches are written by an AI model and can be wrong. Review every pull request before you merge it. You are responsible for the code you merge and run.",
      ],
    },
    {
      heading: "Your account",
      body: [
        "You sign in with GitHub. Keep your GitHub account secure: anyone who can sign in as you can act in your workspace.",
        "You may only connect repositories you are allowed to change, and you must have the right to send their code and errors to the providers you configure.",
      ],
    },
    {
      heading: "Your keys and other providers",
      body: [
        "Hotfix uses the model provider, E2B sandbox, and chat or paging tools you set up, with your own keys. Those providers bill you directly and their terms apply to that use. We aren't responsible for their charges, outages or how they handle data.",
      ],
    },
    {
      heading: "Subscriptions and payment",
      body: [
        `A workspace needs a subscription: $${HOSTED_PRICES.monthly} a month or $${HOSTED_PRICES.yearly} a year, plus any taxes shown at checkout. Payments are handled by Dodo Payments, the merchant of record, whose terms apply to the purchase.`,
        "Subscriptions renew automatically until you cancel. You can cancel any time under Billing, and keep access until the end of the period you paid for. Refunds follow the refund policy.",
        "We may change prices with at least 30 days' notice by email. The new price applies from your next renewal after that notice.",
      ],
    },
    {
      heading: "Fair use",
      body: [
        "The hosted service has limits so it stays fast for everyone: 10 projects and 10 channels per workspace, and a daily number of new incidents and releases. Adding a project or channel past the limit shows an error. Past the daily limits, new kinds of errors and new releases are skipped until the next day (UTC), while errors you already have keep counting.",
        "Don't use Hotfix to break the law, to attack or probe systems you don't own, to send spam, or to get around these limits or anyone's access controls. We may suspend workspaces that do.",
      ],
    },
    {
      heading: "When a subscription ends",
      body: [
        "If a subscription ends and isn't renewed, the workspace stops working. Its projects, incidents, channels and saved keys are deleted 30 days later unless you subscribe again. You can delete your account and its data at any time in Settings.",
      ],
    },
    {
      heading: "No warranty",
      body: [
        'Hotfix is provided "as is". We work to keep it running and correct, but we don\'t promise it will be uninterrupted, error free, or that every diagnosis or fix will be right.',
      ],
    },
    {
      heading: "Liability",
      body: [
        "To the extent the law allows, we aren't liable for indirect or consequential losses, such as lost profits or data, or for losses caused by code you merged. Our total liability for any claim is limited to what you paid us in the 12 months before it.",
      ],
    },
    {
      heading: "Changes and contact",
      body: [
        "We may update these terms. If a change matters, we'll tell you by email or in the app before it takes effect. Using Hotfix after that means you accept the new terms.",
        `Questions: ${CONTACT}.`,
      ],
    },
  ],
};

export const PRIVACY: LegalDoc = {
  title: "Privacy policy",
  updated: UPDATED,
  intro: `This policy explains what ${SERVICE} collects, why, and who else sees it. We collect only what the service needs and never sell it.`,
  sections: [
    {
      heading: "What we collect",
      body: [
        "Your GitHub profile when you sign in: name, email address, avatar and account id, plus the sign-in token GitHub gives us, stored encrypted.",
        "What you set up: projects, notification channels, and the keys you add for your model, E2B and chat tools, stored encrypted.",
        "What your apps send: error messages, stack traces, request metrics and release names. From these Hotfix creates incidents, diagnoses, patches and regression tests, and keeps the short pieces of your code they cite.",
        "Your subscription status from Dodo Payments. We never see or store your card details.",
        "Server logs with IP addresses, kept for a short time to run and secure the service.",
      ],
    },
    {
      heading: "Your code",
      body: [
        "To diagnose an error, Hotfix reads the files the stack trace points at from GitHub and sends them to the model you configured. To test a fix, the repository at the relevant commit goes to your E2B sandbox. We don't keep copies of your repository.",
      ],
    },
    {
      heading: "Who else processes data",
      body: [
        "Amazon Web Services hosts the service and its database. GitHub signs you in and holds your repositories. Dodo Payments handles payment and tax. The model provider, E2B and the chat or paging tools you configure receive what Hotfix sends them on your behalf, under your own accounts with them.",
      ],
    },
    {
      heading: "Cookies",
      body: [
        "One session cookie keeps you signed in. There are no advertising or tracking cookies.",
      ],
    },
    {
      heading: "How long we keep it",
      body: [
        "Older events of an incident are trimmed as new ones arrive. A workspace's data is deleted 30 days after its subscription ends, unless it subscribes again. Deleting your account in Settings removes your profile and any workspace only you belong to, right away. Payment records are kept by Dodo Payments as the law requires.",
      ],
    },
    {
      heading: "Your choices",
      body: [
        `You can see and change your data in the app, and delete your account in Settings. For a copy of your data or any other request, write to ${CONTACT}.`,
      ],
    },
  ],
};

export const REFUNDS: LegalDoc = {
  title: "Refund policy",
  updated: UPDATED,
  intro:
    "Payments are processed by Dodo Payments, the merchant of record, which issues any refund to your original payment method. Dodo keeps its processing fee on every payment, and that part can't be returned.",
  sections: [
    {
      heading: "First payment",
      body: [
        `If Hotfix isn't right for you, ask within 7 days of your first payment on a workspace, monthly or yearly. We'll refund it, minus Dodo Payments' processing fee. Write to ${CONTACT} from the email on your GitHub account.`,
      ],
    },
    {
      heading: "Renewals",
      body: [
        "Renewals aren't refunded. You can cancel any time under Billing before the next renewal and keep access until the end of the period you paid for.",
      ],
    },
    {
      heading: "If the service fails",
      body: [
        "If Hotfix is down or broken for a long stretch because of a problem on our side, write to us and we'll credit or refund the affected time.",
      ],
    },
    {
      heading: "Provider charges",
      body: [
        "Charges from your model provider, E2B or other tools you use with Hotfix are between you and them, so we can't refund those.",
      ],
    },
  ],
};
