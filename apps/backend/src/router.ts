import { Router, Request, Response } from "express";
import OpenAI from "openai";

export const router = Router();

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// --- Types ---

interface Paragraph {
  id: string;
  text: string;
}

interface TranslateStreamBody {
  paragraphs: Paragraph[];
  targetLanguage: string;
}

// --- Helpers ---

function buildPrompt(text: string, lang: string): string {
  return `You are a precise legal translator. Translate the following text into ${lang}.

STRICT RULES — do not violate any of these:
1. Preserve ALL {{TOKEN}} placeholders exactly as written — do not translate, modify, or remove them.
2. Preserve ALL legal references exactly: Art. X, Art. X(Y), § X, ISO codes, SOC standards, etc.
3. Preserve ALL numbers, currencies (CHF, EUR, USD), percentages, dates, and URLs exactly.
4. Translate only the natural language portions of the text.
5. Return ONLY the translated text — no explanations, no preamble, no markdown.

Text to translate:
${text}`;
}

function sendEvent(res: Response, data: object): void {
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// --- Routes ---

router.post("/translate/stream", async (req: Request, res: Response) => {
  const { paragraphs, targetLanguage } = req.body as TranslateStreamBody;

  if (!Array.isArray(paragraphs) || !targetLanguage) {
    res.status(400).json({ error: "paragraphs array and targetLanguage are required" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  sendEvent(res, { type: "start", total: paragraphs.length });

  for (const { id, text } of paragraphs) {
    sendEvent(res, { type: "paragraph_start", id });

    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        temperature: 0.1,
        max_tokens: 1024,
        messages: [{ role: "user", content: buildPrompt(text, targetLanguage) }],
      });

      const translatedText = completion.choices[0]?.message?.content?.trim() ?? text;
      sendEvent(res, { type: "paragraph_done", id, translatedText });
    } catch (err) {
      sendEvent(res, {
        type: "paragraph_error",
        id,
        error: err instanceof Error ? err.message : "Translation failed",
      });
    }
  }

  sendEvent(res, { type: "done" });
  res.end();
});

// Keep original stub (unused)
router.post("/translate", async (_req: Request, res: Response) => {
  res.json({ status: "not_implemented" });
});
