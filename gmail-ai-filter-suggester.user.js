// ==UserScript==
// @name         Gmail AI Filter Suggester
// @namespace    https://github.com
// @version      0.1.0
// @description  One-click AI suggestions for Gmail filter queries based on email text.
// @author       zap
// @match        https://mail.google.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      *
// ==/UserScript==

(function () {
  "use strict";

  const APP = "gaifs";
  const STYLE_ID = `${APP}-style`;
  const DOCK_ID = `${APP}-dock`;
  const PANEL_ID = `${APP}-panel`;
  const SETTINGS_ID = `${APP}-settings`;
  const KEY = `${APP}:settings`;

  const DEFAULT_SETTINGS = {
    baseUrl: "https://openrouter.ai/api/v1",
    apiKey: "",
    model: "openrouter/free",
    maxRules: 5,
    timeoutMs: 45000,
    includeFromAsSecondary: false,
  };

  const OMY_FALLBACK_MODELS = [
    "opencode/kimi-k2.5-free",
    "opencode/minimax-m2.5-free",
    "google/gemini-3-flash",
  ];

  const state = {
    busy: false,
    panel: null,
    analyzeButton: null,
    statusLine: null,
  };

  function gmGet(key, fallback) {
    try {
      if (typeof GM_getValue === "function") return GM_getValue(key, fallback);
    } catch (_error) {
      // ignore
    }
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (_error) {
      return fallback;
    }
  }

  function gmSet(key, value) {
    try {
      if (typeof GM_setValue === "function") {
        GM_setValue(key, value);
        return;
      }
    } catch (_error) {
      // ignore
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_error) {
      // ignore
    }
  }

  function getSettings() {
    const loaded = gmGet(KEY, {});
    return {
      ...DEFAULT_SETTINGS,
      ...(isRecord(loaded) ? loaded : {}),
    };
  }

  function saveSettings(next) {
    gmSet(KEY, next);
  }

  function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      #${DOCK_ID} {
        position: fixed;
        right: 20px;
        bottom: 24px;
        z-index: 999999;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      #${DOCK_ID} button {
        border: 1px solid #1a73e8;
        background: #1a73e8;
        color: #fff;
        padding: 10px 14px;
        border-radius: 10px;
        cursor: pointer;
        font-size: 13px;
        font-weight: 600;
      }
      #${DOCK_ID} button.secondary {
        background: #fff;
        color: #1a73e8;
      }
      #${DOCK_ID} button[disabled] {
        opacity: 0.6;
        cursor: not-allowed;
      }
      #${PANEL_ID} {
        position: fixed;
        right: 20px;
        bottom: 112px;
        width: min(540px, 94vw);
        max-height: 72vh;
        overflow: auto;
        z-index: 999999;
        background: #fff;
        border: 1px solid #d2d7df;
        border-radius: 14px;
        box-shadow: 0 18px 48px rgba(15, 23, 42, 0.2);
        padding: 14px;
        font-family: Arial, sans-serif;
        color: #1f2937;
      }
      #${PANEL_ID} h3 {
        margin: 0 0 8px;
        font-size: 15px;
      }
      #${PANEL_ID} p {
        margin: 8px 0;
      }
      #${PANEL_ID} .status {
        color: #374151;
        font-size: 12px;
      }
      #${PANEL_ID} .rule {
        border: 1px solid #e5e7eb;
        border-radius: 10px;
        padding: 10px;
        margin: 10px 0;
        background: #f9fafb;
      }
      #${PANEL_ID} .rule-title {
        font-weight: 700;
        margin-bottom: 6px;
      }
      #${PANEL_ID} pre {
        margin: 0;
        background: #111827;
        color: #e5e7eb;
        border-radius: 8px;
        padding: 8px;
        font-size: 12px;
        white-space: pre-wrap;
        word-break: break-word;
      }
      #${PANEL_ID} .actions {
        margin-top: 8px;
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      #${PANEL_ID} .actions button {
        border: 1px solid #c7d2fe;
        background: #eef2ff;
        color: #1f2937;
        border-radius: 8px;
        padding: 6px 10px;
        font-size: 12px;
        cursor: pointer;
      }
      #${SETTINGS_ID} {
        position: fixed;
        inset: 0;
        background: rgba(17, 24, 39, 0.5);
        z-index: 1000000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      #${SETTINGS_ID} .card {
        width: min(620px, 96vw);
        max-height: 90vh;
        overflow: auto;
        background: #fff;
        border-radius: 14px;
        border: 1px solid #d1d5db;
        padding: 14px;
        font-family: Arial, sans-serif;
      }
      #${SETTINGS_ID} h3 {
        margin: 0 0 10px;
      }
      #${SETTINGS_ID} .grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 8px;
      }
      #${SETTINGS_ID} label {
        font-size: 12px;
        color: #4b5563;
      }
      #${SETTINGS_ID} input[type="text"],
      #${SETTINGS_ID} input[type="password"],
      #${SETTINGS_ID} input[type="number"] {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid #d1d5db;
        border-radius: 8px;
        padding: 8px;
        font-size: 13px;
      }
      #${SETTINGS_ID} .row {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      #${SETTINGS_ID} .presets {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      #${SETTINGS_ID} .presets button {
        border: 1px solid #bfdbfe;
        background: #eff6ff;
        color: #1d4ed8;
        border-radius: 999px;
        padding: 5px 9px;
        font-size: 12px;
        cursor: pointer;
      }
      #${SETTINGS_ID} .footer {
        margin-top: 12px;
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }
      #${SETTINGS_ID} .footer button {
        border: 1px solid #d1d5db;
        border-radius: 8px;
        padding: 8px 12px;
        cursor: pointer;
      }
      #${SETTINGS_ID} .footer button.primary {
        border-color: #1a73e8;
        background: #1a73e8;
        color: #fff;
      }
      @media (max-width: 700px) {
        #${DOCK_ID} {
          right: 10px;
          bottom: 12px;
        }
        #${PANEL_ID} {
          right: 10px;
          left: 10px;
          width: auto;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureDock() {
    if (document.getElementById(DOCK_ID)) return;

    const dock = document.createElement("div");
    dock.id = DOCK_ID;

    const analyze = document.createElement("button");
    analyze.textContent = "AI filter rules";
    analyze.addEventListener("click", onAnalyzeClick);
    state.analyzeButton = analyze;

    const settings = document.createElement("button");
    settings.textContent = "Settings";
    settings.className = "secondary";
    settings.addEventListener("click", openSettingsModal);

    dock.appendChild(analyze);
    dock.appendChild(settings);
    document.body.appendChild(dock);
  }

  function ensurePanel() {
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement("div");
      panel.id = PANEL_ID;
      panel.innerHTML = `<h3>Gmail AI Filter Suggester</h3><p class="status">Open an email, then click <b>AI filter rules</b>.</p>`;
      document.body.appendChild(panel);
    }
    state.panel = panel;
    state.statusLine = panel.querySelector(".status") || null;
    return panel;
  }

  function setStatus(text) {
    const panel = ensurePanel();
    let status = panel.querySelector(".status");
    if (!status) {
      status = document.createElement("p");
      status.className = "status";
      panel.insertBefore(status, panel.children[1] || null);
    }
    status.textContent = text;
    state.statusLine = status;
  }

  function clearRules() {
    const panel = ensurePanel();
    for (const rule of panel.querySelectorAll(".rule")) rule.remove();
    for (const note of panel.querySelectorAll(".summary")) note.remove();
  }

  function normalizeWhitespace(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }

  function isVisible(node) {
    if (!node) return false;
    if (!(node instanceof Element)) return false;
    const style = window.getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function pickVisibleText(selectors) {
    for (const selector of selectors) {
      const nodes = Array.from(document.querySelectorAll(selector)).filter(isVisible);
      for (const node of nodes) {
        const text = normalizeWhitespace(node.textContent || "");
        if (text) return text;
      }
    }
    return "";
  }

  function getOpenedMessageContext() {
    const subject = pickVisibleText([
      "h2[data-thread-perm-id]",
      "h2.hP",
      "h2[aria-label][tabindex='-1']",
    ]);

    const fromCandidates = Array.from(document.querySelectorAll("span.gD[email], span[email], [email]"))
      .filter(isVisible)
      .map((node) => ({
        email: normalizeWhitespace(node.getAttribute("email") || ""),
        name: normalizeWhitespace(node.getAttribute("name") || node.textContent || ""),
      }))
      .filter((x) => x.email || x.name);
    const sender = fromCandidates[0] || { email: "", name: "" };

    const bodyParts = Array.from(document.querySelectorAll("div.a3s.aiL, div.a3s"))
      .filter(isVisible)
      .map((node) => normalizeWhitespace(node.innerText || ""))
      .filter(Boolean);

    let body = bodyParts.length ? bodyParts[bodyParts.length - 1] : "";
    if (!body) {
      const main = document.querySelector("div[role='main']");
      body = normalizeWhitespace(main ? main.innerText : "");
    }

    if (!subject && !body) {
      throw new Error("Could not read current email. Open a specific message thread first.");
    }

    return {
      subject: subject || "(no subject)",
      fromName: sender.name || "",
      fromEmail: sender.email || "",
      body: body.slice(0, 12000),
      gmailUrl: location.href,
    };
  }

  function buildAnalysisPrompt(context, maxRules, includeFromAsSecondary) {
    return [
      "Task: Suggest robust Gmail filter queries based on semantic content.",
      "Output format: strict JSON object with key 'rules'.",
      "Schema: {\"rules\":[{\"title\":string,\"query\":string,\"reason\":string}]}.",
      `Create exactly ${maxRules} rules.`,
      "Requirements:",
      "- Use Gmail search syntax.",
      "- Prioritize body text themes, key phrases, intents, and repeated vocabulary.",
      "- Avoid sender-only rules. A sender condition is allowed only as secondary context.",
      "- Prefer stable patterns that will match future similar emails.",
      "- Keep each query concise and practical.",
      includeFromAsSecondary
        ? "- You may include from: only as an optional secondary term."
        : "- Do not include from: unless absolutely necessary.",
      "- No markdown, no explanations outside JSON.",
      "",
      "Email context:",
      `Subject: ${context.subject}`,
      `From name: ${context.fromName}`,
      `From email: ${context.fromEmail}`,
      `Body: ${context.body}`,
    ].join("\n");
  }

  function normalizeCompletionUrl(baseUrl) {
    const clean = (baseUrl || "").trim().replace(/\/+$/, "");
    if (!clean) return "";
    if (clean.endsWith("/chat/completions")) return clean;
    return `${clean}/chat/completions`;
  }

  function parseAssistantContent(payload) {
    const choice = payload && Array.isArray(payload.choices) ? payload.choices[0] : null;
    if (!choice || !choice.message) throw new Error("Model response is missing choices[0].message.");
    const content = choice.message.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content
        .map((part) => {
          if (typeof part === "string") return part;
          if (isRecord(part) && typeof part.text === "string") return part.text;
          return "";
        })
        .join("\n")
        .trim();
    }
    return JSON.stringify(content || {});
  }

  function extractJson(text) {
    const raw = (text || "").trim();
    if (!raw) throw new Error("Model returned empty output.");

    if (raw.startsWith("{") || raw.startsWith("[")) return raw;

    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) return fenced[1].trim();

    const starts = [raw.indexOf("{"), raw.indexOf("[")].filter((index) => index >= 0);
    if (!starts.length) throw new Error("Could not locate JSON in model output.");
    const start = Math.min(...starts);
    const tail = raw.slice(start);
    const endObject = tail.lastIndexOf("}");
    const endArray = tail.lastIndexOf("]");
    const end = Math.max(endObject, endArray);
    if (end < 0) throw new Error("JSON output appears incomplete.");
    return tail.slice(0, end + 1);
  }

  function isSenderOnlyQuery(query) {
    const compact = normalizeWhitespace(query.toLowerCase());
    return /^from:[^\s]+$/.test(compact);
  }

  function parseRules(rawContent, maxRules) {
    const parsed = JSON.parse(extractJson(rawContent));
    const source = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.rules) ? parsed.rules : [];
    if (!Array.isArray(source) || !source.length) {
      throw new Error("Model did not return rules[].");
    }

    const out = [];
    for (const item of source) {
      if (!isRecord(item)) continue;
      const title = normalizeWhitespace(String(item.title || "")).slice(0, 140) || `Rule ${out.length + 1}`;
      const query = normalizeWhitespace(String(item.query || "")).slice(0, 300);
      const reason = normalizeWhitespace(String(item.reason || "")).slice(0, 280);
      if (!query || isSenderOnlyQuery(query)) continue;
      out.push({ title, query, reason });
      if (out.length >= maxRules) break;
    }

    if (!out.length) {
      throw new Error("No usable rules generated. Try another model or open a richer email.");
    }

    return out;
  }

  function postJson(url, headers, body, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest === "function") {
        GM_xmlhttpRequest({
          method: "POST",
          url,
          headers,
          data: JSON.stringify(body),
          timeout: timeoutMs,
          onload: (res) => {
            if (res.status < 200 || res.status >= 300) {
              reject(new Error(`HTTP ${res.status}: ${res.responseText || "request failed"}`));
              return;
            }
            try {
              resolve(JSON.parse(res.responseText));
            } catch (_error) {
              reject(new Error("Server returned non-JSON response."));
            }
          },
          ontimeout: () => reject(new Error("Request timed out.")),
          onerror: () => reject(new Error("Network error while calling model API.")),
        });
        return;
      }

      fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      })
        .then(async (res) => {
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}: ${await res.text()}`);
          }
          return res.json();
        })
        .then(resolve)
        .catch((error) => reject(new Error(String(error && error.message ? error.message : error))));
    });
  }

  async function requestRules(context, settings) {
    const url = normalizeCompletionUrl(settings.baseUrl);
    if (!url) throw new Error("Set API Base URL in Settings.");
    if (!settings.apiKey) throw new Error("Set API key in Settings.");
    if (!settings.model) throw new Error("Set model ID in Settings.");

    const prompt = buildAnalysisPrompt(context, settings.maxRules, settings.includeFromAsSecondary);
    const payload = {
      model: settings.model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are an expert at writing Gmail filter queries from message semantics. Return strict JSON only.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      response_format: { type: "json_object" },
    };

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`,
      "HTTP-Referer": "https://mail.google.com",
      "X-Title": "Gmail AI Filter Suggester",
    };

    const response = await postJson(url, headers, payload, Number(settings.timeoutMs) || DEFAULT_SETTINGS.timeoutMs);
    const assistantText = parseAssistantContent(response);
    return parseRules(assistantText, settings.maxRules);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {
        // ignore
      });
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }

  function openGmailSearch(query) {
    const encoded = encodeURIComponent(query);
    window.open(`https://mail.google.com/mail/u/0/#search/${encoded}`, "_blank", "noopener");
  }

  function renderRules(rules, context) {
    const panel = ensurePanel();
    clearRules();
    setStatus(`Generated ${rules.length} rule suggestions from message text.`);

    const summary = document.createElement("p");
    summary.className = "summary";
    summary.textContent = `Subject: ${context.subject}`;
    panel.appendChild(summary);

    for (const rule of rules) {
      const card = document.createElement("div");
      card.className = "rule";

      const title = document.createElement("div");
      title.className = "rule-title";
      title.textContent = rule.title;

      const query = document.createElement("pre");
      query.textContent = rule.query;

      const reason = document.createElement("p");
      reason.textContent = rule.reason || "No reason provided.";

      const actions = document.createElement("div");
      actions.className = "actions";

      const copyButton = document.createElement("button");
      copyButton.textContent = "Copy query";
      copyButton.addEventListener("click", () => {
        copyText(rule.query);
        setStatus("Copied query to clipboard.");
      });

      const searchButton = document.createElement("button");
      searchButton.textContent = "Open Gmail search";
      searchButton.addEventListener("click", () => {
        openGmailSearch(rule.query);
      });

      actions.appendChild(copyButton);
      actions.appendChild(searchButton);

      card.appendChild(title);
      card.appendChild(query);
      card.appendChild(reason);
      card.appendChild(actions);
      panel.appendChild(card);
    }

    const footer = document.createElement("p");
    footer.className = "summary";
    footer.textContent = "Tip: after opening search results, click search options to create a Gmail filter from the query.";
    panel.appendChild(footer);
  }

  function renderError(error) {
    clearRules();
    setStatus(`Error: ${error}`);
  }

  async function onAnalyzeClick() {
    if (state.busy) return;
    state.busy = true;
    if (state.analyzeButton) state.analyzeButton.disabled = true;

    try {
      ensurePanel();
      setStatus("Reading current email...");
      const context = getOpenedMessageContext();
      const settings = getSettings();

      if (!settings.apiKey) {
        openSettingsModal();
        throw new Error("API key is empty. Add it in Settings.");
      }

      setStatus(`Analyzing with model ${settings.model}...`);
      const rules = await requestRules(context, settings);
      renderRules(rules, context);
    } catch (error) {
      renderError(String(error && error.message ? error.message : error));
    } finally {
      state.busy = false;
      if (state.analyzeButton) state.analyzeButton.disabled = false;
    }
  }

  function openSettingsModal() {
    const old = document.getElementById(SETTINGS_ID);
    if (old) old.remove();

    const settings = getSettings();
    const wrap = document.createElement("div");
    wrap.id = SETTINGS_ID;
    wrap.innerHTML = `
      <div class="card">
        <h3>Gmail AI Filter Suggester - Settings</h3>
        <p>Default free setup is OpenRouter Free Router (<code>openrouter/free</code>).</p>
        <div class="presets">
          <button type="button" data-preset="openrouter-free">Use OpenRouter free</button>
          <button type="button" data-preset="omy-kimi">Use OMY Kimi fallback</button>
          <button type="button" data-preset="omy-minimax">Use OMY MiniMax fallback</button>
        </div>
        <div class="grid">
          <label>API Base URL</label>
          <input id="${APP}-base-url" type="text" value="${escapeHtml(settings.baseUrl)}" />

          <label>API Key (Bearer)</label>
          <input id="${APP}-api-key" type="password" value="${escapeHtml(settings.apiKey)}" />

          <label>Model ID</label>
          <input id="${APP}-model" type="text" value="${escapeHtml(settings.model)}" />

          <label>Rules per click (3-8)</label>
          <input id="${APP}-max-rules" type="number" min="3" max="8" value="${Number(settings.maxRules) || 5}" />

          <label>Request timeout, ms</label>
          <input id="${APP}-timeout" type="number" min="5000" max="120000" value="${Number(settings.timeoutMs) || 45000}" />

          <label class="row">
            <input id="${APP}-include-from" type="checkbox" ${settings.includeFromAsSecondary ? "checked" : ""} />
            Allow sender as secondary criterion
          </label>
        </div>
        <p>OhMyOpenCode free fallback IDs found in defaults: <code>${OMY_FALLBACK_MODELS.join("</code>, <code>")}</code>.</p>
        <div class="footer">
          <button type="button" data-action="cancel">Cancel</button>
          <button type="button" class="primary" data-action="save">Save</button>
        </div>
      </div>
    `;

    wrap.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      if (target === wrap) {
        wrap.remove();
        return;
      }

      const action = target.getAttribute("data-action");
      if (action === "cancel") {
        wrap.remove();
        return;
      }

      if (action === "save") {
        const next = {
          baseUrl: readInputText(`${APP}-base-url`, DEFAULT_SETTINGS.baseUrl),
          apiKey: readInputText(`${APP}-api-key`, ""),
          model: readInputText(`${APP}-model`, DEFAULT_SETTINGS.model),
          maxRules: clampNumber(readInputNumber(`${APP}-max-rules`, DEFAULT_SETTINGS.maxRules), 3, 8),
          timeoutMs: clampNumber(readInputNumber(`${APP}-timeout`, DEFAULT_SETTINGS.timeoutMs), 5000, 120000),
          includeFromAsSecondary: readCheckbox(`${APP}-include-from`),
        };
        saveSettings(next);
        setStatus("Settings saved.");
        wrap.remove();
        return;
      }

      const preset = target.getAttribute("data-preset");
      if (!preset) return;

      if (preset === "openrouter-free") {
        setInputValue(`${APP}-base-url`, "https://openrouter.ai/api/v1");
        setInputValue(`${APP}-model`, "openrouter/free");
      }
      if (preset === "omy-kimi") {
        setInputValue(`${APP}-model`, "opencode/kimi-k2.5-free");
      }
      if (preset === "omy-minimax") {
        setInputValue(`${APP}-model`, "opencode/minimax-m2.5-free");
      }
    });

    document.body.appendChild(wrap);
  }

  function escapeHtml(value) {
    return String(value || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function getInput(id) {
    return document.getElementById(id);
  }

  function setInputValue(id, value) {
    const input = getInput(id);
    if (input instanceof HTMLInputElement) input.value = value;
  }

  function readInputText(id, fallback) {
    const input = getInput(id);
    if (!(input instanceof HTMLInputElement)) return fallback;
    return String(input.value || "").trim();
  }

  function readInputNumber(id, fallback) {
    const input = getInput(id);
    if (!(input instanceof HTMLInputElement)) return fallback;
    const num = Number(input.value);
    return Number.isFinite(num) ? num : fallback;
  }

  function readCheckbox(id) {
    const input = getInput(id);
    return input instanceof HTMLInputElement ? !!input.checked : false;
  }

  function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, Math.floor(value)));
  }

  function boot() {
    injectStyles();
    ensureDock();
    ensurePanel();

    if (typeof GM_registerMenuCommand === "function") {
      GM_registerMenuCommand("Gmail AI Filter Suggester: Settings", openSettingsModal);
    }

    setInterval(() => {
      ensureDock();
      ensurePanel();
    }, 2500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
