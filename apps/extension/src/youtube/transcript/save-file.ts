import type { CaptionFile } from "@lambe/translation/domain/caption/caption-file";

const RELEASE_MS = 60_000;

export function saveFile(doc: Document, { name, content }: CaptionFile): void {
  const link = doc.createElement("a");
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));

  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), RELEASE_MS);
}
