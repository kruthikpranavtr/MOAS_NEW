import type { GoogleGenAI } from "@google/genai";

export interface LiveAnswer {
  text: string;
  live: boolean;
  sources: { url: string; title: string }[];
  /** Google Search suggestions, which must be shown next to a grounded answer */
  searchHtml: string;
}

const MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];

function rules(canSearch: boolean): string {
  const now = new Date().toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return canSearch
    ? `Now it is ${now} (India). Your training data is older than this. For anything that can change (salaries, hiring, companies, leaders, news, versions, laws), use Google Search before answering, never memory.`
    : `Now it is ${now} (India). Google Search is not available for this answer. If the question is about something that can change, say that you could not check it live and it may be out of date.`;
}

/** Answers with Google Search first; without it only when search fails on every model. */
export async function answerLive(ai: GoogleGenAI, contents: any, systemInstruction: string): Promise<LiveAnswer> {
  let lastError: any;
  for (const canSearch of [true, false]) {
    for (const model of MODELS) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents,
          config: { systemInstruction: `${systemInstruction}\n\n${rules(canSearch)}`, ...(canSearch ? { tools: [{ googleSearch: {} }] } : {}) },
        });
        if (!res.text) continue;
        const seen = new Set<string>();
        const sources = (res.candidates?.[0]?.groundingMetadata?.groundingChunks || [])
          .map((c) => ({ url: c.web?.uri || "", title: c.web?.title || "" }))
          .filter((s) => /^https?:\/\//i.test(s.url) && !seen.has(s.url) && seen.add(s.url))
          .slice(0, 6);
        return { text: res.text.trim(), live: canSearch, sources, searchHtml: res.candidates?.[0]?.groundingMetadata?.searchEntryPoint?.renderedContent || "" };
      } catch (err: any) {
        lastError = err;
        if (err?.status === 401 || err?.status === 403) throw err;
      }
    }
  }
  throw lastError || new Error("Gemini sent an empty reply.");
}
