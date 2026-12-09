import { col } from "../db/db";
import type { DocumentSearchResult } from "../../src/shared/types.js";

const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export async function searchDocuments(query: string, limit = 20): Promise<DocumentSearchResult[]> {
  if (!query.trim()) return [];

  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escapedQuery, "i");
  const splitRegex = new RegExp(`(${escapedQuery})`, "gi");

  const docs = await col("documents")
    .find({ raw_text: regex })
    .project({ file_name: 1, raw_text: 1 })
    .limit(limit)
    .toArray();

  return docs.map((d: any) => {
    const rawText: string = d.raw_text ?? "";
    const idx = rawText.search(regex);
    const start = Math.max(0, idx - 60);
    const end = Math.min(rawText.length, idx + 120);
    const snippet = idx >= 0
      ? "…" + rawText.slice(start, end).split(splitRegex).map((part, i) => (i % 2 === 1 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part))).join("") + "…"
      : escapeHtml(rawText.slice(0, 120)) + "…";

    return {
      id: d._id?.toString(),
      file_name: d.file_name,
      snippet,
      rank: 1,
    } as DocumentSearchResult;
  });
}
