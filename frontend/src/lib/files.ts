// Client-side file checks. These are for a friendly, early message only:
// the server repeats every check and its answer is the one that counts.

import type { FileKind } from "../types";

export const ACCEPTED_EXTENSIONS = ["pdf", "docx", "xlsx", "pptx", "png", "jpg", "jpeg"] as const;
export const ACCEPT_ATTRIBUTE = ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(",");

const KIND_BY_EXT: Record<string, FileKind> = {
  pdf: "pdf",
  docx: "docx",
  xlsx: "xlsx",
  pptx: "pptx",
  png: "image",
  jpg: "image",
  jpeg: "image",
};

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function kindFromName(name: string): FileKind | null {
  return KIND_BY_EXT[extensionOf(name)] ?? null;
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((b, i) => bytes[i] === b);
}

/** Work out the real type from the file's first bytes (its "magic number"). */
export function sniffKind(bytes: Uint8Array): FileKind | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // %PDF-
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "image"; // PNG
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image"; // JPEG
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    // Office files are zip packages; the folder names inside tell them apart.
    const text = new TextDecoder("latin1").decode(bytes);
    if (text.includes("word/")) return "docx";
    if (text.includes("xl/")) return "xlsx";
    if (text.includes("ppt/")) return "pptx";
  }
  return null;
}

export interface FileCheck {
  ok: boolean;
  kind: FileKind | null;
  message?: string;
}

export async function checkFile(file: File, maxMb: number): Promise<FileCheck> {
  const ext = extensionOf(file.name);
  const named = kindFromName(file.name);
  if (!named) {
    return { ok: false, kind: null, message: `".${ext || "?"}" files are not accepted. Use PDF, Word, Excel, PowerPoint, PNG or JPG.` };
  }
  if (file.size === 0) return { ok: false, kind: named, message: "The file is empty." };
  if (file.size > maxMb * 1024 * 1024) {
    return { ok: false, kind: named, message: `The file is larger than the ${maxMb} MB limit.` };
  }
  const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const real = sniffKind(head);
  if (real !== named) {
    return {
      ok: false,
      kind: named,
      message: `The file name says .${ext}, but the content does not look like that type. Please check the file.`,
    };
  }
  return { ok: true, kind: real };
}
