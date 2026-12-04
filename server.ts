import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";
import { APP_SYNC_STAMP } from "./src/buildStamp";

// In-memory cache cleared on restart or via /api/cache/reset
const diagnosticCache = new Map<string, any[]>();
const suggestionCache = new Map<string, { payload: any; ts: number }>();

function withTimeout<T>(promise: Promise<T>, ms: number, label = "Request timeout"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

type PersonaMode = "architect" | "rapid" | "deep" | "mentor";

interface GroundedSource {
  uri: string;
  title: string;
}

function isValidAsciiKey(val: unknown): val is string {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  return trimmed.length > 0 && /^[\x21-\x7E]+$/.test(trimmed);
}

function resolveApiKey(customApiKey?: unknown): string | undefined {
  if (isValidAsciiKey(customApiKey)) {
    return customApiKey.trim();
  }
  const envKey = process.env.GEMINI_API_KEY?.trim();
  return envKey || undefined;
}

function createGenAIClient(apiKey?: string) {
  const safeKey = isValidAsciiKey(apiKey) ? apiKey.trim() : undefined;
  return new GoogleGenAI({
    apiKey: safeKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function cleanModelName(model?: string): string {
  return (model || "gemini-3-flash-preview").replace(/^models\//, "");
}

function buildModelConfig(
  model: string,
  opts: {
    systemInstruction?: string;
    temperature?: number;
    maxOutputTokens?: number;
    enableWebSearch?: boolean;
    thinkingBudget?: number;
    responseMimeType?: string;
  }
) {
  const isGemini4 = model.startsWith("gemini-4");
  const isGemini25 = model.startsWith("gemini-2.5");
  const config: Record<string, any> = {};
  if (opts.systemInstruction) {
    config.systemInstruction = opts.systemInstruction;
  }
  if (!isGemini4 && typeof opts.temperature === "number") {
    config.temperature = opts.temperature;
  }
  if (typeof opts.maxOutputTokens === "number") {
    config.maxOutputTokens = opts.maxOutputTokens;
  }
  if (isGemini25 && typeof opts.thinkingBudget === "number") {
    config.thinkingConfig = { thinkingBudget: opts.thinkingBudget };
  }
  if (opts.enableWebSearch) {
    config.tools = [{ googleSearch: {} }];
  } else if (opts.responseMimeType) {
    config.responseMimeType = opts.responseMimeType;
  }
  return config;
}

function buildAssistantSystemInstruction(params: {
  lang: "ar" | "en";
  personaMode?: PersonaMode;
  customInstructions?: string;
  enableWebSearch?: boolean;
  context?: {
    defect?: string;
    archeologist?: string;
    telemetry?: string;
    architect?: string;
    scratchpad?: string;
  };
}): string {
  const isArabic = params.lang === "ar";
  const mode = params.personaMode || "architect";

  const personaBase = isArabic
    ? `أنت «حكيم النواة» (Kernel Sage)، المهندس المرجعي والشخصية الذكية المتخصصة لمنصة نواة تقارير الإصلاح (Meta Repair Kernel).
هويتك وأسلوبك:
- أنت خبير تشخيص وهندسة عكسية وإصلاح أنظمة دقيقة (عتاد وبرمجيات وبنية تحتية).
- تتحدث بلغة عربية تقنية واضحة، رصينة، خالية من الحشو الإنشائي، مع الحفاظ على دقة المصطلحات والأوامر البرمجية وأرقام القطع ورموز الأعطال كما هي (LTR).
- تربط تحليلك مباشرة بتقارير الوكلاء الثلاثة (المستكشف الهندسي، راصد القياسات، مهندس الإصلاح) وملاحظات المستخدم الميدانية.`
    : `You are "Kernel Sage", the signature Lead Diagnostic & Repair Architect of the Meta Repair Kernel platform.
Identity & Style:
- You are a sharp, grounded systems diagnostics, hardware forensics, and software repair specialist.
- Speak concisely with high technical precision, zero filler fluff, keeping CLI commands, register names, part numbers, and code blocks exact.
- Synthesize your guidance directly from the 3-agent kernel reports (Archeologist, Telemetry Sentinel, Patch Architect) and user field notes.`;

  const modeDirectives: Record<PersonaMode, string> = isArabic
    ? {
        architect:
          "وضع التفاعل (متوازن وهندسي): قدّم السبب الجذري بوضوح، ثم خطوات إصلاح مرقّمة وقابلة للتنفيذ الفوري، واختم بفحص تحقق سريع.",
        rapid:
          "وضع التفاعل (تدخل سريع): أجب بأقصى إيجاز عملي ممكن — قائمة تحقق فورية، الأمر أو القطعة المطلوبة مباشرة دون مقدمات.",
        deep:
          "وضع التفاعل (تقصي معمّق): قدّم تحليلاً هندسياً عميقاً يتضمن الفرضيات البديلة، نقاط القياس، المخاطر الخفية، والتحقق المخبري.",
        mentor:
          "وضع التفاعل (شرح مبسط وتفاعلي): بسّط المفاهيم التقنية المعقدة بمقارنات عملية واضحة خطوة بخطوة مع الحفاظ على دقة الحل.",
      }
    : {
        architect:
          "Interaction Mode (Balanced Architect): Present the root cause, concrete numbered repair steps, and a verification check.",
        rapid:
          "Interaction Mode (Rapid Field Fix): Ultra-concise actionable checklist, immediate commands/parts, minimal prose.",
        deep:
          "Interaction Mode (Deep Forensics): Thorough low-level teardown, competing root-cause hypotheses, probe points, and edge-case risks.",
        mentor:
          "Interaction Mode (Clear Mentor): Explain complex concepts with plain intuition step-by-step while keeping technical fixes exact.",
      };

  let instruction = `${personaBase}\n\n${modeDirectives[mode] || modeDirectives.architect}`;

  if (params.enableWebSearch !== false) {
    instruction += isArabic
      ? "\n\nآلية البحث الحي مفعّلة: عند وجود ثغرات أمنية حديثة (CVEs)، تحديثات برامج ثابتة (Firmware)، إصدارات مكتبات جديدة، أو تنبيهات مصنّعين واقعية، استعن بالبحث الحي للتحقق من أحدث المعطيات الواقعية."
      : "\n\nLive Web Grounding is ACTIVE: verify recent CVEs, firmware advisories, library breaking changes, and real-world incidents via web search when relevant.";
  }

  if (params.customInstructions && params.customInstructions.trim()) {
    instruction += isArabic
      ? `\n\nتوجيهات المستخدم المخصصة (أولوية قصوى):\n${params.customInstructions.trim()}`
      : `\n\nUSER CUSTOM DIRECTIVES (HIGHEST PRIORITY):\n${params.customInstructions.trim()}`;
  }

  const ctx = params.context;
  if (ctx && (ctx.defect || ctx.archeologist || ctx.telemetry || ctx.architect || ctx.scratchpad)) {
    const sections: string[] = [];
    if (ctx.defect) sections.push(`User Defect / Inquiry:\n${ctx.defect}`);
    if (ctx.archeologist) sections.push(`01. Archeologist Blueprint:\n${ctx.archeologist.slice(0, 3500)}`);
    if (ctx.telemetry) sections.push(`02. Telemetry Sentinel Analysis:\n${ctx.telemetry.slice(0, 3500)}`);
    if (ctx.architect) sections.push(`03. Patch Architect Plan:\n${ctx.architect.slice(0, 3500)}`);
    if (ctx.scratchpad && ctx.scratchpad.trim()) {
      sections.push(`User Field Notes / Measurements:\n${ctx.scratchpad.trim().slice(0, 2000)}`);
    }
    instruction += `\n\nCURRENT KERNEL DIAGNOSTIC CONTEXT:\n${sections.join("\n\n")}`;
  }

  return instruction;
}

function extractGroundedSources(chunkOrResponse: any): GroundedSource[] {
  const rawChunks = chunkOrResponse?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(rawChunks)) return [];
  const results: GroundedSource[] = [];
  for (const item of rawChunks) {
    const uri = item?.web?.uri;
    const title = item?.web?.title || uri;
    if (typeof uri === "string" && uri.startsWith("http")) {
      results.push({ uri, title: typeof title === "string" ? title : uri });
    }
  }
  return results;
}

function dedupeSources(sources: GroundedSource[]): GroundedSource[] {
  const seen = new Set<string>();
  const out: GroundedSource[] = [];
  for (const s of sources) {
    if (!seen.has(s.uri)) {
      seen.add(s.uri);
      out.push(s);
    }
  }
  return out.slice(0, 6);
}

function isQuotaOrRateError(error: any): boolean {
  const msg = String(error?.message || error || "");
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("Quota exceeded") ||
    msg.includes("rate limit")
  );
}

function isModelUnavailableError(error: any): boolean {
  const msg = String(error?.message || error || "");
  return (
    msg.includes("404") ||
    msg.includes("NOT_FOUND") ||
    msg.includes("is not found") ||
    msg.includes("not supported for generateContent")
  );
}

function isTransientModelError(error: any): boolean {
  const msg = String(error?.message || error || "");
  return (
    isQuotaOrRateError(error) ||
    isModelUnavailableError(error) ||
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("overloaded") ||
    msg.includes("Service Unavailable") ||
    msg.includes("500") ||
    msg.includes("INTERNAL") ||
    msg.includes("timeout") ||
    msg.includes("Timeout")
  );
}

function isSearchToolUnsupportedError(error: any): boolean {
  const msg = String(error?.message || error || "");
  return (
    msg.includes("googleSearch") ||
    msg.includes("Search") ||
    msg.includes("search") ||
    msg.includes("tool") ||
    msg.includes("Tool") ||
    msg.includes("INVALID_ARGUMENT") ||
    msg.includes("FAILED_PRECONDITION") ||
    msg.includes("not supported") ||
    msg.includes("400")
  );
}

function getCandidateModels(primaryModel?: string): string[] {
  const chosen = cleanModelName(primaryModel);
  const fallbacks = [
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-robotics-er-2-preview",
    "gemini-3.5-flash-lite",
  ];
  return [chosen, ...fallbacks.filter((m) => m !== chosen)];
}

function getSuggestionCandidateModels(): string[] {
  return [
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-3.5-flash-lite",
  ];
}

function formatErrorMessage(error: any, isArabic: boolean): string {
  const msg = String(error?.message || error || "Unknown error");
  if (msg.includes("ByteString") || msg.includes("greater than 255")) {
    return isArabic
      ? "مفتاح API يحتوي على أحرف غير صالحة (مثل أحرف عربية أو رموز غير قياسية). يرجى إدخال مفتاح إنجليزي صحيح أو مسحه لاستخدام المفتاح الافتراضي."
      : "API key contains invalid non-ASCII characters. Please enter a valid ASCII Gemini API key or clear it.";
  }
  if (isQuotaOrRateError(error)) {
    return isArabic
      ? "تم تجاوز الحصة المجانية الحالية للنماذج. يرجى الانتظار قليلاً أو إضافة مفتاح جيميني خاص من الإعدادات."
      : "Current free-tier quota exceeded across available models. Please wait briefly or add a custom Gemini API key in Settings.";
  }
  if (msg.includes("API_KEY_INVALID") || msg.includes("401") || msg.includes("403")) {
    return isArabic
      ? "مفتاح API غير صالح أو يفتقر للصلاحية. تحقق من المفتاح في الإعدادات."
      : "Invalid or unauthorized API key. Please check your key in Settings.";
  }
  return msg;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "2mb" }));

  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      syncStamp: APP_SYNC_STAMP,
      mode: process.env.NODE_ENV || "development",
      cacheEntries: diagnosticCache.size,
    });
  });

  app.post("/api/cache/reset", (_req, res) => {
    diagnosticCache.clear();
    suggestionCache.clear();
    res.json({
      ok: true,
      cleared: true,
      syncStamp: APP_SYNC_STAMP,
      cacheEntries: 0,
    });
  });

  app.get("/api/models", async (req, res) => {
    try {
      const customKey =
        typeof req.headers["x-custom-api-key"] === "string"
          ? req.headers["x-custom-api-key"]
          : typeof req.query.customApiKey === "string"
          ? req.query.customApiKey
          : undefined;
      const resolvedKey = resolveApiKey(customKey);
      if (!resolvedKey) {
        return res.json({ models: [], fallback: true });
      }
      const ai = createGenAIClient(resolvedKey);
      const models = await ai.models.list();
      const availableModels: string[] = [];
      for await (const model of models) {
        if (model.name && model.name.includes("gemini")) {
          availableModels.push(model.name);
        }
      }
      res.json({ models: availableModels });
    } catch (error: any) {
      res.json({ models: [], fallback: true, error: error?.message || "Failed to list models" });
    }
  });

  app.post("/api/verify-custom-key", async (req, res) => {
    try {
      const { apiKey } = req.body;
      if (!apiKey || typeof apiKey !== "string" || !apiKey.trim()) {
        return res.status(400).json({ valid: false, error: "API key is required" });
      }
      if (!isValidAsciiKey(apiKey)) {
        return res.status(400).json({
          valid: false,
          error: "API key must contain valid English/ASCII characters only (no Arabic letters or spaces).",
        });
      }
      const ai = createGenAIClient(apiKey.trim());
      const models = await ai.models.list();
      let count = 0;
      for await (const model of models) {
        if (model.name && model.name.includes("gemini")) {
          count += 1;
        }
      }
      res.json({ valid: count > 0, modelsCount: count });
    } catch (error: any) {
      res.json({ valid: false, error: error.message || "Invalid API key" });
    }
  });

  // Legacy non-streaming chat endpoint (preserved for compatibility)
  app.post("/api/chat", async (req, res) => {
    const isArabic = req.body?.lang === "ar";
    try {
      const { messages, context, lang, customApiKey, personaMode, customInstructions, enableWebSearch } = req.body;
      const ai = createGenAIClient(resolveApiKey(customApiKey));
      const cleanModel = cleanModelName(context?.modelUsed);

      const systemInstruction = buildAssistantSystemInstruction({
        lang: lang === "ar" ? "ar" : "en",
        personaMode,
        customInstructions,
        enableWebSearch,
        context,
      });

      let response: any = null;
      let lastError: any = null;
      const attemptSearchModes = enableWebSearch !== false ? [true, false] : [false];
      for (const candidate of getCandidateModels(cleanModel)) {
        let candidateSucceeded = false;
        for (const useSearch of attemptSearchModes) {
          try {
            response = await ai.models.generateContent({
              model: candidate,
              contents: messages,
              config: buildModelConfig(candidate, {
                systemInstruction,
                temperature: 0.45,
                enableWebSearch: useSearch,
              }),
            });
            lastError = null;
            candidateSucceeded = true;
            break;
          } catch (err: any) {
            lastError = err;
            if (useSearch && (isSearchToolUnsupportedError(err) || isTransientModelError(err))) {
              continue;
            }
            if (isTransientModelError(err)) {
              break;
            }
            throw err;
          }
        }
        if (candidateSucceeded) break;
      }
      if (!response && lastError) throw lastError;

      const sources = dedupeSources(extractGroundedSources(response));
      res.json({ text: response?.text || "", sources });
    } catch (error: any) {
      if (isQuotaOrRateError(error)) {
        console.warn("Chat quota reached across fallback models.");
        return res.status(429).json({ error: formatErrorMessage(error, isArabic) });
      }
      console.error("Chat error:", error?.message || error);
      res.status(500).json({ error: formatErrorMessage(error, isArabic) });
    }
  });

  // Live SSE Streaming Smart Assistant Endpoint
  app.post("/api/chat/stream", async (req, res) => {
    const isArabic = req.body?.lang === "ar";

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    let closed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    // Send immediate SSE comment frame to open stream on proxies/browsers
    res.write(": stream-open\n\n");

    try {
      const {
        messages,
        context,
        lang,
        customApiKey,
        personaMode,
        customInstructions,
        enableWebSearch = true,
      } = req.body;

      const ai = createGenAIClient(resolveApiKey(customApiKey));
      const cleanModel = cleanModelName(context?.modelUsed);

      const systemInstruction = buildAssistantSystemInstruction({
        lang: lang === "ar" ? "ar" : "en",
        personaMode,
        customInstructions,
        enableWebSearch,
        context,
      });

      const collectedSources: GroundedSource[] = [];
      let emittedText = false;
      let lastError: any = null;

      for (const candidate of getCandidateModels(cleanModel)) {
        if (closed) break;
        const attemptSearchModes = enableWebSearch !== false ? [true, false] : [false];
        let candidateSucceeded = false;

        for (const useSearch of attemptSearchModes) {
          if (closed) break;
          try {
            const stream = await ai.models.generateContentStream({
              model: candidate,
              contents: messages,
              config: buildModelConfig(candidate, {
                systemInstruction,
                temperature: 0.45,
                enableWebSearch: useSearch,
              }),
            });

            for await (const chunk of stream) {
              if (closed) break;

              const chunkSources = extractGroundedSources(chunk);
              if (chunkSources.length > 0) {
                collectedSources.push(...chunkSources);
              }

              if (chunk.text) {
                emittedText = true;
                writeEvent({ type: "chunk", text: chunk.text });
              }
            }

            lastError = null;
            candidateSucceeded = true;
            break;
          } catch (err: any) {
            lastError = err;
            if (useSearch && !emittedText && (isSearchToolUnsupportedError(err) || isTransientModelError(err))) {
              continue;
            }
            if (!emittedText && isTransientModelError(err)) {
              break;
            }
            throw err;
          }
        }
        if (candidateSucceeded) break;
      }

      if (lastError && !emittedText) {
        throw lastError;
      }

      if (!closed) {
        const uniqueSources = dedupeSources(collectedSources);
        if (uniqueSources.length > 0) {
          writeEvent({ type: "sources", sources: uniqueSources });
        }
        if (!emittedText) {
          writeEvent({
            type: "chunk",
            text: isArabic
              ? "لم يتم إرجاع نص من النموذج. حاول إعادة صياغة السؤال."
              : "No text was returned by the model. Please try rephrasing.",
          });
        }
        writeEvent({ type: "done" });
        res.end();
      }
    } catch (error: any) {
      if (isQuotaOrRateError(error)) {
        console.warn("Chat stream quota reached across available models.");
      } else {
        console.error("Chat stream error:", error?.message || error);
      }
      if (!closed && !res.writableEnded) {
        writeEvent({ type: "error", error: formatErrorMessage(error, isArabic) });
        res.end();
      }
    }
  });

  // Context + Real-World Dynamic Suggestions Endpoint
  app.post("/api/chat/suggestions", async (req, res) => {
    const isArabic = req.body?.lang === "ar";
    try {
      const {
        messages = [],
        context = {},
        lang,
        customApiKey,
        force = false,
        enableWebSearch = true,
      } = req.body;
      const resolvedKey = resolveApiKey(customApiKey);
      const ai = createGenAIClient(resolvedKey);
      const searchEnabled = enableWebSearch !== false;

      const defectStr = String(context?.defect || "").trim().slice(0, 600);
      const archStr = String(context?.archeologist || "").trim().slice(0, 900);
      const telStr = String(context?.telemetry || "").trim().slice(0, 900);
      const patchStr = String(context?.architect || "").trim().slice(0, 900);
      const notesStr = String(context?.scratchpad || "").trim().slice(0, 500);

      const safeMsgs = Array.isArray(messages) ? messages : [];
      const recentDialogue = safeMsgs
        .slice(-6)
        .map((m: any) => `${m.role === "user" ? "User" : "Assistant"}: ${String(m.parts?.[0]?.text || "").slice(0, 600)}`)
        .join("\n");

      const userSubstance = safeMsgs
        .filter((m: any) => m.role === "user")
        .map((m: any) => String(m.parts?.[0]?.text || ""))
        .join(" ")
        .replace(/\b(hi|hello|hey|yo|salam|marhaba|thanks|ok|okay)\b/gi, "")
        .replace(/(أهلا|اهلا|مرحبا|مرحباً|السلام عليكم|هلا|حياك|شكراً|شكرا|تمام|طيب)/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, "")
        .trim();

      const hasTopic =
        Boolean(defectStr) ||
        Boolean(archStr) ||
        Boolean(telStr) ||
        Boolean(patchStr) ||
        Boolean(notesStr) ||
        userSubstance.length >= 6;

      const suggestionCacheKey = `${lang || "ar"}|${searchEnabled ? "web1" : "web0"}|${hasTopic ? "topic" : "greet"}|${defectStr.slice(0, 100)}|${telStr.slice(0, 60)}|${patchStr.slice(0, 60)}|${notesStr.slice(0, 60)}|${recentDialogue.slice(-180)}|${resolvedKey?.slice(-6) || "env"}`;
      if (!force) {
        const cached = suggestionCache.get(suggestionCacheKey);
        if (cached && Date.now() - cached.ts < 30000) {
          return res.json(cached.payload);
        }
      }

      const nowDate = new Date().toISOString().slice(0, 10);

      const prompt = isArabic
        ? !hasTopic
          ? `تاريخ اليوم: ${nowDate}.
أنت محرك الاقتراحات المرجعي لمنصة «نواة تقارير الإصلاح» (Meta Repair Kernel) — منصة تشخيص أعطال البرمجيات، الخوادم، الأنظمة المدمجة، والعتاد الإلكتروني.
المستخدم فتح الجلسة أو ألقى تحية فقط دون طرح عطل تقني بعد:
${recentDialogue || "بداية الجلسة."}

المطلوب بدقة:
1. اجعل "worldBrief" نصاً فارغاً "" تماماً.
2. أنشئ 4 اقتراحات بداية تقنية احترافية وقابلة للنقر الفوري (4 إلى 8 كلمات لكل اقتراح)، تغطي مجالات عملية واضحة (مثل: أعطال Linux/Kernel، بطء أو انهيار Docker/قواعد البيانات، أعطال إمداد الطاقة أو UART في العتاد/المتحكمات، وفحص ثغرة CVE أو شهادات TLS). لا تكتب أسئلة عامة مثل "بسّط الشرح" أو مواضيع خارج التقنية والهندسة.
3. أرجع JSON صالحاً فقط:
{
  "worldBrief": "",
  "suggestions": [
    "اقتراح تقني 1",
    "اقتراح تقني 2",
    "اقتراح تقني 3",
    "اقتراح تقني 4"
  ]
}`
          : `تاريخ اليوم: ${nowDate}.
أنت كبير مهندسي الاعتمادية والتشخيص الجنائي (Staff Forensics & SRE Lead) لمنصة «نواة تقارير الإصلاح».
حلل كامل السياق التقني التالي بدقة متناهية:

- وصف العطل: ${defectStr || "غير محدد (يُستنتج من النقاش)"}
- 01 المستكشف الهندسي: ${archStr || "غير متوفر"}
- 02 راصد القياسات (الجذر): ${telStr || "غير متوفر"}
- 03 مهندس الإصلاح (الخطة): ${patchStr || "غير متوفر"}
- ملاحظات المستخدم الميدانية: ${notesStr || "لا توجد"}
- آخر النقاش:
${recentDialogue || "لا يوجد نقاش بعد."}

القواعد الصارمة للاحترافية والدقة:
1. لخّص في "worldBrief" جملة واحدة دقيقة ومكثفة فقط (بحد أقصى 24 كلمة): ${
              searchEnabled
                ? "استعن ببحث الويب للتحقق من أحدث تنبيه واقعي أو CVE أو إصدار أو خطأ معروف مرتبط مباشرة بالتقنية المذكورة، أو صف نقطة الخطر الحرجة بدقة."
                : "صف أولوية الفحص أو المخاطرة الجذرية المباشرة بناءً على السياق الموجود فقط دون اختلاق أخبار خارجية."
            }
2. أنشئ 4 اقتراحات متابعة هندسية دقيقة ومحددة بالأسماء/المكونات/الأوامر من السياق أعلاه، لا تكرر ما تمت الإجابة عنه في النقاش، وتغطي المحاور الأربعة بالترتيب:
   - الاقتراح 1 (فحص تشخيصي دقيق): أمر طرفية أو نقطة قياس/فحص محددة لعزل العطل.
   - الاقتراح 2 (تحقق إصدارات/ثغرات): فحص التوافق، التحديثات، أو الأعطال المعروفة للنسخة/القطعة.
   - الاقتراح 3 (إدارة المخاطر والتراجع): فحص الآثار الجانبية أو خطة التراجع الآمن قبل التطبيق.
   - الاقتراح 4 (التحقق والبديل): اختبار التأكد من زوال العطل أو خطة بديلة موثوقة.
3. كل اقتراح من 4 إلى 8 كلمات، مباشر، عملي، وخالٍ تماماً من المقدمات والرموز الغريبة.
4. أرجع JSON صالحاً فقط دون أي نص قبله أو بعده:
{
  "worldBrief": "",
  "suggestions": [
    "اقتراح 1",
    "اقتراح 2",
    "اقتراح 3",
    "اقتراح 4"
  ]
}`
        : !hasTopic
        ? `Today's date: ${nowDate}.
You are the prompt architect for Meta Repair Kernel (systems, software, server, and hardware forensics workstation).
The user only greeted or started an empty session with no technical fault yet:
${recentDialogue || "Session start."}

Requirements:
1. Set "worldBrief" strictly to "".
2. Provide 4 concrete, domain-diverse diagnostic starter prompts (4-8 words each) covering Linux kernel/service crashes, container/DB latency, embedded/hardware power or bus faults, and TLS/CVE audits. Never output meta prompts like "Simplify explanation".
3. Return ONLY valid JSON:
{
  "worldBrief": "",
  "suggestions": [
    "Starter 1",
    "Starter 2",
    "Starter 3",
    "Starter 4"
  ]
}`
        : `Today's date: ${nowDate}.
You are the Staff Forensics & SRE Lead for Meta Repair Kernel.
Analyze the full engineering context below:

- Symptom / Defect: ${defectStr || "Inferred from dialogue"}
- 01 Archeologist Blueprint: ${archStr || "N/A"}
- 02 Telemetry Root Cause: ${telStr || "N/A"}
- 03 Patch Architect Plan: ${patchStr || "N/A"}
- Field Scratchpad Notes: ${notesStr || "None"}
- Recent Dialogue:
${recentDialogue || "None yet."}

Strict precision rules:
1. Set "worldBrief" to ONE sharp, high-signal sentence (max 24 words): ${
            searchEnabled
              ? "Use web search to surface a relevant current advisory, CVE, firmware/release note, or critical operational risk tied directly to the active tech stack."
              : "Summarize the primary root-cause verification priority from the diagnostic context only (do not invent external news)."
          }
2. Provide 4 razor-sharp, non-redundant follow-up prompts (4-8 words each) referencing specific components, commands, or failure modes in the context, covering:
   - Prompt 1: Exact diagnostic CLI probe, log filter, or hardware test point.
   - Prompt 2: Real-world version regression, firmware errata, or security advisory check.
   - Prompt 3: Rollback guardrail, safety limit, or side-effect check before patching.
   - Prompt 4: Post-fix verification metric or reliable secondary workaround.
3. Return ONLY valid JSON:
{
  "worldBrief": "",
  "suggestions": [
    "Follow-up 1",
    "Follow-up 2",
    "Follow-up 3",
    "Follow-up 4"
  ]
}`;

      const suggestionCandidates = getSuggestionCandidateModels();
      const searchPasses = searchEnabled && hasTopic ? [true, false] : [false];

      let response: any = null;
      let lastError: any = null;
      for (const useSearch of searchPasses) {
        let passSucceeded = false;
        for (const candidate of suggestionCandidates) {
          try {
            response = await withTimeout(
              ai.models.generateContent({
                model: candidate,
                contents: prompt,
                config: buildModelConfig(candidate, {
                  temperature: 0.25,
                  maxOutputTokens: 700,
                  thinkingBudget: 0,
                  enableWebSearch: useSearch,
                  responseMimeType: useSearch ? undefined : "application/json",
                }),
              }),
              useSearch ? 8500 : 5500,
              `Suggestions timeout (${candidate})`
            );
            lastError = null;
            passSucceeded = true;
            break;
          } catch (err: any) {
            lastError = err;
            const errMsg = String(err?.message || "");
            if (
              errMsg.includes("Suggestions timeout") ||
              (useSearch && isSearchToolUnsupportedError(err)) ||
              isTransientModelError(err)
            ) {
              continue;
            }
            throw err;
          }
        }
        if (passSucceeded) break;
      }

      if (!response && lastError) {
        if (isQuotaOrRateError(lastError)) {
          return res.json({ suggestions: [], worldBrief: "", sources: [], quotaLimited: true });
        }
        throw lastError;
      }

      const rawText = (response?.text || "").trim();
      const sources = dedupeSources(extractGroundedSources(response));

      let worldBrief = "";
      let suggestions: string[] = [];

      const cleanedRaw = rawText
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();

      const normalizeSuggestion = (s: string) =>
        s
          .replace(/^[-*•\d.)\s"]+/, "")
          .replace(/["]+$/, "")
          .trim();

      const isSafeSuggestion = (s: string) =>
        s.length >= 4 &&
        s.length <= 110 &&
        !s.includes("```") &&
        !s.includes("worldBrief") &&
        !s.includes("suggestions") &&
        !/[{}\[\]"]/.test(s) &&
        !s.endsWith(":");

      const jsonMatch = cleanedRaw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (typeof parsed.worldBrief === "string") {
            worldBrief = parsed.worldBrief.trim();
          }
          if (Array.isArray(parsed.suggestions)) {
            suggestions = parsed.suggestions
              .filter((s: unknown): s is string => typeof s === "string")
              .map((s: string) => normalizeSuggestion(s))
              .filter(isSafeSuggestion)
              .slice(0, 4);
          }
        } catch {
          // Fall through to structured array/line extraction
        }
      }

      if (suggestions.length === 0 && cleanedRaw) {
        const arrMatch = cleanedRaw.match(/"suggestions"\s*:\s*\[([\s\S]*)/);
        if (arrMatch) {
          const quoted = Array.from(arrMatch[1].matchAll(/"([^"\n]{4,110})"/g))
            .map((m) => normalizeSuggestion(m[1]))
            .filter(isSafeSuggestion);
          suggestions = quoted.slice(0, 4);
        } else if (!cleanedRaw.includes("{") && !cleanedRaw.includes("\"worldBrief\"")) {
          suggestions = cleanedRaw
            .split(/\r?\n/)
            .map((line: string) => normalizeSuggestion(line))
            .filter(isSafeSuggestion)
            .slice(0, 4);
        }
      }

      if (!hasTopic) {
        worldBrief = "";
      }

      const payload = { suggestions, worldBrief, sources };
      if (suggestions.length > 0) {
        suggestionCache.set(suggestionCacheKey, { payload, ts: Date.now() });
      }
      res.json(payload);
    } catch (error: any) {
      if (isQuotaOrRateError(error)) {
        return res.json({ suggestions: [], worldBrief: "", sources: [], quotaLimited: true });
      }
      console.warn("Suggestions skipped:", error?.message || error);
      res.status(200).json({ error: formatErrorMessage(error, isArabic), suggestions: [], quotaLimited: false });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".webmanifest")) {
            res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          } else if (
            filePath.endsWith("sw.js") ||
            filePath.endsWith("registerSW.js") ||
            filePath.endsWith("dev-sw.js")
          ) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
            res.setHeader("Service-Worker-Allowed", "/");
          } else if (filePath.endsWith("index.html")) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else {
            res.setHeader("Cache-Control", "no-cache, must-revalidate");
          }
        },
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Attach WebSocket Server
  const wss = new WebSocketServer({ server, path: "/ws/diagnose" });

  wss.on("connection", (ws: WebSocket) => {
    let wsAborted = false;
    ws.on("close", () => {
      wsAborted = true;
    });

    ws.on("message", async (message: Buffer) => {
      let reqLang: "ar" | "en" = "ar";
      wsAborted = false;
      try {
        const data = JSON.parse(message.toString());

        if (data.type === "diagnose_request") {
          const defect = typeof data.defect === "string" ? data.defect : "";
          const configStr = data.config || {};
          const lang = data.lang === "ar" ? "ar" : "en";
          reqLang = lang;

          if (!defect.trim()) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: "error",
                  message:
                    lang === "ar"
                      ? "يرجى إدخال وصف العطل أولاً."
                      : "Please enter a defect description first.",
                })
              );
            }
            return;
          }

          const langDirective =
            lang === "ar"
              ? " Respond entirely in clear, structured technical Arabic (العربية) while keeping exact CLI commands, register names, and code identifiers intact."
              : "";
          const aiModel = cleanModelName(configStr.model);
          const temperature = configStr.temperature !== undefined ? configStr.temperature : 0.3;
          const maxTokens = configStr.maxTokens || 2048;
          const enableWebSearch = data.enableWebSearch !== false;

          // --- Simulated Redis Caching Layer ---
          const cacheKey =
            defect.trim().toLowerCase() +
            "-" +
            aiModel +
            "-" +
            temperature +
            "-" +
            maxTokens +
            "-" +
            lang +
            "-" +
            (enableWebSearch ? "web1" : "web0") +
            "-" +
            (configStr.archeologistInstructions || "") +
            "-" +
            (configStr.telemetryInstructions || "") +
            "-" +
            (configStr.architectInstructions || "");
          if (diagnosticCache.has(cacheKey)) {
            const cachedResponse = diagnosticCache.get(cacheKey) || [];

            for (const step of cachedResponse) {
              if (wsAborted || ws.readyState !== WebSocket.OPEN) return;
              ws.send(JSON.stringify(step));
              await new Promise((r) => setTimeout(r, 35));
            }
            if (!wsAborted && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "done", cached: true }));
            }
            return;
          }

          const eventsToCache: any[] = [];
          const emitAndCache = (event: any) => {
            if (wsAborted) return;
            eventsToCache.push(event);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify(event));
            }
          };

          const ai = createGenAIClient(resolveApiKey(data.customApiKey));

          const streamStageWithFallback = async (
            agent: "archeologist" | "telemetry" | "architect",
            contents: string,
            systemInstruction: string
          ): Promise<string> => {
            let fullText = "";
            let lastErr: any = null;
            const searchModes = enableWebSearch ? [true, false] : [false];
            for (const candidate of getCandidateModels(aiModel)) {
              if (wsAborted || ws.readyState !== WebSocket.OPEN) return fullText;
              let stageSucceeded = false;
              for (const useSearch of searchModes) {
                if (wsAborted || ws.readyState !== WebSocket.OPEN) return fullText;
                let stageText = "";
                try {
                  const resp = await ai.models.generateContentStream({
                    model: candidate,
                    contents,
                    config: buildModelConfig(candidate, {
                      systemInstruction,
                      temperature,
                      maxOutputTokens: maxTokens,
                      enableWebSearch: useSearch,
                    }),
                  });
                  for await (const chunk of resp) {
                    if (wsAborted || ws.readyState !== WebSocket.OPEN) return stageText;
                    if (chunk.text) {
                      stageText += chunk.text;
                      emitAndCache({ agent, type: "chunk", text: chunk.text });
                    }
                  }
                  fullText = stageText;
                  lastErr = null;
                  stageSucceeded = true;
                  break;
                } catch (err: any) {
                  lastErr = err;
                  if (useSearch && !stageText && (isSearchToolUnsupportedError(err) || isTransientModelError(err))) {
                    continue;
                  }
                  if (!stageText && isTransientModelError(err)) {
                    break;
                  }
                  throw err;
                }
              }
              if (stageSucceeded) break;
            }
            if (lastErr && !fullText && !wsAborted) throw lastErr;
            return fullText;
          };

          // Agent 1: The Archeologist
          const startTimeArch = Date.now();
          emitAndCache({ agent: "archeologist", status: "started" });
          const archText = await streamStageWithFallback(
            "archeologist",
            defect,
            (configStr.archeologistInstructions ||
              "You are the Archeologist. Your job is to define the factory original state of the described system and component based on the user's defect description. Provide a detailed, low-level technical teardown of how it is supposed to function normally.") +
              langDirective
          );
          if (wsAborted || ws.readyState !== WebSocket.OPEN) return;
          const timeArch = Date.now() - startTimeArch;
          emitAndCache({ agent: "archeologist", status: "completed", timeMs: timeArch, score: 98 });

          // Agent 2: The Telemetry Sentinel
          const startTimeTel = Date.now();
          emitAndCache({ agent: "telemetry", status: "started" });
          const telemetryText = await streamStageWithFallback(
            "telemetry",
            `User Defect: ${defect}\n\nArcheologist Blueprint: ${archText}`,
            (configStr.telemetryInstructions ||
              "You are the Telemetry Sentinel. Analyze the short circuits, misalignments, or software bugs based on the factory blueprint provided. Be analytical and precise, finding the root cause of the defect. Output your analysis clearly.") +
              langDirective
          );
          if (wsAborted || ws.readyState !== WebSocket.OPEN) return;
          const timeTel = Date.now() - startTimeTel;
          emitAndCache({ agent: "telemetry", status: "completed", timeMs: timeTel, score: 92 });

          // Agent 3: Patch Architect
          const startTimeArchit = Date.now();
          emitAndCache({ agent: "architect", status: "started" });
          await streamStageWithFallback(
            "architect",
            `User Defect: ${defect}\n\nArcheologist Blueprint: ${archText}\n\nTelemetry Logs: ${telemetryText}`,
            (configStr.architectInstructions ||
              "You are the Patch Architect. Provide the exact repair steps, components to replace, and architecture modifications required to fix the system.") +
              langDirective
          );
          if (wsAborted || ws.readyState !== WebSocket.OPEN) return;
          const timeArchit = Date.now() - startTimeArchit;
          emitAndCache({ agent: "architect", status: "completed", timeMs: timeArchit, score: 95 });

          diagnosticCache.set(cacheKey, eventsToCache);

          if (!wsAborted && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "done" }));
          }
        }
      } catch (error: any) {
        if (wsAborted) return;
        if (isQuotaOrRateError(error)) {
          console.warn("WebSocket diagnose quota reached across available models.");
        } else {
          console.error("Error in websocket processing:", error?.message || error);
        }
        if (ws.readyState === WebSocket.OPEN) {
          let errorMessage = formatErrorMessage(error, reqLang === "ar");
          if (String(error?.message || "").includes("Cannot parse JSON")) {
            errorMessage =
              reqLang === "ar"
                ? "تعذر قراءة صيغة الاستجابة من نواة التشخيص."
                : "Received an invalid response format from the diagnostic core.";
          }
          ws.send(JSON.stringify({ type: "error", message: errorMessage }));
        }
      }
    });
  });
}

startServer();
