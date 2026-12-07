import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_MODEL,
  askLegalTranslator,
  streamLegalTranslator,
} from "./src/geminiService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "2mb" }));
app.use(
  express.static(path.join(__dirname, "public"), {
    setHeaders: (res) => {
      res.setHeader("Cache-Control", "no-cache");
    },
  })
);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB max
  },
});

function parseMultipartIfNeeded(req, res, next) {
  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("multipart/form-data")) {
    upload.single("document")(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            ok: false,
            error: "El archivo es demasiado pesado. El límite máximo es de 15 MB.",
          });
        }
        return res.status(400).json({
          ok: false,
          error: "No pudimos leer el archivo adjunto. Intenta subirlo de nuevo.",
        });
      }
      next();
    });
  } else {
    next();
  }
}

function validateChatPayload(req) {
  const rawMessage =
    typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const mode = req.body?.mode === "tramite" ? "tramite" : "auto";
  const previousInteractionId =
    typeof req.body?.previousInteractionId === "string" &&
    req.body.previousInteractionId.trim()
      ? req.body.previousInteractionId.trim()
      : null;
  const file = req.file || null;

  if (!rawMessage && !file) {
    return {
      error:
        "Escribe tu duda legal o financiera, o sube una notificación o documento para traducirlo.",
      status: 400,
    };
  }

  if (rawMessage.length > 15000) {
    return {
      error:
        "Tu mensaje es demasiado largo (máximo 15,000 caracteres). Si es un oficio extenso, súbelo como PDF o imagen.",
      status: 400,
    };
  }

  return { rawMessage, mode, previousInteractionId, file };
}

function getFriendlyError(err) {
  const status =
    err?.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const rawMsg = String(err?.message || "");
  const isHighDemand =
    status === 503 ||
    /high demand|overloaded|unavailable/i.test(rawMsg);
  const message =
    rawMsg.includes("Formato de archivo no compatible") ||
    rawMsg.includes("Falta configurar")
      ? rawMsg
      : isHighDemand
        ? "Los servidores de Gemini tienen alta demanda temporal en este momento. Espera unos segundos e intenta de nuevo."
        : status === 429
          ? "El servicio de IA está recibiendo muchas consultas en este momento. Espera unos segundos e intenta de nuevo."
          : status === 401 || status === 403
            ? "La clave de API de Gemini no fue aceptada o expiró. Revisa tu archivo .env."
            : "Ocurrió un problema al consultar al asistente legal. Intenta de nuevo en unos segundos.";
  return { status: status >= 400 && status < 600 ? status : 500, message };
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    app: "Traductor Godín",
    model: DEFAULT_MODEL,
    streaming: true,
    configured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// Standard JSON endpoint
app.post("/api/chat", parseMultipartIfNeeded, async (req, res) => {
  const validated = validateChatPayload(req);
  if (validated.error) {
    return res.status(validated.status).json({ ok: false, error: validated.error });
  }

  try {
    const result = await askLegalTranslator({
      message: validated.rawMessage,
      mode: validated.mode,
      file: validated.file,
      previousInteractionId: validated.previousInteractionId,
    });

    return res.json({
      ok: true,
      interactionId: result.interactionId,
      model: result.model,
      data: result.data,
    });
  } catch (err) {
    console.error("[/api/chat] Error:", err?.message || err);
    const { status, message } = getFriendlyError(err);
    return res.status(status).json({ ok: false, error: message });
  }
});

// Real-time Server-Sent Events (SSE) streaming endpoint
app.post("/api/chat/stream", parseMultipartIfNeeded, async (req, res) => {
  const validated = validateChatPayload(req);
  if (validated.error) {
    return res.status(validated.status).json({ ok: false, error: validated.error });
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let clientClosed = false;
  res.on("close", () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const sendEvent = (eventName, payload) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  sendEvent("status", { phase: "thinking" });

  try {
    const result = await streamLegalTranslator({
      message: validated.rawMessage,
      mode: validated.mode,
      file: validated.file,
      previousInteractionId: validated.previousInteractionId,
      onStatus: (phase) => sendEvent("status", { phase }),
      onDelta: (text) => sendEvent("delta", { text }),
    });

    sendEvent("done", {
      ok: true,
      interactionId: result.interactionId,
      model: result.model,
      data: result.data,
    });
  } catch (err) {
    console.error("[/api/chat/stream] Error:", err?.message || err);
    const { message } = getFriendlyError(err);
    sendEvent("error", { error: message });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ ok: false, error: "Ruta de API no encontrada." });
  }
  return res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`\n  Traductor Godín activo en http://localhost:${PORT}`);
  console.log(`  Modelo principal: ${DEFAULT_MODEL} (streaming SSE + respaldo automático)\n`);
});
