import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { askLegalTranslator } from "./src/geminiService.js";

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

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    app: "Traductor Godín",
    model: process.env.GEMINI_MODEL || "gemini-4-hydrogen",
    configured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post("/api/chat", (req, res, next) => {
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
}, async (req, res) => {
  try {
    const rawMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const mode = req.body?.mode === "tramite" ? "tramite" : "auto";
    const previousInteractionId =
      typeof req.body?.previousInteractionId === "string" &&
      req.body.previousInteractionId.trim()
        ? req.body.previousInteractionId.trim()
        : null;
    const file = req.file || null;

    if (!rawMessage && !file) {
      return res.status(400).json({
        ok: false,
        error:
          "Escribe tu duda legal o financiera, o sube una notificación o documento para traducirlo.",
      });
    }

    if (rawMessage.length > 15000) {
      return res.status(400).json({
        ok: false,
        error:
          "Tu mensaje es demasiado largo (máximo 15,000 caracteres). Si es un oficio extenso, súbelo como PDF o imagen.",
      });
    }

    const result = await askLegalTranslator({
      message: rawMessage,
      mode,
      file,
      previousInteractionId,
    });

    return res.json({
      ok: true,
      interactionId: result.interactionId,
      model: result.model,
      data: result.data,
    });
  } catch (err) {
    console.error("[/api/chat] Error:", err?.message || err);

    const status =
      err?.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500;
    const friendlyMessage =
      err?.message?.includes("Formato de archivo no compatible") ||
      err?.message?.includes("Falta configurar")
        ? err.message
        : status === 429
          ? "El servicio de IA está recibiendo muchas consultas en este momento. Espera unos segundos e intenta de nuevo."
          : status === 401 || status === 403
            ? "La clave de API de Gemini no fue aceptada o expiró. Revisa tu archivo .env."
            : "Ocurrió un problema al consultar al asistente legal. Intenta de nuevo en unos segundos.";

    return res.status(status >= 400 && status < 600 ? status : 500).json({
      ok: false,
      error: friendlyMessage,
    });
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
  console.log(`  Modelo configurado: ${process.env.GEMINI_MODEL || "gemini-4-hydrogen"}\n`);
});
