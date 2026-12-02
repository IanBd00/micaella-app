import { z } from "zod";
import { FLASHCARD_TYPES, type FlashcardSource, type FlashcardType } from "@/lib/domain/constants";

export interface GeneratedFlashcardDraft {
  question: string;
  answer: string;
  hint?: string;
  cardType: FlashcardType;
  source: FlashcardSource;
}

export interface GenerateFlashcardsInput {
  lessonTitle: string;
  category: string;
  specialty: string;
  clinicalCase?: string | null;
  summaryNotes?: string | null;
  extractedText?: string | null;
  keyTopics?: string[];
  count?: number;
}

const aiCardSchema = z.object({
  question: z.string().min(8),
  answer: z.string().min(4),
  hint: z.string().optional(),
  cardType: z.enum(FLASHCARD_TYPES).optional().default("PERGUNTA_DIRETA"),
});

const aiResponseSchema = z.object({
  cards: z.array(aiCardSchema),
});

export function getConfiguredAIProvider(): "gemini" | "openai" | "heuristic" {
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  return "heuristic";
}

function buildMedicalPrompt(input: GenerateFlashcardsInput, count: number): string {
  const sourceContent = [
    input.clinicalCase ? `Caso Clínico: ${input.clinicalCase}` : "",
    input.keyTopics?.length ? `Tópicos-chave: ${input.keyTopics.join("; ")}` : "",
    input.summaryNotes ? `Resumo / Anotações:\n${input.summaryNotes}` : "",
    input.extractedText ? `Texto extraído do PDF/Canva:\n${input.extractedText.slice(0, 12000)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return `Você é um preceptor sênior de Medicina (7º período, método ABL — casos clínicos integrados).
Gere exatamente ${count} flashcards de revisão ativa em Português do Brasil sobre a aula abaixo.

Disciplina/Categoria: ${input.category}
Especialidade: ${input.specialty}
Título da Aula: ${input.lessonTitle}

Conteúdo base:
${sourceContent || "Gere perguntas essenciais de alto rendimento clínico para o título e especialidade informados."}

Diretrizes:
- Priorize raciocínio clínico (fisiopatologia, critérios diagnósticos, diagnóstico diferencial, conduta de emergência, farmacologia).
- Perguntas claras, diretas e desafiadoras no estilo pergunta-resposta (sem múltipla escolha).
- Respostas objetivas, completas e clinicamente precisas.
- Inclua uma dica curta opcional ("hint") que estimule a lembrança sem entregar a resposta.
- Classifique cardType entre: PERGUNTA_DIRETA, CASO_CLINICO, FARMACOLOGIA, DIAGNOSTICO_DIFERENCIAL.

Retorne EXCLUSIVAMENTE um JSON válido neste formato:
{
  "cards": [
    {
      "question": "string",
      "answer": "string",
      "hint": "string",
      "cardType": "PERGUNTA_DIRETA"
    }
  ]
}`;
}

async function generateWithGemini(
  input: GenerateFlashcardsInput,
  count: number
): Promise<GeneratedFlashcardDraft[]> {
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildMedicalPrompt(input, count) }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.4,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Erro na Gemini API (${res.status})`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const parsed = aiResponseSchema.parse(JSON.parse(rawText));

  return parsed.cards.map((c) => ({
    question: c.question.trim(),
    answer: c.answer.trim(),
    hint: c.hint?.trim() || undefined,
    cardType: c.cardType,
    source: "AI_GENERATED" as const,
  }));
}

async function generateWithOpenAI(
  input: GenerateFlashcardsInput,
  count: number
): Promise<GeneratedFlashcardDraft[]> {
  const apiKey = process.env.OPENAI_API_KEY!.trim();
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "Você gera flashcards médicos em JSON estrito no formato {\"cards\": [...]}",
        },
        { role: "user", content: buildMedicalPrompt(input, count) },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`Erro na OpenAI API (${res.status})`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawText = json.choices?.[0]?.message?.content || "";
  const parsed = aiResponseSchema.parse(JSON.parse(rawText));

  return parsed.cards.map((c) => ({
    question: c.question.trim(),
    answer: c.answer.trim(),
    hint: c.hint?.trim() || undefined,
    cardType: c.cardType,
    source: "AI_GENERATED" as const,
  }));
}

/**
 * Gerador heurístico local (zero custo de API): transforma anotações estruturadas,
 * definições "Conceito: explicação" e tópicos-chave em rascunhos prontos para revisão.
 */
export function generateHeuristicFlashcards(
  input: GenerateFlashcardsInput,
  count = 5
): GeneratedFlashcardDraft[] {
  const drafts: GeneratedFlashcardDraft[] = [];
  const defaultType: FlashcardType =
    input.category === "FARMACOLOGIA"
      ? "FARMACOLOGIA"
      : input.category === "CASO_CLINICO" || input.category === "TUTORIA"
        ? "CASO_CLINICO"
        : "PERGUNTA_DIRETA";

  const combined = `${input.summaryNotes || ""}\n${input.extractedText || ""}`;
  const lines = combined
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((l) => l.length > 15 && !l.startsWith("[Slide/Pág."));

  // 1) Padrão "Termo: explicação"
  for (const line of lines) {
    const colonIdx = line.indexOf(":");
    if (colonIdx > 3 && colonIdx < 65) {
      const term = line.slice(0, colonIdx).trim();
      const explanation = line.slice(colonIdx + 1).trim();
      if (explanation.length >= 12 && !/^(objetivos|revisar|pontos|memorizar|mapeamento)/i.test(term)) {
        drafts.push({
          question: `Em ${input.specialty} (${input.lessonTitle}), o que caracteriza ou qual a conduta em relação a "${term}"?`,
          answer: explanation,
          hint: `Revise o tópico "${term}" nas anotações da aula.`,
          cardType: defaultType,
          source: "HEURISTIC",
        });
      }
    }
    if (drafts.length >= count) break;
  }

  // 2) Tópicos-chave sem resposta completa -> cria estrutura de estudo ativo
  if (drafts.length < count && input.keyTopics?.length) {
    for (const topic of input.keyTopics) {
      const alreadyExists = drafts.some((d) =>
        d.question.toLowerCase().includes(topic.toLowerCase())
      );
      if (alreadyExists) continue;

      const matchingLine = lines.find((l) => l.toLowerCase().includes(topic.toLowerCase()));
      drafts.push({
        question: `Explique o ponto-chave "${topic}" aplicado à aula "${input.lessonTitle}".`,
        answer:
          matchingLine ||
          `Sintetize fisiopatologia, critérios diagnósticos e conduta prática sobre ${topic} (${input.specialty}).`,
        hint: input.clinicalCase ? `Contexto do caso: ${input.clinicalCase}` : undefined,
        cardType: defaultType,
        source: "HEURISTIC",
      });

      if (drafts.length >= count) break;
    }
  }

  // 3) Caso clínico geral se ainda faltar
  if (drafts.length === 0) {
    drafts.push({
      question: input.clinicalCase
        ? `Diante do caso "${input.clinicalCase}", quais são as hipóteses principais e a conduta inicial prioritária?`
        : `Quais são os 3 conceitos mais importantes que precisam estar consolidados em "${input.lessonTitle}"?`,
      answer:
        input.summaryNotes?.trim() ||
        "Revise hipóteses diagnósticas, exames complementares imediatos e manejo terapêutico inicial.",
      hint: `Especialidade: ${input.specialty}`,
      cardType: defaultType,
      source: "HEURISTIC",
    });
  }

  return drafts.slice(0, count);
}

export async function generateFlashcardsForLesson(
  input: GenerateFlashcardsInput
): Promise<{ provider: "gemini" | "openai" | "heuristic"; cards: GeneratedFlashcardDraft[] }> {
  const count = Math.min(10, Math.max(2, input.count ?? 5));
  const provider = getConfiguredAIProvider();

  if (provider === "gemini") {
    try {
      const cards = await generateWithGemini(input, count);
      if (cards.length > 0) return { provider: "gemini", cards };
    } catch (err) {
      console.warn("Fallback para heurístico após erro no Gemini:", err);
    }
  }

  if (provider === "openai") {
    try {
      const cards = await generateWithOpenAI(input, count);
      if (cards.length > 0) return { provider: "openai", cards };
    } catch (err) {
      console.warn("Fallback para heurístico após erro no OpenAI:", err);
    }
  }

  return {
    provider: "heuristic",
    cards: generateHeuristicFlashcards(input, count),
  };
}
