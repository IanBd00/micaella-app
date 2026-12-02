import { describe, expect, it } from "vitest";
import { parseCanvaShareUrl } from "../client";
import { decryptSecret, encryptSecret, generatePkcePair } from "@/lib/security/crypto";
import { generateHeuristicFlashcards } from "@/lib/ai/flashcard-generator";

describe("Canva Integration, Crypto PKCE & Heuristic Generator", () => {
  it("parses Canva share/edit URLs into designId and embed URL", () => {
    const parsed = parseCanvaShareUrl(
      "https://www.canva.com/design/DAGAbc12345/tokXYZ987/edit?utm_content=DAGAbc12345"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.designId).toBe("DAGAbc12345");
    expect(parsed!.embedUrl).toBe("https://www.canva.com/design/DAGAbc12345/tokXYZ987/view?embed");
    expect(parsed!.editUrl).toBe("https://www.canva.com/design/DAGAbc12345/tokXYZ987/edit");
  });

  it("rejects non-Canva URLs", () => {
    expect(parseCanvaShareUrl("https://example.com/design/123")).toBeNull();
  });

  it("encrypts and decrypts OAuth tokens round-trip via AES-256-GCM", () => {
    const token = "canva_refresh_token_secret_987654321";
    const encrypted = encryptSecret(token);
    expect(encrypted).not.toContain(token);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(token);
  });

  it("generates valid RFC 7636 PKCE pair", () => {
    const pkce = generatePkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
    expect(pkce.codeChallenge.length).toBeGreaterThanOrEqual(43);
    expect(pkce.codeChallenge).not.toBe(pkce.codeVerifier);
    expect(pkce.state.length).toBeGreaterThanOrEqual(20);
  });

  it("generates structured heuristic flashcards from medical lesson notes", () => {
    const cards = generateHeuristicFlashcards({
      lessonTitle: "Farmacologia na SCA",
      category: "FARMACOLOGIA",
      specialty: "Farmacologia Clínica",
      summaryNotes:
        "AAS: Inibe irreversivelmente a COX-1 plaquetária bloqueando TXA2.\nTicagrelor: Inibidor reversível e direto do receptor P2Y12.",
      keyTopics: ["AAS (COX-1)", "Inibidores P2Y12"],
    });

    expect(cards.length).toBeGreaterThanOrEqual(2);
    expect(cards[0].source).toBe("HEURISTIC");
    expect(cards[0].cardType).toBe("FARMACOLOGIA");
  });
});
