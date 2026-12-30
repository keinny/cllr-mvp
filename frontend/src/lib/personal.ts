// Per-user, per-device state kept in localStorage: which papers have been
// opened (for "New" badges) and private reading notes. Nothing is sent to the
// server; notes are not synchronised in the MVP.

import type { CouncilDocument } from "../types";
import { daysBetween, todayIso } from "./format";

const readKey = (userId: string) => `councilconnect.read.${userId}`;
const noteKey = (userId: string, docGroup: string) => `councilconnect.note.${userId}.${docGroup}`;

function readSet(userId: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(readKey(userId)) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function markRead(userId: string, docId: string): void {
  const set = readSet(userId);
  if (set.has(docId)) return;
  set.add(docId);
  localStorage.setItem(readKey(userId), JSON.stringify([...set]));
}

const NEW_WINDOW_DAYS = 10;

/**
 * "New" or "Updated vN" for papers this user has not opened yet. Papers for a meeting
 * still to come stay new until opened; others stop being new after a few days.
 */
export function freshness(userId: string, doc: CouncilDocument, meetingDate?: string): "new" | "updated" | null {
  if (doc.status !== "Published") return null;
  const today = todayIso();
  const stillToCome = meetingDate !== undefined && meetingDate >= today;
  if (!stillToCome && daysBetween(doc.uploadedAt.slice(0, 10), today) > NEW_WINDOW_DAYS) return null;
  if (readSet(userId).has(doc.id)) return null;
  return doc.version > 1 ? "updated" : "new";
}

export function loadNote(userId: string, docGroup: string): string {
  return localStorage.getItem(noteKey(userId, docGroup)) ?? "";
}

export function saveNote(userId: string, docGroup: string, text: string): void {
  if (text.trim()) localStorage.setItem(noteKey(userId, docGroup), text);
  else localStorage.removeItem(noteKey(userId, docGroup));
}
