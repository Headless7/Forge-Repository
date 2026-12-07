"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { looksLikeActivationKey, parseInviteToken } from "@/lib/invite-link";
import { cn } from "@/lib/utils";

/** Takes the invitation link (or just its token) and opens that invitation. */
export function InviteLinkForm({ className }: { className?: string }) {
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
    <form id="invite" onSubmit={submit} noValidate className={cn("scroll-mt-28", className)}>
      <label htmlFor="invite-link" className="block text-[14px] text-fg-muted">
        Have an invitation? Paste the link from your email.
      </label>
      {/* The field and its action are one rounded control; the ring shows which part has focus. */}
      <div
        className={cn(
          "mt-3 flex h-12 items-center gap-2 rounded-full border bg-white/[0.04] pl-5 pr-1.5 transition-colors",
          "focus-within:bg-white/[0.06] has-[input:focus-visible]:border-white/40 has-[input:focus-visible]:ring-4 has-[input:focus-visible]:ring-white/10",
          error ? "border-danger/70" : "border-white/15 hover:border-white/25",
        )}
      >
        <input
          id="invite-link"
          name="invite-link"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="forgedev.app/invite/…"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "invite-error" : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-subtle focus-visible:outline-none sm:text-[15px]"
        />
        <button
          type="submit"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-[14px] font-medium text-black transition-colors hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Join studio
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
      {error ? (
        <p id="invite-error" role="alert" className="mt-2.5 pl-5 text-[13.5px] leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
