export const legalResponseSchema = {
  type: "object",
  properties: {
    response_type: {
      type: "string",
      enum: ["legal_qa", "tramite", "out_of_scope"],
      description:
        "Use 'tramite' for notifications, SAT letters, municipal requirements, fines, or step-by-step Mexican legal/administrative procedures ('¿Qué me piden y para qué?'). Use 'legal_qa' for general Mexican legal, tax, labor, or financial questions. Use 'out_of_scope' for anything that is NOT legal, tax, labor, administrative, or financial.",
    },
    title: {
      type: "string",
      description:
        "Título corto, claro y directo en español cotidiano (máx. 10 palabras).",
    },
    jurisdiction_badge: {
      type: "string",
      description:
        "Etiqueta breve del marco legal mexicano aplicable, ej. 'SAT · Código Fiscal (MX)', 'Ley Federal del Trabajo (MX)', 'CONDUSEF · Financiero (MX)', 'Trámite Municipal (MX)' o 'Solo temas legales y financieros'.",
    },
    simple_answer: {
      type: "string",
      description:
        "Explicación principal en español cotidiano de México, sin jerga complicada. Separa párrafos con doble salto de línea. Si usas algún tecnicismo necesario, inclúyelo exactamente igual en el arreglo glossary.",
    },
    tramite_summary: {
      type: "object",
      description:
        "OBLIGATORIO cuando response_type es 'tramite'. Resumen estructurado del modo '¿Qué me piden y para qué?'. Omitir si response_type no es 'tramite'.",
      properties: {
        urgency: {
          type: "string",
          enum: ["alta", "media", "baja", "informativa"],
          description: "Nivel de urgencia para atender el trámite o notificación.",
        },
        deadline_note: {
          type: "string",
          description:
            "Plazo o fecha límite mencionada en el documento o prevista en la ley mexicana (ej. 'Tienes 15 días hábiles a partir de la notificación').",
        },
        que_es: {
          type: "string",
          description:
            "Qué es este documento o trámite en palabras muy simples y qué institución de México lo emite.",
        },
        que_pasa_si_ignoras: {
          type: "string",
          description:
            "Consecuencias reales en México si se ignora (multas, recargos, bloqueos, embargos o pérdida de derechos), explicado sin alarmismo innecesario pero con claridad.",
        },
        documentos_necesarios: {
          type: "array",
          items: { type: "string" },
          description:
            "Lista clara y práctica de los documentos o requisitos necesarios para atenderlo en México.",
        },
        a_que_ventanilla_ir: {
          type: "string",
          description:
            "Dónde se atiende en México (portal oficial en línea y/o ventanilla física) y qué primer paso dar.",
        },
      },
      required: [
        "urgency",
        "deadline_note",
        "que_es",
        "que_pasa_si_ignoras",
        "documentos_necesarios",
        "a_que_ventanilla_ir",
      ],
    },
    glossary: {
      type: "array",
      description:
        "Lista de tecnicismos legales o financieros necesarios que aparecen en el texto de la respuesta (simple_answer, tramite_summary o everyday_example). Cada 'term' DEBE aparecer escrito exactamente igual en alguno de esos textos para poder resaltarlo con tarjeta interactiva al pasar el mouse. Dejar vacío solo si response_type es 'out_of_scope' o si no se usó ningún tecnicismo.",
      items: {
        type: "object",
        properties: {
          term: {
            type: "string",
            description:
              "El tecnicismo exacto tal como aparece escrito en la respuesta (ej. 'Buzón Tributario', 'crédito fiscal', 'UMA', 'CAT', 'finiquito').",
          },
          simple_meaning: {
            type: "string",
            description:
              "Definición súper clara en términos cotidianos (1 a 2 oraciones cortas, sin jerga complicada), siempre en el contexto de México.",
          },
          category: {
            type: "string",
            description:
              "Categoría corta en una palabra: 'Fiscal', 'Laboral', 'Financiero', 'Civil', 'Trámite' o 'Mercantil'.",
          },
        },
        required: ["term", "simple_meaning", "category"],
      },
    },
    everyday_example: {
      type: "object",
      description:
        "OBLIGATORIO para response_type 'legal_qa' y 'tramite'. Un ejemplo simple, cotidiano y fácil de imaginar en México al final de la respuesta. Omitir si response_type es 'out_of_scope'.",
      properties: {
        title: {
          type: "string",
          description:
            "Título breve del ejemplo (ej. 'Ejemplo de la vida diaria', 'Imagínalo así').",
        },
        story: {
          type: "string",
          description:
            "Ejemplo concreto y sencillo en contexto mexicano (en pesos mexicanos y situaciones comunes) que ilustre perfectamente la explicación.",
        },
      },
      required: ["title", "story"],
    },
    legal_basis_note: {
      type: "string",
      description:
        "Nota corta con el sustento general en México (ley o dependencia) y recordatorio breve de orientación informativa.",
    },
    suggested_followups: {
      type: "array",
      items: { type: "string" },
      description:
        "2 a 3 preguntas cortas de seguimiento que el usuario podría hacer a continuación (si es out_of_scope, dar 3 ejemplos de dudas legales o financieras de México).",
    },
  },
  required: [
    "response_type",
    "title",
    "jurisdiction_badge",
    "simple_answer",
    "glossary",
    "legal_basis_note",
    "suggested_followups",
  ],
};
