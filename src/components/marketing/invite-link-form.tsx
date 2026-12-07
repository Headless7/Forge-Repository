"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { looksLikeActivationKey, parseInviteToken } from "@/lib/invite-link";

/** Takes the invitation link (or just its token) and opens that invitation. */
export function InviteLinkForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<ReactNode>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (looksLikeActivationKey(value)) {
      setError(
        <>
          That&apos;s an activation key.{" "}
          <Link href="/sign-up" className="font-medium underline underline-offset-2">
            Create your account
          </Link>{" "}
          and enter it there.
        </>,
      );
      return;
    }
    const token = parseInviteToken(value);
    if (!token) {
      setError(value.trim() ? "That doesn't look like an invitation link. Paste the whole link from your email." : "Paste your invitation link first.");
      return;
    }
    setError(null);
    router.push(`/invite/${encodeURIComponent(token)}`);
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="invite-link" className="block text-[15px] font-semibold tracking-tight">
        Have an invite link?
      </label>
      <p id="invite-hint" className="mt-0.5 text-[13px] text-fg-muted">
        Paste it here to join your studio.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input
          id="invite-link"
          name="invite-link"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="https://forgedev.app/invite/…"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "invite-hint invite-error" : "invite-hint"}
          className="h-11 min-w-0 rounded-lg px-3 text-base sm:flex-1 sm:text-sm"
        />
        <Button type="submit" variant="primary" size="lg" className="h-11 sm:px-5">
          Continue
          <ArrowRight aria-hidden />
        </Button>
      </div>
      {error ? (
        <p id="invite-error" role="alert" className="mt-2 text-[12.5px] text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
