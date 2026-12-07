export const legalResponseSchema = {
  type: "object",
  properties: {
    response_type: {
      type: "string",
      enum: ["legal_qa", "tramite", "out_of_scope"],
      description:
        "'tramite' cuando ayude un bloque estructurado (notificaciones, SAT, multas, cobranzas, contratos, despidos, trámites). 'legal_qa' para dudas conceptuales legales o financieras de México. 'out_of_scope' para temas no legales ni financieros.",
    },
    jurisdiction_badge: {
      type: "string",
      description:
        "Marco legal mexicano breve (ej. 'SAT · CFF (MX)', 'LFT (MX)', 'CONDUSEF (MX)', 'Municipal (MX)').",
    },
    title: {
      type: "string",
      description: "Título claro y breve en español cotidiano (máx. 9 palabras).",
    },
    simple_answer: {
      type: "string",
      description:
        "Explicación directa y concisa en español cotidiano de México, sin jerga innecesaria. En 'tramite' usa 1 párrafo breve (2-3 oraciones) sin repetir lo del bloque estructurado. En 'legal_qa' usa 1-2 párrafos cortos.",
    },
    tramite_summary: {
      type: "object",
      description:
        "Solo cuando response_type es 'tramite'. Bloque conciso y adaptado al contexto del caso. Omitir en 'legal_qa' y 'out_of_scope'.",
      properties: {
        section_heading: {
          type: "string",
          description:
            "Encabezado dinámico según el caso: '¿Qué me piden y para qué?' (requerimientos/notificaciones), 'Advertencia importante' (multas/embargos/cobranzas), 'Puntos a observar' (contratos/cláusulas), 'Datos a considerar' (despidos/quejas/casos prácticos).",
        },
        urgency: {
          type: "string",
          enum: ["alta", "media", "baja", "informativa"],
        },
        deadline_note: {
          type: "string",
          description: "Plazo o fecha límite clave en 1 oración corta.",
        },
        que_es_label: {
          type: "string",
          description: "Etiqueta breve del bloque 1 (ej. 'Qué es', 'De qué trata', 'Qué debes saber').",
        },
        que_es: {
          type: "string",
          description: "Explicación en 1-2 oraciones cortas.",
        },
        consequences_label: {
          type: "string",
          description: "Etiqueta breve del bloque 2 (ej. 'Qué pasa si lo ignoras', 'Riesgos a considerar').",
        },
        que_pasa_si_ignoras: {
          type: "string",
          description: "Consecuencias reales en México en 1-2 oraciones cortas.",
        },
        documents_label: {
          type: "string",
          description: "Etiqueta breve del bloque 3 (ej. 'Qué documentos necesitas', 'Puntos a revisar').",
        },
        documentos_necesarios: {
          type: "array",
          items: { type: "string" },
          description: "3 a 5 elementos cortos y concretos.",
        },
        location_label: {
          type: "string",
          description:
            "'A qué ventanilla ir' (ventanilla/módulo), 'Lugar a acudir' o 'Institución a la que debes acudir' (PROFEDET, CONDUSEF, PROFECO, PRODECON, banco, juzgado), o 'Dónde atenderlo' (portal y/o presencial).",
        },
        a_que_ventanilla_ir: {
          type: "string",
          description: "Dónde acudir en México y primer paso en 1-2 oraciones.",
        },
      },
      required: [
        "section_heading",
        "urgency",
        "deadline_note",
        "que_es_label",
        "que_es",
        "consequences_label",
        "que_pasa_si_ignoras",
        "documents_label",
        "documentos_necesarios",
        "location_label",
        "a_que_ventanilla_ir",
      ],
    },
    everyday_example: {
      type: "object",
      description:
        "Obligatorio en 'legal_qa' y 'tramite'. Ejemplo breve (2-3 oraciones) ambientado en México. Omitir en 'out_of_scope'.",
      properties: {
        title: { type: "string", description: "Título breve (ej. 'Ejemplo simple')." },
        story: { type: "string", description: "Ejemplo cotidiano breve en pesos mexicanos." },
      },
      required: ["title", "story"],
    },
    glossary: {
      type: "array",
      description:
        "2 a 4 tecnicismos legales o financieros necesarios escritos EXACTAMENTE igual que en simple_answer, tramite_summary o everyday_example. Vacío en 'out_of_scope'.",
      items: {
        type: "object",
        properties: {
          term: { type: "string" },
          simple_meaning: {
            type: "string",
            description: "Definición en 1 oración corta sin jerga complicada.",
          },
          category: {
            type: "string",
            description: "'Fiscal', 'Laboral', 'Financiero', 'Civil', 'Trámite' o 'Mercantil'.",
          },
        },
        required: ["term", "simple_meaning", "category"],
      },
    },
    legal_basis_note: {
      type: "string",
      description: "1 oración breve con la ley/autoridad de México y aviso informativo.",
    },
    suggested_followups: {
      type: "array",
      items: { type: "string" },
      description: "2 preguntas cortas de seguimiento (3 ejemplos legales/financieros MX si es out_of_scope).",
    },
  },
  required: [
    "response_type",
    "jurisdiction_badge",
    "title",
    "simple_answer",
    "glossary",
    "legal_basis_note",
    "suggested_followups",
  ],
};
