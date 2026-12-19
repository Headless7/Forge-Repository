"use client";

import { useSyncExternalStore } from "react";
import type { TierItemDTO } from "@/lib/tier-lists";

/**
 * Items copied from a tier list, to paste into any tier list (other tabs included). The system
 * clipboard can't carry them, so this keeps which items were copied; the system clipboard gets their
 * names as text, and Ctrl+V pastes items only while it still holds exactly that text (anything copied
 * since wins).
 */
export interface TierClip {
  v: 1;
  listId: string;
  listName: string;
  itemIds: string[];
  /** What was put on the system clipboard, normalised. */
  text: string;
  at: number;
}

const KEY = "forge.tierClipboard";
const EVENT = "forge:tier-clipboard";
/** A copy left this long is forgotten. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const normalise = (text: string) => text.replace(/\r\n?/g, "\n").trim();

/** The text the system clipboard gets: one item per line (pictures without a caption say so). */
export function clipText(items: TierItemDTO[]): string {
  return normalise(items.map((i) => i.name.trim() || (i.image ? "(picture)" : "(item)")).join("\n"));
}

let cached: { raw: string | null; clip: TierClip | null } = { raw: null, clip: null };

export function readClip(): TierClip | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (raw === cached.raw) return cached.clip && Date.now() - cached.clip.at < MAX_AGE_MS ? cached.clip : null;
  let clip: TierClip | null = null;
  try {
    const parsed = raw ? (JSON.parse(raw) as TierClip) : null;
    if (parsed?.v === 1 && typeof parsed.listId === "string" && Array.isArray(parsed.itemIds) && parsed.itemIds.length && typeof parsed.text === "string") clip = parsed;
  } catch {
    clip = null;
  }
  cached = { raw, clip };
  return clip && Date.now() - clip.at < MAX_AGE_MS ? clip : null;
}

export function writeClip(clip: Omit<TierClip, "v" | "at" | "text"> & { text: string }) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...clip, v: 1, text: normalise(clip.text), at: Date.now() } satisfies TierClip));
  } catch {
    // Storage full or blocked: Copy still puts the names on the clipboard.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Whether pasted clipboard text is the copy made here (rather than something copied since). */
export function clipMatches(clip: TierClip, pastedText: string) {
  return normalise(pastedText) === clip.text;
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, onChange);
  };
}

/** The current copy, kept up to date across tabs (null on the server and when there's none). */
export function useTierClip(): TierClip | null {
  return useSyncExternalStore(subscribe, readClip, () => null);
}
