"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { requestCode, setNewPassword } from "./actions";

export default function RecoveryForms() {
  const [email, setEmail] = useState("");
  const [request, sendCode] = useActionState(requestCode, {});
  const [completion, savePassword] = useActionState(setNewPassword, {});

  return (
    <div className="space-y-6">
      <form action={sendCode} className="space-y-3">
        <h2 className="font-semibold">1. Email me a code</h2>
        <Input id="recovery-email" label="FLOW email" name="email" type="email" required autoComplete="email"
          maxLength={254} value={email} onChange={e => setEmail(e.target.value)} />
        {request.error && <p role="alert">{request.error}</p>}
        {request.notice && <p role="status" className="text-sm">{request.notice}</p>}
        <SubmitButton fullWidth pendingLabel="Requesting code…">Send reset code</SubmitButton>
      </form>
      <form action={savePassword} className="space-y-3 border-t pt-6">
        <h2 className="font-semibold">2. Choose a new password</h2>
        <input type="hidden" name="email" value={email} />
        <Input id="recovery-code" label="Email code" name="code" type="text" required autoComplete="one-time-code"
          inputMode="numeric" minLength={6} maxLength={10} />
        <Input id="recovery-password" label="New password" name="password" type="password" required autoComplete="new-password" minLength={12} />
        <Input id="recovery-confirmation" label="Confirm new password" name="confirmation" type="password" required autoComplete="new-password" minLength={12} />
        <Input id="recovery-authenticator" label="Authenticator app code (if enabled)" name="authenticatorCode" type="text"
          inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="off" />
        <p className="text-sm">If you set up two-step verification, enter the current six-digit code from your authenticator app. It is separate from the code emailed to you.</p>
        <details className="text-sm">
          <summary>More options</summary>
          <Input id="recovery-authenticator-name" label="Authenticator name (only if you have more than one)"
            name="authenticatorName" type="text" maxLength={100} autoComplete="off" />
        </details>
        {completion.error && <p role="alert">{completion.error}</p>}
        {completion.notice && <p role="status">{completion.notice}</p>}
        <SubmitButton fullWidth pendingLabel="Saving password…">Save new password</SubmitButton>
      </form>
    </div>
  );
}
