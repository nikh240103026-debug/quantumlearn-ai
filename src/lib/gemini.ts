import "server-only";

import { ApiFailure } from "@/lib/api-route";

export const TUTOR_MODEL = process.env.GEMINI_TUTOR_MODEL ?? "gemini-3.5-flash-lite";

type Reply = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
};

/** One Gemini request with a single retry. Throws a message safe to show. */
export async function askGemini(
  prompt: string,
  options: { system?: string; json?: boolean; maxOutputTokens?: number; temperature?: number } = {},
): Promise<string> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new ApiFailure("AI features aren't set up.", 503);

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${TUTOR_MODEL}:generateContent`,
        {
          method: "POST",
          cache: "no-store",
          signal: AbortSignal.timeout(45_000),
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            ...(options.system && { systemInstruction: { parts: [{ text: options.system }] } }),
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: options.temperature ?? 0.2,
              maxOutputTokens: options.maxOutputTokens ?? 4096,
              ...(options.json && { responseMimeType: "application/json" }),
            },
          }),
        },
      );

      if (response.ok) {
        const candidate = ((await response.json()) as Reply).candidates?.[0];
        const text = candidate?.content?.parts?.map((part) => part.text ?? "").join("").trim() ?? "";
        // A cut-off answer is worse than none here: it would be stored.
        if (text && candidate?.finishReason !== "MAX_TOKENS") return text;
        console.error("[GEMINI] unusable reply:", candidate?.finishReason);
      } else {
        console.error("[GEMINI]", response.status, (await response.text()).slice(0, 300));
        if (response.status < 500 && response.status !== 429) break;
      }
    } catch (error) {
      console.error("[GEMINI]", error instanceof Error ? error.message : error);
    }
    if (attempt === 1) await new Promise((done) => setTimeout(done, 800));
  }

  throw new ApiFailure("The AI couldn't answer right now. Please try again.", 502);
}
