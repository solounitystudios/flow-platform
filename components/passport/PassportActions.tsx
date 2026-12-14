"use client";

import { useState, useTransition } from "react";
import { Share2, Copy, Check, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PassportQr } from "@/components/passport/PassportQr";
import { togglePassportVisibilityAction } from "@/lib/actions";

type Props = { username: string | null; shareOrigin: string; initialPublic: boolean };

export function PassportActions({ username, shareOrigin, initialPublic }: Props) {
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const url = username ? new URL(`/p/${encodeURIComponent(username)}`, shareOrigin).href : null;

  async function handleCopy() {
    if (!url || !isPublic) return;
    setError("");
    setMessage("");
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch {
      setError("Couldn’t copy automatically. Select and copy the link shown below.");
    }
  }

  async function handleShare() {
    if (!url || !isPublic) return;
    setError("");
    if (!navigator.share) return handleCopy();
    try {
      await navigator.share({ title: "My FLOW Passport", url });
    } catch (issue) {
      if (!(issue instanceof DOMException && issue.name === "AbortError")) {
        setError("Share didn’t open. Use Copy link instead.");
      }
    }
  }

  function toggleVisibility() {
    setError("");
    setMessage("");
    startTransition(async () => {
      try {
        const result = await togglePassportVisibilityAction(!isPublic);
        if (result.error !== undefined) {
          setError(result.error);
          return;
        }
        setIsPublic(result.isPublic);
        setMessage(result.isPublic ? "Passport is public." : "Passport is private.");
      } catch {
        setError("FLOW couldn’t confirm the change. Refresh to check the current setting.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold">{isPublic ? "Public Passport" : "Private Passport"}</span>
        <Button type="button" variant="outline" size="sm" onClick={toggleVisibility}
          disabled={pending || (!isPublic && !url)} aria-busy={pending}>
          {isPublic ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {pending ? "Saving…" : isPublic ? "Make private" : "Make public"}
        </Button>
      </div>
      {!url && <p className="text-sm">Add a username in Settings before sharing your Passport.</p>}
      {isPublic && url && username && (
        <div className="space-y-3">
          <PassportQr key={url} url={url} username={username} pending={pending} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleCopy} disabled={pending}>
              {message === "Link copied." ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Copy link
            </Button>
            <Button size="sm" onClick={handleShare} disabled={pending}>
              <Share2 className="h-4 w-4" /> Share
            </Button>
          </div>
        </div>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </div>
  );
}
