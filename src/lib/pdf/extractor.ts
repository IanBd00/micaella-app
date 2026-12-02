import { extractText, getDocumentProxy } from "unpdf";

export interface ExtractedPdfResult {
  text: string;
  pageCount: number;
  suggestedTopics: string[];
}

/**
 * Extrai texto estruturado de arquivos PDF (tanto exportados da Canva Exports API
 * quanto enviados manualmente pelo fallback de upload).
 */
export async function extractPdfContent(buffer: Buffer): Promise<ExtractedPdfResult> {
  const uint8 = new Uint8Array(buffer);
  const pdf = await getDocumentProxy(uint8);
  const { totalPages, text } = await extractText(pdf, { mergePages: false });

  const pages = Array.isArray(text) ? text : [String(text ?? "")];
  const cleanedPages = pages
    .map((page, index) => {
      const normalized = page.replace(/\s+/g, " ").trim();
      return normalized ? `[Slide/Pág. ${index + 1}]\n${normalized}` : "";
    })
    .filter(Boolean);

  const combinedText = cleanedPages.join("\n\n").slice(0, 30000);
  const suggestedTopics = extractKeyTopicsFromText(combinedText);

  return {
    text: combinedText,
    pageCount: totalPages || pages.length,
    suggestedTopics,
  };
}

export function extractKeyTopicsFromText(rawText: string): string[] {
  const lines = rawText
    .split(/\r?\n|•|▪|–/)
    .map((l) => l.replace(/^\[Slide\/Pág\.\s*\d+\]\s*/i, "").trim())
    .filter((l) => l.length >= 6 && l.length <= 72);

  const unique: string[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const clean = line.replace(/^[-*•\d.)\s]+/, "").trim();
    const key = clean.toLowerCase();
    if (clean.length >= 6 && !seen.has(key)) {
      seen.add(key);
      unique.push(clean);
    }
    if (unique.length >= 8) break;
  }

  return unique;
}
