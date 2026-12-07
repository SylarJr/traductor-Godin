import { GoogleGenAI } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "./legalPrompt.js";
import { legalResponseSchema } from "./responseSchema.js";

export const DEFAULT_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
];

function getThinkingLevel(model) {
  if (/^gemini-4-/i.test(model) || /3\.8-flash/i.test(model)) {
    return "low";
  }
  return "minimal";
}

function getModelCandidates() {
  return [...new Set([DEFAULT_MODEL, ...FALLBACK_MODELS])];
}

function isTransientDemandError(err) {
  const status = err?.statusCode || err?.status;
  const msg = String(err?.message || "");
  return status === 503 || /high demand|overloaded|unavailable/i.test(msg);
}

const IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/gif",
  "image/bmp",
  "image/tiff",
]);

const DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

const PLAIN_TEXT_MIME_TYPES = new Set([
  "text/plain",
  "text/markdown",
  "application/rtf",
]);

let clientInstance = null;

function getClient() {
  if (!clientInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("Falta configurar GEMINI_API_KEY en el archivo .env.");
    }
    clientInstance = new GoogleGenAI({ apiKey });
  }
  return clientInstance;
}

function buildInputBlocks({ message, mode, file }) {
  const parts = [];
  const prefixLines = [];

  if (mode === "tramite") {
    prefixLines.push(
      "[MODO: Resumen paso a paso] Usa response_type='tramite' con tramite_summary conciso y adapta section_heading y location_label al contexto real."
    );
  }

  const userText = (message || "").trim();

  if (file) {
    const mime = file.mimetype || "application/octet-stream";

    if (IMAGE_MIME_TYPES.has(mime)) {
      prefixLines.push(`Imagen adjunta: "${file.originalname}".`);
      parts.push({
        type: "image",
        data: file.buffer.toString("base64"),
        mime_type: mime,
      });
    } else if (DOCUMENT_MIME_TYPES.has(mime)) {
      prefixLines.push(`Documento adjunto: "${file.originalname}".`);
      parts.push({
        type: "document",
        data: file.buffer.toString("base64"),
        mime_type: mime,
      });
    } else if (PLAIN_TEXT_MIME_TYPES.has(mime)) {
      const fileText = file.buffer.toString("utf-8").slice(0, 30000);
      prefixLines.push(
        `Archivo de texto adjunto "${file.originalname}":\n---\n${fileText}\n---`
      );
    } else {
      throw new Error(
        `Formato de archivo no compatible (${mime}). Sube un PDF, imagen (JPG, PNG, WEBP), Word (.docx) o archivo de texto (.txt).`
      );
    }
  }

  const combinedText = [
    ...prefixLines,
    userText ||
      (file
        ? "Analiza este documento y dime los puntos clave según las leyes de México."
        : ""),
  ]
    .filter(Boolean)
    .join("\n\n");

  parts.unshift({ type: "text", text: combinedText });
  return [
    {
      type: "user_input",
      content: parts,
    },
  ];
}

function buildRequestPayload({
  model,
  message,
  mode,
  file,
  previousInteractionId,
  stream,
}) {
  const payload = {
    model,
    input: buildInputBlocks({ message, mode, file }),
    system_instruction: SYSTEM_INSTRUCTION,
    generation_config: {
      thinking_level: getThinkingLevel(model),
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: legalResponseSchema,
    },
  };

  if (stream) {
    payload.stream = true;
  }

  if (previousInteractionId) {
    payload.previous_interaction_id = previousInteractionId;
  }

  return payload;
}

function parseJsonResponse(rawText) {
  if (!rawText) {
    throw new Error("El modelo no devolvió contenido en esta respuesta.");
  }
  try {
    return JSON.parse(rawText);
  } catch {
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    return JSON.parse(cleaned);
  }
}

export function normalizeResponse(raw) {
  const responseType = ["legal_qa", "tramite", "out_of_scope"].includes(
    raw?.response_type
  )
    ? raw.response_type
    : "legal_qa";

  const glossary = Array.isArray(raw?.glossary)
    ? raw.glossary
        .filter(
          (item) =>
            item &&
            typeof item.term === "string" &&
            item.term.trim().length > 0 &&
            typeof item.simple_meaning === "string" &&
            item.simple_meaning.trim().length > 0
        )
        .map((item) => ({
          term: item.term.trim(),
          simple_meaning: item.simple_meaning.trim(),
          category: (item.category || "Legal").trim(),
        }))
    : [];

  const normalized = {
    response_type: responseType,
    title:
      typeof raw?.title === "string" && raw.title.trim()
        ? raw.title.trim()
        : responseType === "out_of_scope"
          ? "Solo atiendo dudas legales y financieras"
          : "Explicación en español simple",
    jurisdiction_badge:
      typeof raw?.jurisdiction_badge === "string" &&
      raw.jurisdiction_badge.trim()
        ? raw.jurisdiction_badge.trim()
        : responseType === "out_of_scope"
          ? "Fuera de tema"
          : "Leyes de México (MX)",
    simple_answer:
      typeof raw?.simple_answer === "string" && raw.simple_answer.trim()
        ? raw.simple_answer.trim()
        : "No pude generar una explicación clara. Intenta reformular tu duda legal o financiera.",
    glossary: responseType === "out_of_scope" ? [] : glossary,
    legal_basis_note:
      typeof raw?.legal_basis_note === "string" && raw.legal_basis_note.trim()
        ? raw.legal_basis_note.trim()
        : "Orientación informativa basada en la legislación vigente de México. No sustituye asesoría jurídica o contable formal en juicios.",
    suggested_followups: Array.isArray(raw?.suggested_followups)
      ? raw.suggested_followups
          .filter((s) => typeof s === "string" && s.trim())
          .slice(0, 3)
      : [],
  };

  if (responseType === "tramite" && raw?.tramite_summary) {
    const ts = raw.tramite_summary;
    normalized.tramite_summary = {
      section_heading:
        typeof ts.section_heading === "string" && ts.section_heading.trim()
          ? ts.section_heading.trim()
          : "Datos a considerar",
      urgency: ["alta", "media", "baja", "informativa"].includes(ts.urgency)
        ? ts.urgency
        : "media",
      deadline_note:
        typeof ts.deadline_note === "string" && ts.deadline_note.trim()
          ? ts.deadline_note.trim()
          : "Revisa las fechas del documento o consulta el plazo vigente para tu caso.",
      que_es_label:
        typeof ts.que_es_label === "string" && ts.que_es_label.trim()
          ? ts.que_es_label.trim()
          : "Qué es",
      que_es:
        typeof ts.que_es === "string" && ts.que_es.trim()
          ? ts.que_es.trim()
          : "Documento, situación o trámite ante una autoridad o institución en México.",
      consequences_label:
        typeof ts.consequences_label === "string" && ts.consequences_label.trim()
          ? ts.consequences_label.trim()
          : "Qué pasa si lo ignoras",
      que_pasa_si_ignoras:
        typeof ts.que_pasa_si_ignoras === "string" &&
        ts.que_pasa_si_ignoras.trim()
          ? ts.que_pasa_si_ignoras.trim()
          : "Ignorarlo puede generar recargos, multas o dificultar trámites futuros.",
      documents_label:
        typeof ts.documents_label === "string" && ts.documents_label.trim()
          ? ts.documents_label.trim()
          : "Qué documentos necesitas",
      documentos_necesarios: Array.isArray(ts.documentos_necesarios)
        ? ts.documentos_necesarios.filter(
            (d) => typeof d === "string" && d.trim()
          )
        : ["Identificación oficial vigente (INE)", "Copia del aviso o documento"],
      location_label:
        typeof ts.location_label === "string" && ts.location_label.trim()
          ? ts.location_label.trim()
          : "Lugar a acudir",
      a_que_ventanilla_ir:
        typeof ts.a_que_ventanilla_ir === "string" &&
        ts.a_que_ventanilla_ir.trim()
          ? ts.a_que_ventanilla_ir.trim()
          : "Acude al portal oficial o a la institución correspondiente en México.",
    };
  }

  if (responseType !== "out_of_scope" && raw?.everyday_example?.story) {
    normalized.everyday_example = {
      title:
        typeof raw.everyday_example.title === "string" &&
        raw.everyday_example.title.trim()
          ? raw.everyday_example.title.trim()
          : "Ejemplo simple",
      story: raw.everyday_example.story.trim(),
    };
  }

  return normalized;
}

export async function askLegalTranslator({
  message,
  mode = "auto",
  file = null,
  previousInteractionId = null,
}) {
  const ai = getClient();
  const candidates = getModelCandidates();
  let lastError;

  for (const model of candidates) {
    const requestPayload = buildRequestPayload({
      model,
      message,
      mode,
      file,
      previousInteractionId,
      stream: false,
    });

    try {
      let interaction;
      try {
        interaction = await ai.interactions.create(requestPayload);
      } catch (err) {
        if (previousInteractionId && !isTransientDemandError(err)) {
          delete requestPayload.previous_interaction_id;
          interaction = await ai.interactions.create(requestPayload);
        } else {
          throw err;
        }
      }

      const parsed = parseJsonResponse(interaction.output_text);
      return {
        interactionId: interaction.id || null,
        model,
        data: normalizeResponse(parsed),
      };
    } catch (err) {
      lastError = err;
      if (!isTransientDemandError(err)) {
        throw err;
      }
      console.warn(`[geminiService] ${model} saturado (503), probando respaldo...`);
    }
  }

  throw lastError;
}

export async function streamLegalTranslator({
  message,
  mode = "auto",
  file = null,
  previousInteractionId = null,
  onStatus,
  onDelta,
}) {
  const ai = getClient();
  const candidates = getModelCandidates();
  let lastError;

  for (const model of candidates) {
    const requestPayload = buildRequestPayload({
      model,
      message,
      mode,
      file,
      previousInteractionId,
      stream: true,
    });

    try {
      let stream;
      try {
        stream = await ai.interactions.create(requestPayload);
      } catch (err) {
        if (previousInteractionId && !isTransientDemandError(err)) {
          delete requestPayload.previous_interaction_id;
          stream = await ai.interactions.create(requestPayload);
        } else {
          throw err;
        }
      }

      let interactionId = null;
      let fullText = "";
      let sentWritingStatus = false;

      for await (const rawEvent of stream) {
        const event = rawEvent?.data?.event_type ? rawEvent.data : rawEvent;
        const type = event?.event_type;

        if (type === "interaction.created") {
          interactionId = event.interaction?.id || interactionId;
          onStatus?.("thinking");
        } else if (type === "step.start") {
          if (event.step?.type === "thought") {
            onStatus?.("thinking");
          } else if (event.step?.type === "model_output" && !sentWritingStatus) {
            sentWritingStatus = true;
            onStatus?.("writing");
          }
        } else if (type === "step.delta") {
          if (event.delta?.type === "text" && typeof event.delta.text === "string") {
            if (!sentWritingStatus) {
              sentWritingStatus = true;
              onStatus?.("writing");
            }
            fullText += event.delta.text;
            onDelta?.(event.delta.text);
          }
        } else if (type === "interaction.completed") {
          interactionId = event.interaction?.id || interactionId;
          if (!fullText && event.interaction?.output_text) {
            fullText = event.interaction.output_text;
          }
        } else if (type === "error") {
          throw new Error(
            event.error?.message || "Error durante el streaming de Gemini."
          );
        }
      }

      const parsed = parseJsonResponse(fullText);
      return {
        interactionId,
        model,
        data: normalizeResponse(parsed),
      };
    } catch (err) {
      lastError = err;
      if (!isTransientDemandError(err)) {
        throw err;
      }
      console.warn(`[geminiService] ${model} saturado (503), probando respaldo...`);
    }
  }

  throw lastError;
}
