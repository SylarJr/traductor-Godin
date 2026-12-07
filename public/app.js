const STORAGE_KEY = "traductor_godin_conversations_v1";

const state = {
  conversations: [],
  activeId: null,
  tramiteMode: false,
  pendingFile: null,
  pendingFilePreviewUrl: null,
  isSending: false,
};

const els = {
  historyDrawer: document.getElementById("historyDrawer"),
  drawerBackdrop: document.getElementById("drawerBackdrop"),
  openDrawerBtn: document.getElementById("openDrawerBtn"),
  closeDrawerBtn: document.getElementById("closeDrawerBtn"),
  drawerNewBtn: document.getElementById("drawerNewBtn"),
  brandHomeBtn: document.getElementById("brandHomeBtn"),
  newChatBtn: document.getElementById("newChatBtn"),
  historyList: document.getElementById("historyList"),
  mainArea: document.getElementById("mainArea"),
  dropOverlay: document.getElementById("dropOverlay"),
  chatCanvas: document.getElementById("chatCanvas"),
  welcomeView: document.getElementById("welcomeView"),
  startersGrid: document.getElementById("startersGrid"),
  messagesList: document.getElementById("messagesList"),
  chatForm: document.getElementById("chatForm"),
  messageInput: document.getElementById("messageInput"),
  fileInput: document.getElementById("fileInput"),
  attachBtn: document.getElementById("attachBtn"),
  modeToggleBtn: document.getElementById("modeToggleBtn"),
  sendBtn: document.getElementById("sendBtn"),
  attachmentPreview: document.getElementById("attachmentPreview"),
  attachmentThumb: document.getElementById("attachmentThumb"),
  attachmentName: document.getElementById("attachmentName"),
  attachmentSub: document.getElementById("attachmentSub"),
  removeAttachmentBtn: document.getElementById("removeAttachmentBtn"),
  glossaryPopover: document.getElementById("glossaryPopover"),
  popoverCategory: document.getElementById("popoverCategory"),
  popoverTerm: document.getElementById("popoverTerm"),
  popoverMeaning: document.getElementById("popoverMeaning"),
};

function createId() {
  return `chat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatFileSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function loadConversations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveConversations() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.conversations.slice(0, 30)));
  } catch {
    // Ignore storage quota errors
  }
}

function getActiveConversation() {
  return state.conversations.find((c) => c.id === state.activeId) || null;
}

/* ==========================================================================
   Glossary Term Highlighter
   ========================================================================== */

function highlightGlossaryText(rawText, glossary = [], matchedTracker = null) {
  const text = String(rawText || "");
  if (!glossary || glossary.length === 0) {
    return escapeHtml(text);
  }

  const validTerms = glossary
    .filter((g) => g && g.term && g.term.trim().length >= 2 && g.simple_meaning)
    .sort((a, b) => b.term.length - a.term.length);

  if (validTerms.length === 0) {
    return escapeHtml(text);
  }

  const lookup = new Map();
  const patterns = [];

  for (const item of validTerms) {
    const key = item.term.trim().toLowerCase();
    if (!lookup.has(key)) {
      lookup.set(key, item);
      patterns.push(escapeRegex(item.term.trim()));
    }
  }

  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}])(${patterns.join("|")})(?![\\p{L}\\p{N}])`,
    "giu"
  );

  let html = "";
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    const matchedWord = match[0];

    if (start > lastIndex) {
      html += escapeHtml(text.slice(lastIndex, start));
    }

    const key = matchedWord.toLowerCase();
    const entry = lookup.get(key);
    if (entry) {
      if (matchedTracker) matchedTracker.add(key);
      html += `<span class="legal-term" tabindex="0" data-term="${escapeHtml(
        entry.term
      )}" data-category="${escapeHtml(
        entry.category || "Legal"
      )}" data-meaning="${escapeHtml(entry.simple_meaning)}">${escapeHtml(
        matchedWord
      )}</span>`;
    } else {
      html += escapeHtml(matchedWord);
    }

    lastIndex = start + matchedWord.length;
  }

  if (lastIndex < text.length) {
    html += escapeHtml(text.slice(lastIndex));
  }

  return html;
}

function renderParagraphs(text, glossary, matchedTracker) {
  const parts = String(text || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return parts
    .map(
      (p) =>
        `<p>${highlightGlossaryText(p, glossary, matchedTracker).replace(/\n/g, "<br />")}</p>`
    )
    .join("");
}

/* ==========================================================================
   Floating Hover Popover for Technical Terms
   ========================================================================== */

let activeTrigger = null;
let hideTimer = null;

function showPopover(trigger) {
  const term = trigger.dataset.term;
  const meaning = trigger.dataset.meaning;
  const category = trigger.dataset.category || "";
  if (!term || !meaning) return;

  clearTimeout(hideTimer);
  activeTrigger = trigger;

  els.popoverTerm.textContent = term;
  els.popoverCategory.textContent = category;
  els.popoverMeaning.textContent = meaning;

  els.glossaryPopover.setAttribute("aria-hidden", "false");
  els.glossaryPopover.classList.add("visible");
  positionPopover(trigger);
}

function positionPopover(trigger) {
  const pop = els.glossaryPopover;
  const rect = trigger.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  const margin = 12;
  const gap = 8;

  const placeTop = rect.top >= popRect.height + gap + margin;
  const top = placeTop ? rect.top - popRect.height - gap : rect.bottom + gap;
  const centerX = rect.left + rect.width / 2;
  const left = Math.max(
    margin,
    Math.min(centerX - popRect.width / 2, window.innerWidth - popRect.width - margin)
  );

  pop.style.top = `${Math.round(top)}px`;
  pop.style.left = `${Math.round(left)}px`;
}

function scheduleHidePopover(delay = 140) {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hidePopover, delay);
}

function hidePopover() {
  clearTimeout(hideTimer);
  activeTrigger = null;
  els.glossaryPopover.classList.remove("visible");
  els.glossaryPopover.setAttribute("aria-hidden", "true");
}

function setupPopoverEvents() {
  const selector = ".legal-term, .term-chip";

  document.addEventListener("pointerover", (e) => {
    const trigger = e.target.closest(selector);
    if (trigger) showPopover(trigger);
  });

  document.addEventListener("pointerout", (e) => {
    const trigger = e.target.closest(selector);
    if (!trigger) return;
    const next = e.relatedTarget;
    if (next && (els.glossaryPopover.contains(next) || trigger.contains(next))) return;
    scheduleHidePopover(140);
  });

  document.addEventListener("focusin", (e) => {
    const trigger = e.target.closest(selector);
    if (trigger) showPopover(trigger);
  });

  document.addEventListener("focusout", (e) => {
    const trigger = e.target.closest(selector);
    if (trigger) scheduleHidePopover(100);
  });

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest(selector);
    if (trigger) {
      e.preventDefault();
      if (activeTrigger === trigger && els.glossaryPopover.classList.contains("visible")) {
        hidePopover();
      } else {
        showPopover(trigger);
      }
      return;
    }
    if (!els.glossaryPopover.contains(e.target)) {
      hidePopover();
    }
  });

  els.glossaryPopover.addEventListener("pointerenter", () => clearTimeout(hideTimer));
  els.glossaryPopover.addEventListener("pointerleave", () => scheduleHidePopover(100));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      hidePopover();
      toggleDrawer(false);
    }
  });

  els.chatCanvas.addEventListener("scroll", hidePopover);
  window.addEventListener("resize", () => {
    if (activeTrigger && els.glossaryPopover.classList.contains("visible")) {
      positionPopover(activeTrigger);
    }
  });
}

/* ==========================================================================
   Rendering
   ========================================================================== */

function updateModeUI() {
  els.modeToggleBtn.setAttribute("aria-pressed", String(state.tramiteMode));
  els.messageInput.placeholder = state.tramiteMode
    ? "Pega tu notificación, contrato o caso para recibir un resumen paso a paso..."
    : "Escribe tu duda legal o financiera, o pega una notificación...";
}

function updateSendState() {
  const hasText = els.messageInput.value.trim().length > 0;
  els.sendBtn.disabled = state.isSending || (!hasText && !state.pendingFile);
}

function toggleDrawer(open) {
  els.historyDrawer.classList.toggle("open", open);
  els.historyDrawer.setAttribute("aria-hidden", String(!open));
  els.drawerBackdrop.hidden = !open;
}

function renderHistory() {
  if (state.conversations.length === 0) {
    els.historyList.innerHTML = `<div class="history-empty">Sin consultas anteriores.</div>`;
    return;
  }

  els.historyList.innerHTML = state.conversations
    .map((conv) => {
      const active = conv.id === state.activeId ? "active" : "";
      return `
        <div class="history-item ${active}" data-conv-id="${escapeHtml(conv.id)}" role="button" tabindex="0">
          <span class="history-item-title">${escapeHtml(conv.title || "Consulta")}</span>
          <button type="button" class="history-delete-btn" data-delete-id="${escapeHtml(conv.id)}" aria-label="Eliminar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      `;
    })
    .join("");
}

function urgencyText(level) {
  if (level === "alta") return { label: "Urgencia alta", cls: "alta" };
  if (level === "media") return { label: "Urgencia media", cls: "" };
  if (level === "baja") return { label: "Urgencia baja", cls: "" };
  return { label: "Informativo", cls: "" };
}

function renderAssistantMessage(msg, msgIndex) {
  const data = msg.data;
  const glossary = data.glossary || [];
  const matchedTerms = new Set();
  const isTramite = data.response_type === "tramite" && data.tramite_summary;
  const isOutOfScope = data.response_type === "out_of_scope";

  const bodyHtml = renderParagraphs(data.simple_answer, glossary, matchedTerms);

  let tramiteHtml = "";
  if (isTramite) {
    const ts = data.tramite_summary;
    const urg = urgencyText(ts.urgency);
    const docs = ts.documentos_necesarios || [];
    const checked = msg.checkedDocs || {};
    const doneCount = docs.filter((_, i) => checked[i]).length;

    const docsHtml = docs
      .map((doc, i) => {
        const isDone = Boolean(checked[i]);
        return `
          <label class="doc-item ${isDone ? "checked" : ""}">
            <input type="checkbox" data-msg-index="${msgIndex}" data-doc-index="${i}" ${isDone ? "checked" : ""} />
            <span>${highlightGlossaryText(doc, glossary, matchedTerms)}</span>
          </label>
        `;
      })
      .join("");

    const headingText = ts.section_heading || "Datos a considerar";
    const queEsLabel = ts.que_es_label || "Qué es";
    const consequencesLabel = ts.consequences_label || "Qué pasa si lo ignoras";
    const documentsLabel = ts.documents_label || "Qué documentos necesitas";
    const locationLabel = ts.location_label || "Lugar a acudir";

    tramiteHtml = `
      <div class="tramite-block">
        <div class="tramite-head">
          <span class="tramite-head-title">${escapeHtml(headingText)}</span>
          <span class="tramite-urgency ${urg.cls}">${urg.label}</span>
        </div>
        <div class="tramite-deadline">
          <strong>Plazo:</strong> ${highlightGlossaryText(ts.deadline_note, glossary, matchedTerms)}
        </div>
        <div class="tramite-sections">
          <div class="tramite-cell">
            <div class="tramite-label-row"><span class="tramite-label">${escapeHtml(queEsLabel)}</span></div>
            <div class="tramite-text">${highlightGlossaryText(ts.que_es, glossary, matchedTerms)}</div>
          </div>
          <div class="tramite-cell">
            <div class="tramite-label-row"><span class="tramite-label warn">${escapeHtml(consequencesLabel)}</span></div>
            <div class="tramite-text">${highlightGlossaryText(ts.que_pasa_si_ignoras, glossary, matchedTerms)}</div>
          </div>
          <div class="tramite-cell">
            <div class="tramite-label-row">
              <span class="tramite-label">${escapeHtml(documentsLabel)}</span>
              <span class="doc-progress" data-progress-for="${msgIndex}">${doneCount}/${docs.length}</span>
            </div>
            <div class="doc-list">${docsHtml}</div>
          </div>
          <div class="tramite-cell">
            <div class="tramite-label-row"><span class="tramite-label">${escapeHtml(locationLabel)}</span></div>
            <div class="tramite-text">${highlightGlossaryText(ts.a_que_ventanilla_ir, glossary, matchedTerms)}</div>
          </div>
        </div>
      </div>
    `;
  }

  let exampleHtml = "";
  if (!isOutOfScope && data.everyday_example?.story) {
    exampleHtml = `
      <div class="example-note">
        <div class="example-label">${escapeHtml(data.everyday_example.title || "Ejemplo simple")}</div>
        <p class="example-text">${highlightGlossaryText(
          data.everyday_example.story,
          glossary,
          matchedTerms
        )}</p>
      </div>
    `;
  }

  // Only render extra glossary chips for terms that did not match inline
  let extraTermsHtml = "";
  if (!isOutOfScope && glossary.length > 0) {
    const unmatched = glossary.filter(
      (g) => !matchedTerms.has(g.term.trim().toLowerCase())
    );
    if (unmatched.length > 0) {
      extraTermsHtml = `
        <div class="extra-terms">
          <span>Términos:</span>
          ${unmatched
            .map(
              (g) =>
                `<button type="button" class="term-chip" data-term="${escapeHtml(
                  g.term
                )}" data-category="${escapeHtml(
                  g.category || "Legal"
                )}" data-meaning="${escapeHtml(g.simple_meaning)}">${escapeHtml(
                  g.term
                )}</button>`
            )
            .join("")}
        </div>
      `;
    }
  }

  const followupsHtml =
    Array.isArray(data.suggested_followups) && data.suggested_followups.length > 0
      ? `
        <div class="followups">
          ${data.suggested_followups
            .map(
              (q) =>
                `<button type="button" class="followup-btn" data-followup="${escapeHtml(
                  q
                )}">${escapeHtml(q)}</button>`
            )
            .join("")}
        </div>
      `
      : "";

  return `
    <article class="assistant-msg">
      <div class="assistant-meta">${escapeHtml(data.jurisdiction_badge || "Leyes de México")}</div>
      <h2 class="assistant-title">${escapeHtml(data.title)}</h2>
      <div class="assistant-body">${bodyHtml}</div>
      ${tramiteHtml}
      ${exampleHtml}
      ${extraTermsHtml}
      <div class="basis-note">${escapeHtml(data.legal_basis_note)}</div>
      ${followupsHtml}
    </article>
  `;
}

function renderActiveConversation() {
  const conv = getActiveConversation();

  if (!conv || conv.messages.length === 0) {
    els.welcomeView.hidden = false;
    els.messagesList.hidden = true;
    els.messagesList.innerHTML = "";
    renderHistory();
    return;
  }

  els.welcomeView.hidden = true;
  els.messagesList.hidden = false;

  els.messagesList.innerHTML = conv.messages
    .map((msg, idx) => {
      if (msg.role === "user") {
        const fileTag = msg.fileInfo
          ? `<div class="user-file-tag">${escapeHtml(msg.fileInfo.name)} · ${escapeHtml(
              msg.fileInfo.sizeLabel
            )}</div>`
          : "";
        return `
          <div class="msg-row user">
            <div class="user-bubble">${fileTag}<div>${escapeHtml(msg.text)}</div></div>
          </div>
        `;
      }

      if (msg.role === "error") {
        return `
          <div class="msg-row assistant">
            <div class="error-line">${escapeHtml(msg.error)}</div>
          </div>
        `;
      }

      return `
        <div class="msg-row assistant">
          ${renderAssistantMessage(msg, idx)}
        </div>
      `;
    })
    .join("");

  if (state.isSending) {
    const loading = document.createElement("div");
    loading.className = "msg-row assistant";
    loading.id = "streamingRow";
    loading.innerHTML = `
      <div class="loading-line">
        <span class="spinner" aria-hidden="true"></span>
        <span>Analizando según leyes de México...</span>
      </div>
    `;
    els.messagesList.appendChild(loading);
  }

  renderHistory();
  requestAnimationFrame(() => {
    els.chatCanvas.scrollTop = els.chatCanvas.scrollHeight;
  });
}

/* ==========================================================================
   Incremental Partial JSON Streaming Renderer
   ========================================================================== */

function readJsonStringAt(str, openQuoteIndex) {
  let out = "";
  let i = openQuoteIndex + 1;
  while (i < str.length) {
    const ch = str[i];
    if (ch === '"') {
      return { value: out, complete: true, endIndex: i };
    }
    if (ch === "\\") {
      if (i + 1 >= str.length) {
        return { value: out, complete: false, endIndex: i };
      }
      const esc = str[i + 1];
      if (esc === "n") {
        out += "\n";
        i += 2;
      } else if (esc === "r") {
        i += 2;
      } else if (esc === "t") {
        out += "\t";
        i += 2;
      } else if (esc === '"' || esc === "\\" || esc === "/") {
        out += esc;
        i += 2;
      } else if (esc === "u") {
        if (i + 5 >= str.length) {
          return { value: out, complete: false, endIndex: i };
        }
        const hex = str.slice(i + 2, i + 6);
        const code = parseInt(hex, 16);
        if (!Number.isNaN(code)) out += String.fromCharCode(code);
        i += 6;
      } else {
        out += esc;
        i += 2;
      }
    } else {
      out += ch;
      i += 1;
    }
  }
  return { value: out, complete: false, endIndex: str.length };
}

function extractPartialString(source, key) {
  const rx = new RegExp(`"${escapeRegex(key)}"\\s*:\\s*"`);
  const match = rx.exec(source);
  if (!match) return null;
  const openQuoteIndex = match.index + match[0].length - 1;
  return readJsonStringAt(source, openQuoteIndex);
}

function extractPartialStringArray(source, key) {
  const rx = new RegExp(`"${escapeRegex(key)}"\\s*:\\s*\\[`);
  const match = rx.exec(source);
  if (!match) return [];

  const items = [];
  let i = match.index + match[0].length;
  while (i < source.length) {
    const ch = source[i];
    if (ch === "]") break;
    if (ch === '"') {
      const parsed = readJsonStringAt(source, i);
      if (parsed.value.trim()) items.push(parsed.value);
      if (!parsed.complete) break;
      i = parsed.endIndex + 1;
    } else {
      i += 1;
    }
  }
  return items;
}

function renderPlainParagraphs(text, showCaret = false) {
  const parts = String(text || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) return "";
  return parts
    .map((p, idx) => {
      const caret =
        showCaret && idx === parts.length - 1
          ? '<span class="stream-caret" aria-hidden="true"></span>'
          : "";
      return `<p>${escapeHtml(p).replace(/\n/g, "<br />")}${caret}</p>`;
    })
    .join("");
}

function renderStreamingPreview(rawBuffer, phase) {
  const row = document.getElementById("streamingRow");
  if (!row) return;

  const badge = extractPartialString(rawBuffer, "jurisdiction_badge");
  const title = extractPartialString(rawBuffer, "title");
  const answer = extractPartialString(rawBuffer, "simple_answer");

  if (!title && !answer) {
    const msg =
      phase === "writing"
        ? "Redactando respuesta..."
        : "Analizando según leyes de México...";
    row.innerHTML = `
      <div class="loading-line">
        <span class="spinner" aria-hidden="true"></span>
        <span>${msg}</span>
      </div>
    `;
    return;
  }

  let tramiteHtml = "";
  const tramiteIdx = rawBuffer.indexOf('"tramite_summary"');
  if (tramiteIdx !== -1) {
    const tSlice = rawBuffer.slice(tramiteIdx);
    const heading = extractPartialString(tSlice, "section_heading");
    const deadline = extractPartialString(tSlice, "deadline_note");
    const qLabel = extractPartialString(tSlice, "que_es_label");
    const qText = extractPartialString(tSlice, "que_es");
    const cLabel = extractPartialString(tSlice, "consequences_label");
    const cText = extractPartialString(tSlice, "que_pasa_si_ignoras");
    const dLabel = extractPartialString(tSlice, "documents_label");
    const docs = extractPartialStringArray(tSlice, "documentos_necesarios");
    const lLabel = extractPartialString(tSlice, "location_label");
    const lText = extractPartialString(tSlice, "a_que_ventanilla_ir");

    if (heading || qText || cText || docs.length || lText) {
      tramiteHtml = `
        <div class="tramite-block">
          <div class="tramite-head">
            <span class="tramite-head-title">${escapeHtml(heading?.value || "Resumen paso a paso")}</span>
          </div>
          ${
            deadline?.value
              ? `<div class="tramite-deadline"><strong>Plazo:</strong> ${escapeHtml(deadline.value)}</div>`
              : ""
          }
          <div class="tramite-sections">
            ${
              qText?.value
                ? `<div class="tramite-cell">
                    <div class="tramite-label-row"><span class="tramite-label">${escapeHtml(qLabel?.value || "Qué es")}</span></div>
                    <div class="tramite-text">${escapeHtml(qText.value)}</div>
                  </div>`
                : ""
            }
            ${
              cText?.value
                ? `<div class="tramite-cell">
                    <div class="tramite-label-row"><span class="tramite-label warn">${escapeHtml(cLabel?.value || "Qué pasa si lo ignoras")}</span></div>
                    <div class="tramite-text">${escapeHtml(cText.value)}</div>
                  </div>`
                : ""
            }
            ${
              docs.length
                ? `<div class="tramite-cell">
                    <div class="tramite-label-row"><span class="tramite-label">${escapeHtml(dLabel?.value || "Qué documentos necesitas")}</span></div>
                    <div class="doc-list">${docs
                      .map(
                        (d) =>
                          `<div class="doc-item"><span>• ${escapeHtml(d)}</span></div>`
                      )
                      .join("")}</div>
                  </div>`
                : ""
            }
            ${
              lText?.value
                ? `<div class="tramite-cell">
                    <div class="tramite-label-row"><span class="tramite-label">${escapeHtml(lLabel?.value || "Lugar a acudir")}</span></div>
                    <div class="tramite-text">${escapeHtml(lText.value)}</div>
                  </div>`
                : ""
            }
          </div>
        </div>
      `;
    }
  }

  let exampleHtml = "";
  const exIdx = rawBuffer.indexOf('"everyday_example"');
  if (exIdx !== -1) {
    const exSlice = rawBuffer.slice(exIdx);
    const exTitle = extractPartialString(exSlice, "title");
    const exStory = extractPartialString(exSlice, "story");
    if (exStory?.value) {
      exampleHtml = `
        <div class="example-note">
          <div class="example-label">${escapeHtml(exTitle?.value || "Ejemplo simple")}</div>
          <p class="example-text">${escapeHtml(exStory.value)}${
            !exStory.complete ? '<span class="stream-caret" aria-hidden="true"></span>' : ""
          }</p>
        </div>
      `;
    }
  }

  const isNearBottom =
    els.chatCanvas.scrollHeight - els.chatCanvas.scrollTop - els.chatCanvas.clientHeight < 120;

  row.innerHTML = `
    <article class="assistant-msg">
      ${badge?.value ? `<div class="assistant-meta">${escapeHtml(badge.value)}</div>` : ""}
      ${title?.value ? `<h2 class="assistant-title">${escapeHtml(title.value)}</h2>` : ""}
      ${answer?.value ? `<div class="assistant-body">${renderPlainParagraphs(answer.value, !answer.complete)}</div>` : ""}
      ${tramiteHtml}
      ${exampleHtml}
      <div class="stream-status">
        <span class="spinner" aria-hidden="true"></span>
        <span>${
          rawBuffer.includes('"glossary"')
            ? "Preparando tarjetas de tecnicismos..."
            : tramiteIdx !== -1 && exIdx === -1
              ? "Armando resumen paso a paso..."
              : "Escribiendo..."
        }</span>
      </div>
    </article>
  `;

  if (isNearBottom) {
    els.chatCanvas.scrollTop = els.chatCanvas.scrollHeight;
  }
}

/* ==========================================================================
   Attachments & Sending
   ========================================================================== */

function setPendingFile(file) {
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) {
    alert("El archivo supera el límite de 15 MB.");
    return;
  }

  clearPendingFile();
  state.pendingFile = file;
  state.tramiteMode = true;
  updateModeUI();

  els.attachmentName.textContent = file.name;
  els.attachmentSub.textContent = `${formatFileSize(file.size)} · Se analizará con resumen estructurado`;

  if (file.type.startsWith("image/")) {
    const url = URL.createObjectURL(file);
    state.pendingFilePreviewUrl = url;
    els.attachmentThumb.innerHTML = `<img src="${url}" alt="" />`;
  } else {
    els.attachmentThumb.textContent = (file.name.split(".").pop() || "DOC")
      .toUpperCase()
      .slice(0, 4);
  }

  els.attachmentPreview.hidden = false;
  updateSendState();
  els.messageInput.focus();
}

function clearPendingFile() {
  if (state.pendingFilePreviewUrl) {
    URL.revokeObjectURL(state.pendingFilePreviewUrl);
    state.pendingFilePreviewUrl = null;
  }
  state.pendingFile = null;
  els.fileInput.value = "";
  els.attachmentPreview.hidden = true;
  els.attachmentThumb.innerHTML = "";
  updateSendState();
}

function ensureConversation(seedText, fileName) {
  let conv = getActiveConversation();
  if (!conv) {
    const base = (seedText || fileName || "Consulta").trim();
    conv = {
      id: createId(),
      title: base.length > 44 ? `${base.slice(0, 44)}…` : base,
      lastInteractionId: null,
      updatedAt: Date.now(),
      messages: [],
    };
    state.conversations.unshift(conv);
    state.activeId = conv.id;
  }
  return conv;
}

async function sendConsulta({ overrideText = null, overrideMode = null } = {}) {
  if (state.isSending) return;

  const text = (overrideText !== null ? overrideText : els.messageInput.value).trim();
  const file = overrideText !== null ? null : state.pendingFile;
  const effectiveMode =
    overrideMode || (state.tramiteMode || file ? "tramite" : "auto");

  if (!text && !file) return;

  const conv = ensureConversation(text, file?.name);

  conv.messages.push({
    role: "user",
    text: text || "Analiza este documento y dime los puntos clave según las leyes de México.",
    mode: effectiveMode,
    fileInfo: file ? { name: file.name, sizeLabel: formatFileSize(file.size) } : null,
    timestamp: Date.now(),
  });
  conv.updatedAt = Date.now();
  saveConversations();

  if (overrideText === null) {
    els.messageInput.value = "";
    autoResize();
  }
  const fileToUpload = file;
  if (overrideText === null && file) {
    clearPendingFile();
  }

  state.isSending = true;
  updateSendState();
  renderActiveConversation();

  try {
    let response;
    if (fileToUpload) {
      const formData = new FormData();
      formData.append("message", text);
      formData.append("mode", effectiveMode);
      if (conv.lastInteractionId) {
        formData.append("previousInteractionId", conv.lastInteractionId);
      }
      formData.append("document", fileToUpload);

      response = await fetch("/api/chat/stream", { method: "POST", body: formData });
    } else {
      response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          mode: effectiveMode,
          previousInteractionId: conv.lastInteractionId,
        }),
      });
    }

    if (!response.ok || !response.body) {
      let errMsg = "No se pudo completar la consulta.";
      try {
        const errJson = await response.json();
        if (errJson?.error) errMsg = errJson.error;
      } catch {
        // Ignore non-JSON error body
      }
      throw new Error(errMsg);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let sseBuffer = "";
    let rawJsonBuffer = "";
    let currentPhase = "thinking";
    let finalPayload = null;
    let rafPending = false;

    const schedulePreviewRender = () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        if (state.isSending) {
          renderStreamingPreview(rawJsonBuffer, currentPhase);
        }
      });
    };

    const handleSseBlock = (block) => {
      const lines = block.split(/\r?\n/);
      let eventName = "message";
      const dataLines = [];
      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length === 0) return;

      let parsed;
      try {
        parsed = JSON.parse(dataLines.join("\n"));
      } catch {
        return;
      }

      if (eventName === "status") {
        currentPhase = parsed.phase || currentPhase;
        schedulePreviewRender();
      } else if (eventName === "delta" && typeof parsed.text === "string") {
        rawJsonBuffer += parsed.text;
        schedulePreviewRender();
      } else if (eventName === "done") {
        finalPayload = parsed;
      } else if (eventName === "error") {
        throw new Error(parsed.error || "Error durante la respuesta de IA.");
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const blocks = sseBuffer.split(/\r?\n\r?\n/);
      sseBuffer = blocks.pop() || "";
      for (const block of blocks) {
        if (block.trim()) handleSseBlock(block);
      }
    }

    if (sseBuffer.trim()) {
      handleSseBlock(sseBuffer);
    }

    if (!finalPayload || !finalPayload.ok || !finalPayload.data) {
      throw new Error("La respuesta se interrumpió antes de completarse.");
    }

    conv.lastInteractionId = finalPayload.interactionId || conv.lastInteractionId;
    if (conv.messages.length === 1 && finalPayload.data?.title) {
      conv.title = finalPayload.data.title;
    }

    conv.messages.push({
      role: "assistant",
      data: finalPayload.data,
      checkedDocs: {},
      timestamp: Date.now(),
    });
    conv.updatedAt = Date.now();
  } catch (err) {
    conv.messages.push({
      role: "error",
      error: err?.message || "No se pudo conectar con el servidor.",
      timestamp: Date.now(),
    });
  } finally {
    state.isSending = false;
    saveConversations();
    updateSendState();
    renderActiveConversation();
  }
}

/* ==========================================================================
   Events & Init
   ========================================================================== */

function autoResize() {
  els.messageInput.style.height = "auto";
  els.messageInput.style.height = `${Math.min(els.messageInput.scrollHeight, 160)}px`;
}

function startNewChat() {
  state.activeId = null;
  state.tramiteMode = false;
  clearPendingFile();
  updateModeUI();
  renderActiveConversation();
  toggleDrawer(false);
  els.messageInput.focus();
}

function setupEvents() {
  els.openDrawerBtn.addEventListener("click", () => toggleDrawer(true));
  els.closeDrawerBtn.addEventListener("click", () => toggleDrawer(false));
  els.drawerBackdrop.addEventListener("click", () => toggleDrawer(false));

  els.newChatBtn.addEventListener("click", startNewChat);
  els.drawerNewBtn.addEventListener("click", startNewChat);
  els.brandHomeBtn.addEventListener("click", startNewChat);

  els.modeToggleBtn.addEventListener("click", () => {
    state.tramiteMode = !state.tramiteMode;
    updateModeUI();
  });

  els.startersGrid.addEventListener("click", (e) => {
    const btn = e.target.closest(".prompt-pill");
    if (!btn) return;
    const mode = btn.dataset.mode || "auto";
    state.tramiteMode = mode === "tramite";
    updateModeUI();
    sendConsulta({ overrideText: btn.dataset.prompt, overrideMode: mode });
  });

  els.historyList.addEventListener("click", (e) => {
    const del = e.target.closest(".history-delete-btn");
    if (del) {
      e.stopPropagation();
      const id = del.dataset.deleteId;
      state.conversations = state.conversations.filter((c) => c.id !== id);
      if (state.activeId === id) {
        state.activeId = state.conversations[0]?.id || null;
      }
      saveConversations();
      renderActiveConversation();
      return;
    }

    const item = e.target.closest(".history-item");
    if (item) {
      state.activeId = item.dataset.convId;
      renderActiveConversation();
      toggleDrawer(false);
    }
  });

  els.messagesList.addEventListener("change", (e) => {
    const cb = e.target.closest('input[type="checkbox"][data-msg-index]');
    if (!cb) return;
    const conv = getActiveConversation();
    if (!conv) return;

    const msgIdx = Number(cb.dataset.msgIndex);
    const docIdx = Number(cb.dataset.docIndex);
    const msg = conv.messages[msgIdx];
    if (!msg) return;

    msg.checkedDocs = msg.checkedDocs || {};
    msg.checkedDocs[docIdx] = cb.checked;
    cb.closest(".doc-item")?.classList.toggle("checked", cb.checked);

    const total = msg.data?.tramite_summary?.documentos_necesarios?.length || 0;
    const done = Object.values(msg.checkedDocs).filter(Boolean).length;
    const counter = els.messagesList.querySelector(`[data-progress-for="${msgIdx}"]`);
    if (counter) counter.textContent = `${done}/${total}`;
    saveConversations();
  });

  els.messagesList.addEventListener("click", (e) => {
    const btn = e.target.closest(".followup-btn");
    if (btn?.dataset.followup) {
      sendConsulta({ overrideText: btn.dataset.followup, overrideMode: "auto" });
    }
  });

  els.attachBtn.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", () => {
    if (els.fileInput.files?.[0]) setPendingFile(els.fileInput.files[0]);
  });
  els.removeAttachmentBtn.addEventListener("click", clearPendingFile);

  let dragDepth = 0;
  els.mainArea.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth += 1;
    els.dropOverlay.classList.add("active");
  });
  els.mainArea.addEventListener("dragover", (e) => e.preventDefault());
  els.mainArea.addEventListener("dragleave", (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropOverlay.classList.remove("active");
  });
  els.mainArea.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.classList.remove("active");
    const file = e.dataTransfer?.files?.[0];
    if (file) setPendingFile(file);
  });

  els.messageInput.addEventListener("input", () => {
    autoResize();
    updateSendState();
  });

  els.messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!els.sendBtn.disabled) sendConsulta();
    }
  });

  els.chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendConsulta();
  });
}

state.conversations = loadConversations();
setupPopoverEvents();
setupEvents();
updateModeUI();
updateSendState();
renderActiveConversation();
