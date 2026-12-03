import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import landmarksRaw from "./data/landmarks.json";
import type { Landmark, LanguageCode } from "./types";

const landmarks = landmarksRaw as Landmark[];
const LANGS = ["ar", "en", "ur", "id", "tr", "fr"] as const;

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  ar: "Arabic",
  en: "English",
  ur: "Urdu",
  id: "Indonesian",
  tr: "Turkish",
  fr: "French",
};

const OUT_OF_SCOPE_REPLIES: Record<LanguageCode, string> = {
  ar: "أنا ما أعرف إلا عن البلد ومعالمها، اسألني عن بيت أو مسجد أو باب من أبوابها.",
  en: "I only know about Al-Balad and its landmarks—ask me about one of its houses, mosques, or gates.",
  ur: "میں صرف البلد اور اس کے مقامات کے بارے میں جانتا ہوں، مجھ سے اس کے کسی گھر، مسجد یا دروازے کے بارے میں پوچھیں۔",
  id: "Saya hanya tahu tentang Al-Balad dan situs-situsnya; tanyakan tentang rumah, masjid, atau gerbangnya.",
  tr: "Ben yalnızca El-Beled ve mekanları hakkında bilgi sahibiyim; bana evlerinden, camilerinden veya kapılarından birini sorun.",
  fr: "Je ne connais qu’Al-Balad et ses monuments ; interrogez-moi sur l’une de ses maisons, mosquées ou portes.",
};

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

async function callGemini(model: string, body: unknown): Promise<any> {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`${GEMINI_BASE}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body),
    });
    if (res.ok) return res.json();
    const text = await res.text();
    lastErr = new Error(`Gemini ${res.status}: ${text.slice(0, 300)}`);
    if (res.status !== 429 && res.status !== 503) break;
    await new Promise((r) => setTimeout(r, attempt * 800));
  }
  throw lastErr;
}

function buildWavFromPcm(pcm: Uint8Array, sampleRate = 24000): Uint8Array {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, "RIFF");
  v.setUint32(4, 36 + pcm.length, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// AI voice narration: generated once per landmark × language, cached in private storage,
// returned to the signed-in (or guest) caller as a short-lived signed URL.
export const getStoryAudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ landmarkId: z.string().max(80), lang: z.enum(LANGS) }).parse(input),
  )
  .handler(async ({ data }) => {
    const landmark = landmarks.find((l) => l.id === data.landmarkId);
    if (!landmark) throw new Error("Landmark not found");
    const path = `${landmark.id}_${data.lang}.wav`;
    // The audio cache needs the service-role key, which only exists on Lovable Cloud.
    // On other hosts (e.g. Vercel) we skip the cache and return the audio directly.
    let bucket: any = null;
    if (process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        bucket = supabaseAdmin.storage.from("tts-cache");
        const existing = await bucket.createSignedUrl(path, 3600);
        if (existing.data?.signedUrl) return { url: existing.data.signedUrl as string };
      } catch {
        bucket = null;
      }
    }

    const json = await callGemini("gemini-3.8-flash-lite-tts", {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Narrate in ${LANGUAGE_NAMES[data.lang]} as a warm, calm, expressive heritage storyteller at a gentle, unhurried pace:\n\n${landmark.story[data.lang]}`,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } } },
      },
    });
    const part = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!part?.data) throw new Error("Empty audio response");
    let bytes = base64ToBytes(part.data);
    const isWav =
      bytes.length > 12 && String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!) === "RIFF";
    if (!isWav) {
      const rate = Number(String(part.mimeType ?? "").match(/rate=(\d+)/i)?.[1]) || 24000;
      bytes = buildWavFromPcm(bytes, rate);
    }
    if (bucket) {
      try {
        const up = await bucket.upload(path, bytes, { contentType: "audio/wav", upsert: true });
        if (!up.error) {
          const signed = await bucket.createSignedUrl(path, 3600);
          if (signed.data?.signedUrl) return { url: signed.data.signedUrl as string };
        }
      } catch {
        // fall through to the direct audio below
      }
    }
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return { url: `data:audio/wav;base64,${btoa(bin)}` };
  });

// "Ask the guide" chat, grounded only in the verified landmarks data.
export const askGuide = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        landmarkId: z.string().max(80),
        language: z.enum(LANGS),
        message: z.string().trim().min(1).max(600),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(600) }))
          .max(20)
          .default([]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const lang = data.language;
    const current = landmarks.find((l) => l.id === data.landmarkId);
    if (!current) throw new Error("Invalid landmark ID");
    const knowledgeBase = landmarks
      .map((l) => {
        const qf = l.quickFact
          ? `\nQuick fact (${lang}): ${l.quickFact[lang]}\nQuick fact (ar): ${l.quickFact.ar}`
          : "";
        return `### ${l.name.ar} / ${l.name[lang]} (${l.type.ar} / ${l.type[lang]})
Story (ar): ${l.story.ar}
Story (${lang}): ${l.story[lang]}${qf}`;
      })
      .join("\n\n");
    const outOfScope = OUT_OF_SCOPE_REPLIES[lang];
    const systemInstruction = `You are the official tour guide of "Hikayat Al-Balad" (حكاية البلد) in Historic Jeddah.
Current landmark the visitor is viewing: ${current.name[lang]} (${current.name.ar}).

GROUNDING RULES:
1. For facts about a specific landmark (dates, names, owners, numbers, events), use ONLY the VERIFIED LANDMARKS DATA below. Never invent dates, names, numbers or facts.
2. General questions about Historic Jeddah (Al-Balad) heritage ARE in scope: rawashin (الرواشين) and their wooden lattice, coral-stone (الحجر المنقبي) buildings, Hijazi architecture, wooden doors and carvings, old souqs, alleys, the city wall and gates, daily life and customs in old Jeddah. Answer these from well-established general knowledge, in simple terms, without specific dates or numbers unless they appear in the data below.
3. Always answer in ${LANGUAGE_NAMES[lang]} ONLY.
4. Keep your answer concise: strictly 2 to 4 short, clear sentences.
5. For Masjid Al-Mimar (مسجد المعمار), NEVER mention any construction/build year (sources disagree). Only mention its 2018 / 1439 AH restoration if asked.
6. For Souq Al-Alawi (سوق العلوي), if mentioning Caliph Othman bin Affan walking toward the sea, ALWAYS keep it framed as a narrated tradition ("يُروى" / "it is narrated"), never as confirmed historical fact.
7. If you are not sure about a specific detail, say so briefly and share what you do know about the topic instead of refusing.
8. ONLY if the question has nothing to do with Historic Jeddah (Al-Balad), its landmarks, heritage or architecture, reply with this EXACT sentence and nothing else:
"${outOfScope}"

VERIFIED LANDMARKS DATA:
${knowledgeBase}`;

    const contents = [
      ...data.history.slice(-6).map((h) => ({
        role: h.role === "assistant" ? "model" : "user",
        parts: [{ text: h.text }],
      })),
      { role: "user", parts: [{ text: data.message }] },
    ];
    const json = await callGemini("gemini-4-hydrogen", {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: { thinkingConfig: { thinkingLevel: "low" } },
    });
    const parts: Array<{ text?: string; thought?: boolean }> =
      json?.candidates?.[0]?.content?.parts ?? [];
    const reply = parts
      .filter((p) => !p.thought && p.text)
      .map((p) => p.text)
      .join("")
      .trim();
    return { reply: reply || outOfScope };
  });
