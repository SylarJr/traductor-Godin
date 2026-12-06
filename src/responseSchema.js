export const legalResponseSchema = {
  type: "object",
  properties: {
    response_type: {
      type: "string",
      enum: ["legal_qa", "tramite", "out_of_scope"],
      description:
        "Use 'tramite' whenever a structured action/review block helps the user: notifications, SAT letters, municipal requirements, fines, warnings, contracts to review, labor disputes, or step-by-step Mexican legal/financial cases. Use 'legal_qa' for purely conceptual Mexican legal or financial questions. Use 'out_of_scope' for anything that is NOT legal, tax, labor, administrative, or financial.",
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
        "OBLIGATORIO cuando response_type es 'tramite'. Bloque estructurado adaptado al contexto real del caso (trámite, advertencia, puntos a observar, datos a considerar, etc.). Omitir si response_type no es 'tramite'.",
      properties: {
        section_heading: {
          type: "string",
          description:
            "Encabezado dinámico del bloque según el contexto del caso. Ejemplos: '¿Qué me piden y para qué?' (requerimientos/notificaciones que solicitan algo), 'Advertencia importante' (multas, embargos, cobranzas o plazos críticos), 'Puntos a observar' (contratos, cláusulas o estados de cuenta), 'Datos a considerar' (despidos, finiquitos, quejas o trámites informativos). NO repitas siempre el mismo título; elige el más natural para el caso.",
        },
        urgency: {
          type: "string",
          enum: ["alta", "media", "baja", "informativa"],
          description: "Nivel de urgencia o atención del caso.",
        },
        deadline_note: {
          type: "string",
          description:
            "Plazo, fecha límite o ventana de tiempo clave mencionada en el documento o prevista en la ley mexicana (ej. 'Tienes 15 días hábiles desde la notificación' o 'Tienes 2 meses por ley para demandar despido injustificado').",
        },
        que_es_label: {
          type: "string",
          description:
            "Etiqueta contextual corta para el bloque 1 (ej. 'Qué es', 'De qué trata este aviso', 'Qué debes saber', 'En qué consiste').",
        },
        que_es: {
          type: "string",
          description:
            "Explicación muy simple de qué es el documento, situación o trámite y qué autoridad o institución de México interviene.",
        },
        consequences_label: {
          type: "string",
          description:
            "Etiqueta contextual corta para el bloque 2 (ej. 'Qué pasa si lo ignoras', 'Riesgos a considerar', 'Advertencia clave', 'Qué pasa si dejas pasar el plazo').",
        },
        que_pasa_si_ignoras: {
          type: "string",
          description:
            "Consecuencias reales o riesgos en México si se ignora o no se atiende (multas, recargos, bloqueos, pérdidas de derechos o cláusulas abusivas).",
        },
        documents_label: {
          type: "string",
          description:
            "Etiqueta contextual corta para el bloque 3 (ej. 'Qué documentos necesitas', 'Documentos a reunir', 'Puntos y datos que debes revisar', 'Pruebas o papeles clave').",
        },
        documentos_necesarios: {
          type: "array",
          items: { type: "string" },
          description:
            "Lista clara y práctica de los documentos, requisitos o puntos concretos a revisar/juntar en México.",
        },
        location_label: {
          type: "string",
          description:
            "Etiqueta contextual corta para el bloque 4 según a dónde debe ir el usuario: usa 'A qué ventanilla ir' si es ventanilla física de trámite; usa 'Lugar a acudir' o 'Institución a la que debes acudir' si es una dependencia/organismo (PROFEDET, CONDUSEF, PROFECO, PRODECON, juzgado, banco); usa 'Dónde atenderlo' si es en línea y/o presencial.",
        },
        a_que_ventanilla_ir: {
          type: "string",
          description:
            "Dónde se atiende en México (institución, dependencia, ventanilla física o portal oficial en línea) y cuál es el primer paso práctico.",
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
