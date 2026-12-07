import { CircleAlert, CircleCheck, CircleDashed, Eye, type LucideIcon, PackageCheck, Rocket, Upload } from "lucide-react";
import { Reveal } from "./motion";

const STEPS: Array<{ icon: LucideIcon; color: string; title: string; text: string }> = [
  { icon: CircleDashed, color: "var(--state-draft)", title: "Not submitted", text: "A card gets an owner, a reviewer and a due date." },
  { icon: Upload, color: "var(--state-progress)", title: "In progress", text: "The artist uploads revisions. Files stay with their revision." },
  { icon: Eye, color: "var(--state-review)", title: "Needs review", text: "The revision is submitted and the reviewer is notified." },
  { icon: CircleAlert, color: "var(--state-changes)", title: "Changes requested", text: "Open notes go back as the to-do list for the next revision." },
  { icon: CircleCheck, color: "var(--state-approved)", title: "Approved", text: "The reviewer signs off on that exact revision." },
  { icon: PackageCheck, color: "var(--stage-completed)", title: "Completed", text: "Every required deliverable on the card is approved." },
  { icon: Rocket, color: "var(--stage-published)", title: "Published", text: "The work ships in the update." },
];

/** The review states and production stages a piece of work moves through, with light travelling along them. */
export function Pipeline() {
  return (
    <div className="relative">
      <div aria-hidden className="absolute left-[calc(100%/14)] right-[calc(100%/14)] top-5 hidden h-px bg-[linear-gradient(90deg,var(--state-draft),var(--state-progress),var(--state-review),var(--state-changes),var(--state-approved),var(--stage-completed),var(--stage-published))] opacity-35 lg:block">
        <span className="absolute -top-[3px] size-[7px] -translate-x-1/2 animate-[site-travel-x_8s_cubic-bezier(0.45,0,0.55,1)_infinite] rounded-full bg-white shadow-[0_0_14px_4px_rgba(255,255,255,0.55)]" />
      </div>
      <div aria-hidden className="absolute bottom-16 left-5 top-5 w-px bg-white/10 lg:hidden">
        <span className="absolute -left-[3px] size-[7px] -translate-y-1/2 animate-[site-travel-y_8s_cubic-bezier(0.45,0,0.55,1)_infinite] rounded-full bg-white shadow-[0_0_14px_4px_rgba(255,255,255,0.55)]" />
      </div>
      <ol className="relative grid gap-8 lg:grid-cols-7 lg:gap-4">
        {STEPS.map(({ icon: Icon, color, title, text }, i) => (
          <li key={title}>
            <Reveal delay={i * 90}>
              <div className="flex gap-4 lg:flex-col lg:items-center lg:text-center">
                <span
                  className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border bg-bg"
                  style={{ color, borderColor: `color-mix(in srgb, ${color} 45%, transparent)`, boxShadow: `0 0 28px -6px ${color}` }}
                >
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <div className="min-w-0 pt-1.5 lg:pt-0">
                  <p className="text-[14.5px] font-medium">
                    <span className="mr-1.5 font-mono text-[11px] text-fg-subtle lg:hidden">{String(i + 1).padStart(2, "0")}</span>
                    {title}
                  </p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-fg-muted">{text}</p>
                </div>
              </div>
            </Reveal>
          </li>
        ))}
      </ol>
    </div>
  );
}
