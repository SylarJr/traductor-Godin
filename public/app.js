/* ==========================================================================
   Traductor Godín — Client Application Logic
   ========================================================================== */

const STORAGE_KEY = "traductor_godin_conversations_v1";

const state = {
  conversations: [],
  activeId: null,
  tramiteMode: false,
  pendingFile: null,
  pendingFilePreviewUrl: null,
  isSending: false,
};

// DOM Elements
const els = {
  sidebar: document.getElementById("sidebar"),
  sidebarBackdrop: document.getElementById("sidebarBackdrop"),
  openSidebarBtn: document.getElementById("openSidebarBtn"),
  closeSidebarBtn: document.getElementById("closeSidebarBtn"),
  newChatBtn: document.getElementById("newChatBtn"),
  sidebarTramiteBtn: document.getElementById("sidebarTramiteBtn"),
  historyList: document.getElementById("historyList"),
  mainArea: document.getElementById("mainArea"),
  dropOverlay: document.getElementById("dropOverlay"),
  currentChatTitle: document.getElementById("currentChatTitle"),
  headerModeToggle: document.getElementById("headerModeToggle"),
  chatCanvas: document.getElementById("chatCanvas"),
  welcomeView: document.getElementById("welcomeView"),
  welcomeUploadCard: document.getElementById("welcomeUploadCard"),
  startersGrid: document.getElementById("startersGrid"),
  messagesList: document.getElementById("messagesList"),
  chatForm: document.getElementById("chatForm"),
  composerBox: document.getElementById("composerBox"),
  messageInput: document.getElementById("messageInput"),
  fileInput: document.getElementById("fileInput"),
  attachBtn: document.getElementById("attachBtn"),
  composerModeChip: document.getElementById("composerModeChip"),
  sendBtn: document.getElementById("sendBtn"),
  attachmentPreview: document.getElementById("attachmentPreview"),
  attachmentThumb: document.getElementById("attachmentThumb"),
  attachmentName: document.getElementById("attachmentName"),
  attachmentSub: document.getElementById("attachmentSub"),
  removeAttachmentBtn: document.getElementById("removeAttachmentBtn"),
  glossaryPopover: document.getElementById("glossaryPopover"),
  glossaryPopoverArrow: document.getElementById("glossaryPopoverArrow"),
  popoverCategory: document.getElementById("popoverCategory"),
  popoverTerm: document.getElementById("popoverTerm"),
  popoverMeaning: document.getElementById("popoverMeaning"),
};

/* ==========================================================================
   Utilities
   ========================================================================== */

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
    // Ignore storage quota issues
  }
}

function getActiveConversation() {
  return state.conversations.find((c) => c.id === state.activeId) || null;
}

/* ==========================================================================
   Rich Glossary Highlighting (Hover Cards for Legal Technical Terms)
   ========================================================================== */

function highlightGlossaryText(rawText, glossary = []) {
  const text = String(rawText || "");
  if (!glossary || glossary.length === 0) {
    return escapeHtml(text);
  }

  // Sort longest term first so multi-word terms take priority over shorter substrings
  const validTerms = glossary
    .filter((g) => g && g.term && g.term.trim().length >= 2 && g.simple_meaning)
    .sort((a, b) => b.term.length - a.term.length);

  if (validTerms.length === 0) {
    return escapeHtml(text);
  }

  const termLookup = new Map();
  const patternParts = [];

  for (const item of validTerms) {
    const normalizedKey = item.term.trim().toLowerCase();
    if (!termLookup.has(normalizedKey)) {
      termLookup.set(normalizedKey, item);
      patternParts.push(escapeRegex(item.term.trim()));
    }
  }

  // Unicode-aware word boundary match so accented Spanish letters are respected
  const combinedRegex = new RegExp(
    `(?<![\\p{L}\\p{N}])(${patternParts.join("|")})(?![\\p{L}\\p{N}])`,
    "giu"
  );

  let html = "";
  let lastIndex = 0;
  let match;

  while ((match = combinedRegex.exec(text)) !== null) {
    const start = match.index;
    const matchedWord = match[0];

    if (start > lastIndex) {
      html += escapeHtml(text.slice(lastIndex, start));
    }

    const entry = termLookup.get(matchedWord.toLowerCase());
    if (entry) {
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

function renderParagraphsWithGlossary(text, glossary) {
  const paragraphs = String(text || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return "";

  return paragraphs
    .map((p) => {
      const withBreaks = highlightGlossaryText(p, glossary).replace(/\n/g, "<br />");
      return `<p>${withBreaks}</p>`;
    })
    .join("");
}

/* ==========================================================================
   Floating Popover Card Controller
   ========================================================================== */

let activePopoverTrigger = null;
let hidePopoverTimer = null;

function showGlossaryPopover(triggerEl) {
  const term = triggerEl.dataset.term;
  const meaning = triggerEl.dataset.meaning;
  const category = triggerEl.dataset.category || "Legal";
  if (!term || !meaning) return;

  clearTimeout(hidePopoverTimer);
  activePopoverTrigger = triggerEl;

  els.popoverCategory.textContent = category;
  els.popoverTerm.textContent = term;
  els.popoverMeaning.textContent = meaning;

  const popover = els.glossaryPopover;
  popover.setAttribute("aria-hidden", "false");
  popover.classList.add("visible");

  positionGlossaryPopover(triggerEl);
}

function positionGlossaryPopover(triggerEl) {
  const popover = els.glossaryPopover;
  const arrow = els.glossaryPopoverArrow;
  const rect = triggerEl.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();
  const margin = 12;
  const gap = 11;

  // Prefer placing above the hovered term; flip below if not enough vertical room
  const spaceAbove = rect.top;
  const placeTop = spaceAbove >= popRect.height + gap + margin;

  let top;
  popover.classList.remove("placement-top", "placement-bottom");
  if (placeTop) {
    top = rect.top - popRect.height - gap;
    popover.classList.add("placement-top");
  } else {
    top = rect.bottom + gap;
    popover.classList.add("placement-bottom");
  }

  const triggerCenterX = rect.left + rect.width / 2;
  let left = triggerCenterX - popRect.width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

  popover.style.top = `${Math.round(top)}px`;
  popover.style.left = `${Math.round(left)}px`;

  // Align pointer arrow directly toward the hovered term
  const arrowLeft = Math.max(16, Math.min(triggerCenterX - left - 6, popRect.width - 28));
  arrow.style.left = `${Math.round(arrowLeft)}px`;
}

function scheduleHidePopover(delay = 140) {
  clearTimeout(hidePopoverTimer);
  hidePopoverTimer = setTimeout(() => {
    hideGlossaryPopover();
  }, delay);
}

function hideGlossaryPopover() {
  clearTimeout(hidePopoverTimer);
  activePopoverTrigger = null;
  els.glossaryPopover.classList.remove("visible");
  els.glossaryPopover.setAttribute("aria-hidden", "true");
}

function setupGlossaryPopoverEvents() {
  const triggerSelector = ".legal-term, .demo-term, .glossary-chip";

  document.addEventListener("pointerover", (e) => {
    const trigger = e.target.closest(triggerSelector);
    if (trigger) {
      showGlossaryPopover(trigger);
    }
  });

  document.addEventListener("pointerout", (e) => {
    const trigger = e.target.closest(triggerSelector);
    if (trigger) {
      const next = e.relatedTarget;
      if (next && (els.glossaryPopover.contains(next) || trigger.contains(next))) {
        return;
      }
      scheduleHidePopover(150);
    }
  });

  document.addEventListener("focusin", (e) => {
    const trigger = e.target.closest(triggerSelector);
    if (trigger) {
      showGlossaryPopover(trigger);
    }
  });

  document.addEventListener("focusout", (e) => {
    const trigger = e.target.closest(triggerSelector);
    if (trigger) {
      scheduleHidePopover(100);
    }
  });

  // Tap/click support for touchscreens and explicit click inspection
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest(triggerSelector);
    if (trigger) {
      e.preventDefault();
      if (activePopoverTrigger === trigger && els.glossaryPopover.classList.contains("visible")) {
        hideGlossaryPopover();
      } else {
        showGlossaryPopover(trigger);
      }
      return;
    }
    if (!els.glossaryPopover.contains(e.target)) {
      hideGlossaryPopover();
    }
  });

  els.glossaryPopover.addEventListener("pointerenter", () => {
    clearTimeout(hidePopoverTimer);
  });

  els.glossaryPopover.addEventListener("pointerleave", () => {
    scheduleHidePopover(120);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      hideGlossaryPopover();
    }
  });

  els.chatCanvas.addEventListener("scroll", () => {
    if (els.glossaryPopover.classList.contains("visible")) {
      hideGlossaryPopover();
    }
  });

  window.addEventListener("resize", () => {
    if (activePopoverTrigger && els.glossaryPopover.classList.contains("visible")) {
      positionGlossaryPopover(activePopoverTrigger);
    }
  });
}

/* ==========================================================================
   Rendering UI
   ========================================================================== */

function updateModeUI() {
  const active = state.tramiteMode;
  els.headerModeToggle.setAttribute("aria-pressed", String(active));
  els.composerModeChip.setAttribute("aria-pressed", String(active));
  els.sidebarTramiteBtn.classList.toggle("active", active);
  els.composerBox.classList.toggle("tramite-active", active);

  els.messageInput.placeholder = active
    ? 'Modo Trámite activo: pega el texto de tu notificación (SAT, municipio, multa...) o sube el archivo...'
    : "Escribe tu duda legal o financiera de México, o pega una notificación...";
}

function updateSendButtonState() {
  const hasText = els.messageInput.value.trim().length > 0;
  const hasFile = Boolean(state.pendingFile);
  els.sendBtn.disabled = state.isSending || (!hasText && !hasFile);
}

function renderSidebarHistory() {
  if (state.conversations.length === 0) {
    els.historyList.innerHTML = `<div class="history-empty">Aquí aparecerán tus consultas traducidas.</div>`;
    return;
  }

  els.historyList.innerHTML = state.conversations
    .map((conv) => {
      const isActive = conv.id === state.activeId;
      const hasTramite = conv.messages.some(
        (m) => m.role === "assistant" && m.data?.response_type === "tramite"
      );

      return `
        <div class="history-item ${isActive ? "active" : ""}" data-conv-id="${escapeHtml(conv.id)}" role="button" tabindex="0">
          <span class="history-item-title">${escapeHtml(conv.title || "Consulta legal")}</span>
          ${hasTramite ? `<span class="history-item-badge">Trámite</span>` : ""}
          <button type="button" class="history-delete-btn" data-delete-id="${escapeHtml(conv.id)}" aria-label="Eliminar consulta" title="Eliminar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
          </button>
        </div>
      `;
    })
    .join("");
}

function renderUrgencyLabel(urgency) {
  switch (urgency) {
    case "alta":
      return { text: "Urgencia alta · Atiende pronto", cls: "urgency-alta" };
    case "media":
      return { text: "Urgencia media · Revisa plazo", cls: "urgency-media" };
    case "baja":
      return { text: "Urgencia baja", cls: "urgency-baja" };
    default:
      return { text: "Aviso informativo", cls: "urgency-informativa" };
  }
}

function renderAssistantMessageCard(msg, msgIndex) {
  const data = msg.data;
  const glossary = data.glossary || [];
  const isTramite = data.response_type === "tramite" && data.tramite_summary;
  const isOutOfScope = data.response_type === "out_of_scope";

  const typeLabel = isTramite
    ? 'Trámite · "¿Qué me piden y para qué?"'
    : isOutOfScope
      ? "Fuera de alcance"
      : "Traducción legal y financiera";

  let tramiteHtml = "";
  if (isTramite) {
    const ts = data.tramite_summary;
    const urgencyInfo = renderUrgencyLabel(ts.urgency);
    const docs = ts.documentos_necesarios || [];
    const checkedMap = msg.checkedDocs || {};
    const checkedCount = docs.filter((_, idx) => checkedMap[idx]).length;

    const checklistHtml = docs
      .map((doc, idx) => {
        const isChecked = Boolean(checkedMap[idx]);
        return `
          <label class="doc-check-item ${isChecked ? "checked" : ""}">
            <input type="checkbox" data-msg-index="${msgIndex}" data-doc-index="${idx}" ${isChecked ? "checked" : ""} />
            <span>${highlightGlossaryText(doc, glossary)}</span>
          </label>
        `;
      })
      .join("");

    tramiteHtml = `
      <div class="tramite-panel">
        <div class="tramite-panel-header">
          <div class="tramite-panel-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            Resumen del trámite: ¿Qué me piden y para qué?
          </div>
          <span class="urgency-pill ${urgencyInfo.cls}">${urgencyInfo.text}</span>
        </div>

        <div class="tramite-deadline">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          <span><strong>Plazo clave:</strong> ${highlightGlossaryText(ts.deadline_note, glossary)}</span>
        </div>

        <div class="tramite-grid">
          <div class="tramite-box">
            <div class="tramite-box-head">
              <div class="tramite-box-label">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                1. ¿Qué es?
              </div>
            </div>
            <div class="tramite-box-content">${highlightGlossaryText(ts.que_es, glossary)}</div>
          </div>

          <div class="tramite-box box-warning">
            <div class="tramite-box-head">
              <div class="tramite-box-label">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                2. ¿Qué pasa si lo ignoras?
              </div>
            </div>
            <div class="tramite-box-content">${highlightGlossaryText(ts.que_pasa_si_ignoras, glossary)}</div>
          </div>

          <div class="tramite-box">
            <div class="tramite-box-head">
              <div class="tramite-box-label">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                3. ¿Qué documentos necesitas?
              </div>
              <span class="checklist-progress" data-progress-for="${msgIndex}">${checkedCount}/${docs.length}</span>
            </div>
            <div class="doc-checklist">${checklistHtml}</div>
          </div>

          <div class="tramite-box box-window">
            <div class="tramite-box-head">
              <div class="tramite-box-label">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h.01M9 13h.01M9 17h.01"/></svg>
                4. ¿A qué ventanilla ir?
              </div>
            </div>
            <div class="tramite-box-content">${highlightGlossaryText(ts.a_que_ventanilla_ir, glossary)}</div>
          </div>
        </div>
      </div>
    `;
  }

  let exampleHtml = "";
  if (!isOutOfScope && data.everyday_example?.story) {
    exampleHtml = `
      <div class="example-card">
        <div class="example-card-header">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B45309" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>
          <span class="example-kicker">Ejemplo simple para entenderlo mejor</span>
        </div>
        <h4 class="example-title">${escapeHtml(data.everyday_example.title || "Ejemplo de la vida diaria")}</h4>
        <p class="example-story">${highlightGlossaryText(data.everyday_example.story, glossary)}</p>
      </div>
    `;
  }

  let glossaryStripHtml = "";
  if (!isOutOfScope && glossary.length > 0) {
    const chips = glossary
      .map(
        (g) => `
          <button type="button" class="glossary-chip" data-term="${escapeHtml(
            g.term
          )}" data-category="${escapeHtml(
            g.category || "Legal"
          )}" data-meaning="${escapeHtml(g.simple_meaning)}">
            ${escapeHtml(g.term)}
          </button>
        `
      )
      .join("");

    glossaryStripHtml = `
      <div class="glossary-strip">
        <span class="glossary-strip-label">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
          Tecnicismos (pasa el mouse):
        </span>
        ${chips}
      </div>
    `;
  }

  let followupsHtml = "";
  if (Array.isArray(data.suggested_followups) && data.suggested_followups.length > 0) {
    followupsHtml = `
      <div class="followups-row">
        ${data.suggested_followups
          .map(
            (q) =>
              `<button type="button" class="followup-btn" data-followup="${escapeHtml(
                q
              )}">${escapeHtml(q)}</button>`
          )
          .join("")}
      </div>
    `;
  }

  return `
    <article class="assistant-card ${isOutOfScope ? "out-of-scope" : ""}">
      <div class="assistant-card-header">
        <span class="badge-jurisdiction">
          <span class="mx-flag-strip" aria-hidden="true"><i></i><i></i><i></i></span>
          ${escapeHtml(data.jurisdiction_badge || "Leyes de México (MX)")}
        </span>
        <span class="badge-type ${escapeHtml(data.response_type)}">${typeLabel}</span>
      </div>

      <h3 class="assistant-title">${escapeHtml(data.title)}</h3>

      <div class="assistant-answer">
        ${renderParagraphsWithGlossary(data.simple_answer, glossary)}
      </div>

      ${tramiteHtml}
      ${exampleHtml}
      ${glossaryStripHtml}

      <div class="legal-basis-note">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:2px;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        <span>${escapeHtml(data.legal_basis_note)}</span>
      </div>

      ${followupsHtml}
    </article>
  `;
}

function renderActiveConversation() {
  const conv = getActiveConversation();

  if (!conv || conv.messages.length === 0) {
    els.currentChatTitle.textContent = "Nueva consulta legal";
    els.welcomeView.hidden = false;
    els.messagesList.hidden = true;
    els.messagesList.innerHTML = "";
    renderSidebarHistory();
    return;
  }

  els.currentChatTitle.textContent = conv.title || "Consulta legal";
  els.welcomeView.hidden = true;
  els.messagesList.hidden = false;

  els.messagesList.innerHTML = conv.messages
    .map((msg, idx) => {
      if (msg.role === "user") {
        const fileChip = msg.fileInfo
          ? `
            <div class="user-file-chip">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              <span>${escapeHtml(msg.fileInfo.name)} (${escapeHtml(msg.fileInfo.sizeLabel)})</span>
            </div>
          `
          : "";

        const modeTag =
          msg.mode === "tramite"
            ? `<div class="user-mode-tag">Modo: ¿Qué me piden y para qué?</div>`
            : "";

        const textHtml = msg.text ? `<div>${escapeHtml(msg.text)}</div>` : "";

        return `
          <div class="message-row user">
            ${modeTag}
            <div class="user-bubble">${fileChip}${textHtml}</div>
          </div>
        `;
      }

      if (msg.role === "error") {
        return `
          <div class="message-row assistant">
            <div class="error-card">
              <strong>No se pudo completar la consulta:</strong> ${escapeHtml(msg.error)}
            </div>
          </div>
        `;
      }

      return `
        <div class="message-row assistant">
          ${renderAssistantMessageCard(msg, idx)}
        </div>
      `;
    })
    .join("");

  if (state.isSending) {
    const loadingEl = document.createElement("div");
    loadingEl.className = "message-row assistant";
    loadingEl.innerHTML = `
      <div class="loading-card">
        <div class="loading-dots" aria-hidden="true"><span></span><span></span><span></span></div>
        <span class="loading-text">Traduciendo según las leyes de México...</span>
      </div>
    `;
    els.messagesList.appendChild(loadingEl);
  }

  renderSidebarHistory();
  scrollToBottom();
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    els.chatCanvas.scrollTop = els.chatCanvas.scrollHeight;
  });
}

/* ==========================================================================
   File Attachment Handling
   ========================================================================== */

function setPendingFile(file) {
  if (!file) return;
  if (file.size > 15 * 1024 * 1024) {
    alert("El archivo supera el límite de 15 MB. Intenta con una foto o PDF más ligero.");
    return;
  }

  clearPendingFile();
  state.pendingFile = file;

  // Automatically enable Trámite mode when user uploads a notification/document
  state.tramiteMode = true;
  updateModeUI();

  els.attachmentName.textContent = file.name;
  els.attachmentSub.textContent = `${formatFileSize(file.size)} · Se analizará en modo "¿Qué me piden y para qué?"`;

  if (file.type.startsWith("image/")) {
    const url = URL.createObjectURL(file);
    state.pendingFilePreviewUrl = url;
    els.attachmentThumb.innerHTML = `<img src="${url}" alt="Vista previa" />`;
  } else {
    const ext = (file.name.split(".").pop() || "DOC").toUpperCase().slice(0, 4);
    els.attachmentThumb.textContent = ext;
  }

  els.attachmentPreview.hidden = false;
  updateSendButtonState();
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
  updateSendButtonState();
}

/* ==========================================================================
   Sending Messages & API Integration
   ========================================================================== */

function ensureActiveConversation(seedText, fileName) {
  let conv = getActiveConversation();
  if (!conv) {
    const rawTitle = (seedText || fileName || "Consulta legal").trim();
    const shortTitle = rawTitle.length > 46 ? `${rawTitle.slice(0, 46)}…` : rawTitle;
    conv = {
      id: createId(),
      title: shortTitle,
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

  const conv = ensureActiveConversation(text, file?.name);

  conv.messages.push({
    role: "user",
    text: text || "Te subo este documento para que me digas qué me piden y para qué.",
    mode: effectiveMode,
    fileInfo: file
      ? { name: file.name, sizeLabel: formatFileSize(file.size) }
      : null,
    timestamp: Date.now(),
  });
  conv.updatedAt = Date.now();
  saveConversations();

  // Reset composer
  if (overrideText === null) {
    els.messageInput.value = "";
    autoResizeTextarea();
  }
  const fileToUpload = file;
  if (overrideText === null && file) {
    clearPendingFile();
  }

  state.isSending = true;
  updateSendButtonState();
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

      response = await fetch("/api/chat", {
        method: "POST",
        body: formData,
      });
    } else {
      response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          mode: effectiveMode,
          previousInteractionId: conv.lastInteractionId,
        }),
      });
    }

    const payload = await response.json();

    if (!response.ok || !payload.ok) {
      throw new Error(
        payload?.error || "Ocurrió un error al consultar al asistente legal."
      );
    }

    conv.lastInteractionId = payload.interactionId || conv.lastInteractionId;
    if (conv.messages.length === 1 && payload.data?.title) {
      conv.title = payload.data.title;
    }

    conv.messages.push({
      role: "assistant",
      data: payload.data,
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
    updateSendButtonState();
    renderActiveConversation();
  }
}

/* ==========================================================================
   Event Wiring
   ========================================================================== */

function autoResizeTextarea() {
  els.messageInput.style.height = "auto";
  els.messageInput.style.height = `${Math.min(els.messageInput.scrollHeight, 160)}px`;
}

function toggleMobileSidebar(open) {
  els.sidebar.classList.toggle("open", open);
  els.sidebarBackdrop.classList.toggle("visible", open);
}

function startNewChat({ activateTramite = false } = {}) {
  state.activeId = null;
  state.tramiteMode = activateTramite;
  clearPendingFile();
  updateModeUI();
  renderActiveConversation();
  toggleMobileSidebar(false);
  els.messageInput.focus();
}

function setupEventListeners() {
  els.openSidebarBtn.addEventListener("click", () => toggleMobileSidebar(true));
  els.closeSidebarBtn.addEventListener("click", () => toggleMobileSidebar(false));
  els.sidebarBackdrop.addEventListener("click", () => toggleMobileSidebar(false));

  els.newChatBtn.addEventListener("click", () => startNewChat({ activateTramite: false }));

  els.sidebarTramiteBtn.addEventListener("click", () => {
    state.tramiteMode = !state.tramiteMode;
    updateModeUI();
    toggleMobileSidebar(false);
    els.messageInput.focus();
  });

  const toggleMode = () => {
    state.tramiteMode = !state.tramiteMode;
    updateModeUI();
  };

  els.headerModeToggle.addEventListener("click", toggleMode);
  els.composerModeChip.addEventListener("click", toggleMode);

  // Welcome upload card triggers file picker
  els.welcomeUploadCard.addEventListener("click", () => els.fileInput.click());
  els.welcomeUploadCard.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      els.fileInput.click();
    }
  });

  // Starter cards
  els.startersGrid.addEventListener("click", (e) => {
    const btn = e.target.closest(".starter-card");
    if (!btn) return;
    const prompt = btn.dataset.prompt;
    const mode = btn.dataset.mode || "auto";
    state.tramiteMode = mode === "tramite";
    updateModeUI();
    sendConsulta({ overrideText: prompt, overrideMode: mode });
  });

  // History list clicks & deletes
  els.historyList.addEventListener("click", (e) => {
    const delBtn = e.target.closest(".history-delete-btn");
    if (delBtn) {
      e.stopPropagation();
      const deleteId = delBtn.dataset.deleteId;
      state.conversations = state.conversations.filter((c) => c.id !== deleteId);
      if (state.activeId === deleteId) {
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
      toggleMobileSidebar(false);
    }
  });

  els.historyList.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const item = e.target.closest(".history-item");
    if (item && !e.target.closest(".history-delete-btn")) {
      e.preventDefault();
      state.activeId = item.dataset.convId;
      renderActiveConversation();
      toggleMobileSidebar(false);
    }
  });

  // Messages list interactive delegates: checklist & follow-up pills
  els.messagesList.addEventListener("change", (e) => {
    const checkbox = e.target.closest('input[type="checkbox"][data-msg-index]');
    if (!checkbox) return;
    const conv = getActiveConversation();
    if (!conv) return;

    const msgIdx = Number(checkbox.dataset.msgIndex);
    const docIdx = Number(checkbox.dataset.docIndex);
    const msg = conv.messages[msgIdx];
    if (!msg) return;

    msg.checkedDocs = msg.checkedDocs || {};
    msg.checkedDocs[docIdx] = checkbox.checked;
    checkbox.closest(".doc-check-item")?.classList.toggle("checked", checkbox.checked);

    const total = msg.data?.tramite_summary?.documentos_necesarios?.length || 0;
    const checkedCount = Object.values(msg.checkedDocs).filter(Boolean).length;
    const counterEl = els.messagesList.querySelector(`[data-progress-for="${msgIdx}"]`);
    if (counterEl) {
      counterEl.textContent = `${checkedCount}/${total}`;
    }

    saveConversations();
  });

  els.messagesList.addEventListener("click", (e) => {
    const followupBtn = e.target.closest(".followup-btn");
    if (!followupBtn) return;
    const q = followupBtn.dataset.followup;
    if (q) {
      sendConsulta({ overrideText: q, overrideMode: "auto" });
    }
  });

  // File attach & remove
  els.attachBtn.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", () => {
    if (els.fileInput.files && els.fileInput.files[0]) {
      setPendingFile(els.fileInput.files[0]);
    }
  });
  els.removeAttachmentBtn.addEventListener("click", clearPendingFile);

  // Drag & Drop over main chat area
  let dragDepth = 0;
  els.mainArea.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth += 1;
    els.dropOverlay.classList.add("active");
  });

  els.mainArea.addEventListener("dragover", (e) => {
    e.preventDefault();
  });

  els.mainArea.addEventListener("dragleave", (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      els.dropOverlay.classList.remove("active");
    }
  });

  els.mainArea.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.classList.remove("active");
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      setPendingFile(file);
    }
  });

  // Textarea input & Enter-to-send
  els.messageInput.addEventListener("input", () => {
    autoResizeTextarea();
    updateSendButtonState();
  });

  els.messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!els.sendBtn.disabled) {
        sendConsulta();
      }
    }
  });

  els.chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendConsulta();
  });
}

/* ==========================================================================
   Init
   ========================================================================== */

function init() {
  state.conversations = loadConversations();
  setupGlossaryPopoverEvents();
  setupEventListeners();
  updateModeUI();
  updateSendButtonState();
  renderActiveConversation();
}

init();
