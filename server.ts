import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";

// In-memory cache to simulate Redis caching as requested
const diagnosticCache = new Map<string, any[]>();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  app.get("/api/models", async (req, res) => {
      try {
          const ai = new GoogleGenAI({
              apiKey: process.env.GEMINI_API_KEY,
              httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
          });
          const models = await ai.models.list();
          const availableModels: string[] = [];
          for await (const model of models) {
              if (model.name && model.name.includes("gemini")) {
                  availableModels.push(model.name);
              }
          }
          res.json({ models: availableModels });
      } catch (error: any) {
          res.status(500).json({ error: error.message });
      }
  });

  app.post("/api/chat", async (req, res) => {
      try {
          const { messages, context, lang } = req.body;
          const isArabic = lang === 'ar';
          const ai = new GoogleGenAI({
              apiKey: process.env.GEMINI_API_KEY,
              httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
          });
          
          let systemInstruction = isArabic
              ? "أنت المساعد التشخيصي الذكي لمنصة نواة تقارير الإصلاح (Meta Repair Kernel). أجب دائماً باللغة العربية الواضحة والمهنية عن أسئلة المستخدم حول جلسة التشخيص الحالية، واقترح استراتيجيات الإصلاح، واشرح المفاهيم التقنية ببساطة ودقة مع الحفاظ على دقة الأوامر التقنية وأكواد البرمجة."
              : "You are the Meta Repair Kernel Smart Assistant. You answer user questions about current diagnostic sessions, suggest repair strategies, and explain technical concepts in simple terms.";
          
          if (context && context.defect) {
              systemInstruction += `\n\nCURRENT DIAGNOSTIC CONTEXT:\nUser Defect: ${context.defect}\nArcheologist Blueprint: ${context.archeologist}\nTelemetry Logs: ${context.telemetry}\nArchitect Recommendation: ${context.architect}`;
          }

          const cleanModel = (context?.modelUsed || "gemini-3-flash-preview").replace(/^models\//, "");

          const response = await ai.models.generateContent({
              model: cleanModel,
              contents: messages,
              config: {
                  systemInstruction: systemInstruction,
                  temperature: 0.5,
              }
          });

          res.json({ text: response.text });
      } catch (error: any) {
          console.error("Chat error:", error);
          let errorMessage = error.message;
          if (errorMessage.includes("429") || errorMessage.includes("Quota exceeded") || errorMessage.includes("RESOURCE_EXHAUSTED")) {
              errorMessage = req.body?.lang === 'ar'
                  ? "تم تجاوز حد الطلبات المؤقت. يرجى المحاولة مرة أخرى بعد بضع ثوانٍ."
                  : "API Rate Limit Exceeded. Please try again in a few seconds. The Meta Repair Kernel is experiencing high diagnostic load.";
          }
          res.status(500).json({ error: errorMessage });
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
    const distPath = path.join(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Attach WebSocket Server
  const wss = new WebSocketServer({ server, path: '/ws/diagnose' });

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', async (message: Buffer) => {
        try {
            const data = JSON.parse(message.toString());
            
            if (data.type === 'diagnose_request') {
                const defect = data.defect;
                const configStr = data.config || {};
                const lang = data.lang === 'ar' ? 'ar' : 'en';
                const langDirective = lang === 'ar'
                    ? " Respond entirely in clear, structured technical Arabic (العربية) while keeping exact CLI commands, register names, and code identifiers intact."
                    : "";
                const aiModel = (configStr.model || "gemini-3-flash-preview").replace(/^models\//, "");
                const temperature = configStr.temperature !== undefined ? configStr.temperature : 0.3;
                const maxTokens = configStr.maxTokens || 2048;
                
                // --- Simulated Redis Caching Layer ---
                const cacheKey = defect.trim().toLowerCase() + "-" + aiModel + "-" + temperature + "-" + maxTokens + "-" + lang;
                if (diagnosticCache.has(cacheKey)) {
                    const cachedResponse = diagnosticCache.get(cacheKey);
                    
                    for (const step of cachedResponse) {
                        ws.send(JSON.stringify(step));
                        await new Promise(r => setTimeout(r, 50)); 
                    }
                    ws.send(JSON.stringify({ type: 'done', cached: true }));
                    return;
                }

                const eventsToCache: any[] = [];
                const emitAndCache = (event: any) => {
                    eventsToCache.push(event);
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify(event));
                    }
                };

                const ai = new GoogleGenAI({
                    apiKey: process.env.GEMINI_API_KEY,
                    httpOptions: {
                      headers: {
                        'User-Agent': 'aistudio-build',
                      }
                    }
                });

                // Agent 1: The Archeologist
                const startTimeArch = Date.now();
                emitAndCache({ agent: 'archeologist', status: 'started' });
                const archResponse = await ai.models.generateContentStream({
                    model: aiModel,
                    contents: defect,
                    config: {
                        systemInstruction: (configStr.archeologistInstructions || "You are the Archeologist. Your job is to define the factory original state of the described system and component based on the user's defect description. Provide a detailed, low-level technical teardown of how it is supposed to function normally.") + langDirective,
                        temperature: temperature,
                        maxOutputTokens: maxTokens,
                    }
                });
                
                let archText = "";
                for await (const chunk of archResponse) {
                    if (chunk.text && ws.readyState === WebSocket.OPEN) {
                        archText += chunk.text;
                        emitAndCache({ agent: 'archeologist', type: 'chunk', text: chunk.text });
                    }
                }
                const timeArch = Date.now() - startTimeArch;
                emitAndCache({ agent: 'archeologist', status: 'completed', timeMs: timeArch, score: 98 });
                
                // Agent 2: The Telemetry Sentinel
                const startTimeTel = Date.now();
                emitAndCache({ agent: 'telemetry', status: 'started' });
                const telemetryResponse = await ai.models.generateContentStream({
                    model: aiModel,
                    contents: `User Defect: ${defect}\n\nArcheologist Blueprint: ${archText}`,
                    config: {
                        systemInstruction: (configStr.telemetryInstructions || "You are the Telemetry Sentinel. Analyze the short circuits, misalignments, or software bugs based on the factory blueprint provided. Be analytical and precise, finding the root cause of the defect. Output your analysis clearly.") + langDirective,
                        temperature: temperature,
                        maxOutputTokens: maxTokens,
                    }
                });

                let telemetryText = "";
                for await (const chunk of telemetryResponse) {
                    if (chunk.text && ws.readyState === WebSocket.OPEN) {
                        telemetryText += chunk.text;
                        emitAndCache({ agent: 'telemetry', type: 'chunk', text: chunk.text });
                    }
                }
                const timeTel = Date.now() - startTimeTel;
                emitAndCache({ agent: 'telemetry', status: 'completed', timeMs: timeTel, score: 92 });

                // Agent 3: Patch Architect
                const startTimeArchit = Date.now();
                emitAndCache({ agent: 'architect', status: 'started' });
                const patchResponse = await ai.models.generateContentStream({
                    model: aiModel,
                    contents: `User Defect: ${defect}\n\nArcheologist Blueprint: ${archText}\n\nTelemetry Logs: ${telemetryText}`,
                    config: {
                        systemInstruction: (configStr.architectInstructions || "You are the Patch Architect. Provide the exact repair steps, components to replace, and architecture modifications required to fix the system.") + langDirective,
                        temperature: temperature,
                        maxOutputTokens: maxTokens,
                    }
                });

                for await (const chunk of patchResponse) {
                    if (chunk.text && ws.readyState === WebSocket.OPEN) {
                        emitAndCache({ agent: 'architect', type: 'chunk', text: chunk.text });
                    }
                }
                const timeArchit = Date.now() - startTimeArchit;
                emitAndCache({ agent: 'architect', status: 'completed', timeMs: timeArchit, score: 95 });
                
                // Store in mock cache
                diagnosticCache.set(cacheKey, eventsToCache);

                if (ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: 'done' }));
                }
            }
        } catch (error: any) {
            console.error("Error in websocket processing:", error);
            if (ws.readyState === WebSocket.OPEN) {
                let errorMessage = error.message;
                
                if (errorMessage.includes("429") || errorMessage.includes("Quota exceeded") || errorMessage.includes("RESOURCE_EXHAUSTED")) {
                    errorMessage = "API Rate Limit Exceeded. Please try again in a few seconds. The Meta Repair Kernel is experiencing high diagnostic load.";
                } else if (errorMessage.includes("Cannot parse JSON")) {
                    errorMessage = "Received an invalid response format from the diagnostic core.";
                }

                ws.send(JSON.stringify({ type: 'error', message: errorMessage }));
            }
        }
    });
  });
}

startServer();
