import { cn } from "@/lib/utils";

/** The invented team shown in the public site's product pictures. */
export interface Person {
  name: string;
  handle: string;
  color: string;
}

export const MARA: Person = { name: "Mara Okafor", handle: "mara", color: "#7c6cf2" };
export const JONAS: Person = { name: "Jonas Weber", handle: "jonas", color: "#06b6d4" };
export const INES: Person = { name: "Ines Duarte", handle: "ines", color: "#f59e0b" };
export const THEO: Person = { name: "Theo Lindqvist", handle: "theo", color: "#10b981" };
export const TEAM = [MARA, JONAS, INES, THEO];

export function Avatar({ person, className = "size-5 text-[9px]" }: { person: Person; className?: string }) {
  const initials = person.name
    .split(" ")
    .map((part) => part[0])
    .join("");
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white", className)} style={{ backgroundColor: person.color }}>
      {initials}
    </span>
  );
}
