import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const OCR_SYSTEM_INSTRUCTION = `You are a precision OCR engine built to match or exceed the accuracy of desktop OCR utilities (such as PixPin / PaddleOCR) on screenshots, PDFs, articles, UI text, and mixed Chinese/English documents.

Rules:
1. Transcribe EVERY visible character in the image with 100% fidelity. Never hallucinate, paraphrase, summarize, translate, or add commentary.
2. Output strictly valid JSON matching the schema with fields:
   - hasText (boolean): false if there is no legible text in the image, otherwise true.
   - detectedLanguage (string): brief human-readable label such as "中文", "English", "中英混排", "日文", or "无文字".
   - rawText (string): Exact transcription preserving every visual line break as it appears in the image.
   - mergedText (string): Smartly refitted transcription for articles and PDFs. Merge artificial soft line wraps caused by column width into continuous paragraphs while strictly preserving real paragraph breaks, headings, bullet/numbered list items, and intentional blank lines. When joining two Chinese/CJK lines, join directly without inserting spaces. When joining two English lines, join with a single space (and repair end-of-line hyphenation like "algo-\nrithm" into "algorithm"). Keep punctuation exact.
3. If hasText is false, return empty strings for rawText and mergedText.`;

interface OcrModelOutput {
  hasText: boolean;
  detectedLanguage: string;
  rawText: string;
  mergedText: string;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getHttpStatus(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null) {
    const record = err as Record<string, unknown>;
    if (typeof record.status === "number") return record.status;
    if (typeof record.code === "number") return record.code;
  }
  return undefined;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

const PRIMARY_MODEL = "gemini-4-hydrogen";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";
const PRIMARY_COOLDOWN_MS = 60_000;
let primaryCooldownUntil = 0;

function isTransientUpstreamError(err: unknown): boolean {
  const status = getHttpStatus(err);
  if (status === 429 || status === 500 || status === 503 || status === 504) {
    return true;
  }
  const msg = getErrorMessage(err);
  return msg.includes("UNAVAILABLE") || msg.includes("high demand") || msg.includes("overloaded");
}

async function callOcrModel(
  ai: GoogleGenAI,
  model: string,
  imageBase64: string,
  mimeType: string
): Promise<OcrModelOutput> {
  const config: Record<string, unknown> = {
    systemInstruction: OCR_SYSTEM_INSTRUCTION,
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        hasText: {
          type: Type.BOOLEAN,
          description: "Whether the image contains legible text.",
        },
        detectedLanguage: {
          type: Type.STRING,
          description: "Short Chinese label of detected language, e.g. 中英混排, 中文, English.",
        },
        rawText: {
          type: Type.STRING,
          description: "Exact text preserving original visual line breaks.",
        },
        mergedText: {
          type: Type.STRING,
          description: "Text with soft PDF/article line breaks smartly merged into paragraphs.",
        },
      },
      required: ["hasText", "detectedLanguage", "rawText", "mergedText"],
    },
  };

  if (model === PRIMARY_MODEL) {
    config.thinkingConfig = {
      thinkingLevel: ThinkingLevel.LOW,
    };
  }

  const response = await ai.models.generateContent({
    model,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: imageBase64,
          },
        },
        {
          text: "Extract all visible text from this cropped image accurately. Return rawText (preserving visual line breaks) and mergedText (smartly merging wrapped article/PDF lines into natural paragraphs).",
        },
      ],
    },
    config,
  });

  const rawJson = (response.text ?? "").trim();
  if (!rawJson) {
    throw new Error("OCR 引擎返回为空，请重试。");
  }

  const parsed = JSON.parse(rawJson) as Partial<OcrModelOutput>;
  return {
    hasText: Boolean(parsed.hasText),
    detectedLanguage:
      typeof parsed.detectedLanguage === "string" && parsed.detectedLanguage.trim()
        ? parsed.detectedLanguage.trim()
        : "未知",
    rawText: typeof parsed.rawText === "string" ? parsed.rawText : "",
    mergedText: typeof parsed.mergedText === "string" ? parsed.mergedText : "",
  };
}

async function runOcrWithRetry(
  ai: GoogleGenAI,
  imageBase64: string,
  mimeType: string
): Promise<OcrModelOutput> {
  const now = Date.now();
  const candidates =
    now < primaryCooldownUntil
      ? [FALLBACK_MODEL]
      : [PRIMARY_MODEL, FALLBACK_MODEL];

  let lastError: unknown = null;

  for (const model of candidates) {
    const maxAttempts = model === PRIMARY_MODEL ? 1 : 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await callOcrModel(ai, model, imageBase64, mimeType);
      } catch (err) {
        lastError = err;
        const transient = isTransientUpstreamError(err);
        if (model === PRIMARY_MODEL && transient) {
          primaryCooldownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
          console.warn(
            `[OCR] ${PRIMARY_MODEL} transiently unavailable, switching to ${FALLBACK_MODEL}`
          );
          break;
        }
        if (attempt + 1 < maxAttempts && transient) {
          await sleep(400 * Math.pow(2, attempt));
          continue;
        }
        if (!transient) {
          throw err;
        }
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post("/api/ocr", async (req: Request, res: Response) => {
    const startedAt = Date.now();

    try {
      const { imageBase64, mimeType } = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof imageBase64 !== "string" || imageBase64.trim().length < 20) {
        res.status(400).json({ error: "请提供有效的截图数据。" });
        return;
      }

      const normalizedMime =
        typeof mimeType === "string" && ALLOWED_MIME_TYPES.has(mimeType)
          ? mimeType
          : "image/png";

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
      if (cleanBase64.length > 14 * 1024 * 1024) {
        res.status(413).json({ error: "图片体积过大，请缩小框选范围后重试。" });
        return;
      }

      const ai = createGeminiClient();
      if (!ai) {
        res.status(500).json({
          error: "服务端未检测到 GEMINI_API_KEY，请在 Settings > Secrets 面板配置密钥。",
        });
        return;
      }

      const result = await runOcrWithRetry(ai, cleanBase64, normalizedMime);
      const elapsedMs = Date.now() - startedAt;

      res.json({
        hasText: result.hasText,
        detectedLanguage: result.detectedLanguage,
        rawText: result.rawText,
        mergedText: result.mergedText,
        elapsedMs,
      });
    } catch (err) {
      const status = getHttpStatus(err);
      const msg = getErrorMessage(err);
      console.error("[OCR API Error]", status, msg);

      if (status === 403 || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
        res.status(403).json({
          error: "视觉识别密钥无效或权限不足，请在 Settings > Secrets 面板检查配置。",
        });
        return;
      }

      if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error: "当前识别请求频率已达上限，请稍后再试或升级 API 配额。",
        });
        return;
      }

      if (status === 503 || msg.includes("UNAVAILABLE") || msg.includes("high demand")) {
        res.status(503).json({
          error: "云端视觉识别服务当前处于短暂高峰期，请点击「重试识别」再试一次。",
        });
        return;
      }

      res.status(502).json({
        error: "云端识别服务暂时响应异常，请点击「重试识别」再试一次。",
      });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SnapOCR server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
