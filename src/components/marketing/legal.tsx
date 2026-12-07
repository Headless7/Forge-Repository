import type { ReactNode } from "react";

/** Readable long-form layout for the public pages (privacy, terms, contact). */
export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <article>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {updated ? <p className="mt-2 text-[13px] text-fg-subtle">Last updated {updated}</p> : null}
      <div className="mt-6 grid gap-4 text-[14.5px] leading-relaxed text-fg-muted [&_a]:text-accent [&_a]:underline-offset-2 [&_a:hover]:underline [&_li]:mt-1.5 [&_strong]:font-semibold [&_strong]:text-fg [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2 pt-2">
      <h2 className="text-lg font-semibold tracking-tight text-fg">{title}</h2>
      {children}
    </section>
  );
}
