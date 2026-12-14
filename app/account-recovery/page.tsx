import { notFound } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/marketing/AuthShell";
import { recoveryEnabled } from "@/lib/password-recovery";
import RecoveryForms from "./recovery-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reset your FLOW password", robots: { index: false, follow: false } };

export default function RecoveryPage() {
  if (!recoveryEnabled()) notFound();
  return (
    <AuthShell title="Reset your password" subtitle="Use the email on your existing FLOW account."
      footer={<Link href="/login" className="font-medium text-flow-600">Back to log in</Link>}>
      <RecoveryForms />
    </AuthShell>
  );
}
