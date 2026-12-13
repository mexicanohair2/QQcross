(() => {
  "use strict";

  const API = "https://quantum-ai-chat-api.qq-ai-cloud.workers.dev";
  const STORE_PREFIX = "qqcross.quantum-ai.chat.v1.";
  const MAX_HISTORY = 80;
  const MAX_IMAGE_CHARS = 1_400_000;
  const REQUEST_TIMEOUT_MS = 90_000;

  const state = {
    userId: "",
    token: "",
    supabase: null,
    messages: [],
    memory: "",
    memoryCloudSync: false,
    cloudPreferences: [],
    quota: null,
    imageDataUrl: "",
    imageName: "",
    busy: false,
    ready: false,
    error: ""
  };

  const byId = (id) => document.getElementById(id);
  let connectSequence = 0;

  function escapeText(value) {
    return String(value ?? "");
  }

  function markup() {
    return `
      <section class="qq-quantum-ai" aria-label="Облачко">
        <header class="qq-quantum-head">
          <div>
            <h2>Облачко</h2>
            <p>Я помогу с вопросами, идеями и учёбой.</p>
          </div>
          <span class="qq-quantum-status" id="qqQuantumStatus" role="status">Проверяем подключение…</span>
        </header>
        <details class="qq-cloud-memory"><summary>Память Облачка</summary><p>Сохраняй предпочтения и заметки, которые помогут мне лучше отвечать. Не записывай пароли и секретные данные.</p><label class="qq-cloud-memory-sync"><input type="checkbox" id="qqQuantumMemorySync" disabled> Сохранять память в аккаунте</label><textarea id="qqQuantumMemory" rows="2" maxlength="1200" placeholder="Например: предпочитаю короткие объяснения…" disabled></textarea><div><button type="button" class="qq-cloud-memory-save" id="qqQuantumSaveMemory" disabled>Сохранить</button><button type="button" class="qq-cloud-memory-clear" id="qqQuantumClearMemory" disabled>Очистить</button></div><small id="qqQuantumMemoryStatus">Память доступна после входа в аккаунт.</small></details>
        <div class="qq-quantum-messages" id="qqQuantumMessages" aria-live="polite">
          <div class="qq-quantum-welcome">
            <div class="qq-quantum-mark">☁</div>
            <b>Привет! Я Облачко.</b>
            <span>Можешь задавать вопросы, обсуждать идеи, просить объяснить тему или прикрепить фотографию.</span>
          </div>
        </div>
        <div class="qq-quantum-error" id="qqQuantumError" role="alert" hidden></div>
        <form class="qq-quantum-composer" id="qqQuantumForm">
          <div class="qq-quantum-attachment" id="qqQuantumAttachment" hidden></div>
          <textarea id="qqQuantumPrompt" rows="2" maxlength="1800" placeholder="Напиши сообщение…" aria-label="Сообщение Облачко" disabled></textarea>
          <div class="qq-quantum-composer-actions">
            <button type="button" class="qq-cloud-tool" id="qqQuantumSearch">Поиск</button><button type="button" class="qq-cloud-tool" id="qqQuantumWiki">Википедия</button><button type="button" class="qq-cloud-tool" id="qqQuantumVoice">🎙 Голос</button>
            <label class="qq-quantum-photo" for="qqQuantumFile">＋ Фото</label>
            <input id="qqQuantumFile" type="file" accept="image/jpeg,image/png,image/webp" hidden disabled>
            <span class="qq-quantum-hint">Enter — отправить · Shift + Enter — новая строка</span>
            <button class="btn primary" id="qqQuantumSend" type="submit" disabled>Отправить</button>
          </div>
        </form>
      </section>`;
  }

  function setStatus(text, kind = "") {
    const node = byId("qqQuantumStatus");
    if (!node) return;
    node.textContent = text;
    node.dataset.state = kind;
    window.QQCloudCompanion?.setMood?.(kind === "loading" ? "thinking" : kind === "ready" ? "happy" : kind === "warning" ? "worried" : "awake");
  }

  function setError(message) {
    state.error = String(message || "");
    const node = byId("qqQuantumError");
    if (!node) return;
    node.textContent = state.error;
    node.hidden = !state.error;
  }

  function setComposerEnabled(enabled) {
    const prompt = byId("qqQuantumPrompt");
    const file = byId("qqQuantumFile");
    const send = byId("qqQuantumSend");
    if (prompt) prompt.disabled = !enabled || state.busy;
    if (file) file.disabled = !enabled || state.busy;
    if (send) send.disabled = !enabled || state.busy || (!prompt?.value.trim() && !state.imageDataUrl);
  }

  function formatReset(value) {
    if (!value) return "00:00 UTC";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "00:00 UTC";
    return date.toLocaleString("ru-RU", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  }

  function renderQuota() {
    const node = byId("qqQuantumQuota");
    if (!node) return;
    if (!state.quota) {
      node.textContent = "Ресурс Облачка: ожидает подключения";
      return;
    }
    const remaining = Math.max(0, Number(state.quota.remaining) || 0);
    const limit = Math.max(1, Number(state.quota.limit) || 10000);
    const percent = Math.max(0, Math.min(100, remaining / limit * 100));
    node.innerHTML = `
      <div class="qq-quantum-quota-copy"><b>${remaining.toLocaleString("ru-RU")} / ${limit.toLocaleString("ru-RU")} нейронов</b><span>Сброс: ${formatReset(state.quota.resetsAt)}</span></div>
      <span class="qq-quantum-quota-track"><i style="width:${percent}%"></i></span>`;
  }

  function renderMessages() {
    const host = byId("qqQuantumMessages");
    if (!host) return;
    host.replaceChildren();
    if (!state.messages.length) {
      const welcome = document.createElement("div");
      welcome.className = "qq-quantum-welcome";
      const mark = document.createElement("div");
      mark.className = "qq-quantum-mark";
      mark.textContent = "☁";
      const title = document.createElement("b");
      title.textContent = "Привет! Я Облачко.";
      const description = document.createElement("span");
      description.textContent = "Задай вопрос, обсуди идею или прикрепи изображение.";
      welcome.append(mark, title, description);
      host.append(welcome);
      return;
    }
    for (const message of state.messages) {
      const row = document.createElement("article");
      row.className = "qq-quantum-message " + (message.role === "user" ? "is-user" : "is-assistant");
      const label = document.createElement("span");
      label.className = "qq-quantum-message-label";
      label.textContent = message.role === "user" ? "Ты" : "Облачко";
      const body = document.createElement("p");
      body.textContent = escapeText(message.content);
      row.append(label, body);
      if (message.hasImage) {
        const attachment = document.createElement("small");
        attachment.className = "qq-quantum-image-note";
        attachment.textContent = "Прикреплено изображение";
        row.append(attachment);
      }
      if (Array.isArray(message.sources) && message.sources.length) {
        const sources = document.createElement("div");
        sources.className = "qq-quantum-sources";
        for (const source of message.sources.slice(0, 6)) {
          if (!source || !/^https?:\/\//i.test(source.url || "")) continue;
          const link = document.createElement("a");
          link.href = source.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = source.title || source.url;
          sources.append(link);
        }
        row.append(sources);
      }
      host.append(row);
    }
    host.scrollTop = host.scrollHeight;
  }

  function storageKey() {
    return STORE_PREFIX + state.userId;
  }

  function memoryKey() {
    return "qqcross.cloud.memory.v1." + state.userId;
  }

  async function loadMemory() {
    try { state.memory = state.userId ? String(localStorage.getItem(memoryKey()) || "").slice(0, 1200) : ""; }
    catch { state.memory = ""; }
    state.memoryCloudSync = false;
    state.cloudPreferences = [];
    if (!state.supabase || !state.userId || !state.token) return;
    try {
      const { data, error } = await state.supabase.from("qq_ai_preferences")
        .select("memory_enabled,learned_preferences").eq("user_id", state.userId).maybeSingle();
      if (error) throw error;
      state.cloudPreferences = Array.isArray(data?.learned_preferences) ? data.learned_preferences : [];
      if (data?.memory_enabled) {
        const note = state.cloudPreferences.find(item => item && typeof item === "object" && item.type === "qqcross_companion_note");
        state.memory = typeof note?.text === "string" ? note.text.slice(0, 1200) : "";
        state.memoryCloudSync = true;
        try { if (state.memory) localStorage.setItem(memoryKey(), state.memory); else localStorage.removeItem(memoryKey()); } catch {}
      }
    } catch (error) {
      console.warn("Cloud memory could not be loaded:", error);
    }
  }

  function cloudPreferencesWithNote(memoryText) {
    const existing = Array.isArray(state.cloudPreferences) ? state.cloudPreferences : [];
    const preserved = existing.filter(item => !(item && typeof item === "object" && item.type === "qqcross_companion_note"));
    if (memoryText) preserved.push({ type: "qqcross_companion_note", text: memoryText });
    return preserved;
  }

  async function persistCloudMemory(memoryEnabled, memoryText) {
    if (!state.supabase || !state.userId || !state.token) throw new Error("No authenticated session");
    const preferences = cloudPreferencesWithNote(memoryText);
    const { error } = await state.supabase.from("qq_ai_preferences").upsert({
      user_id: state.userId,
      memory_enabled: memoryEnabled,
      learned_preferences: preferences,
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id" });
    if (error) throw error;
    state.cloudPreferences = preferences;
  }

  function renderMemory() {
    const field = byId("qqQuantumMemory");
    const status = byId("qqQuantumMemoryStatus");
    const save = byId("qqQuantumSaveMemory");
    const clear = byId("qqQuantumClearMemory");
    const sync = byId("qqQuantumMemorySync");
    const enabled = !!state.userId && !!state.token && !state.userId.startsWith("local-");
    if (field) { field.disabled = !enabled; if (field.value !== state.memory) field.value = state.memory; }
    if (save) save.disabled = !enabled;
    const hasCloudNote = state.cloudPreferences.some(item => item && typeof item === "object" && item.type === "qqcross_companion_note");
    if (clear) clear.disabled = !enabled || (!state.memory && !hasCloudNote);
    if (sync) { sync.disabled = !enabled; sync.checked = !!state.memoryCloudSync; }
    if (status) status.textContent = !enabled ? "Память доступна после входа в аккаунт." :
      state.memoryCloudSync ? "Синхронизация с аккаунтом включена." : "Память хранится на этом устройстве; сохранение в аккаунте выключено.";
  }

  async function saveMemory() {
    const field = byId("qqQuantumMemory");
    if (!field || !state.userId || !state.token || state.userId.startsWith("local-")) return;
    state.memory = field.value.trim().slice(0, 1200);
    try { if (state.memory) localStorage.setItem(memoryKey(), state.memory); else localStorage.removeItem(memoryKey()); }
    catch { setError("Не удалось сохранить память в браузере. Возможно, хранилище переполнено."); return; }
    if (state.memoryCloudSync && state.supabase) {
      try {
        await persistCloudMemory(true, state.memory);
      } catch {
        setError("Не удалось синхронизировать память. Локальная копия сохранена.");
        return;
      }
    }
    renderMemory();
    const status = byId("qqQuantumMemoryStatus");
    if (status) status.textContent = state.memoryCloudSync ? "Память синхронизирована с аккаунтом." : "Память сохранена в этом браузере.";
  }

  function loadMessages() {
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey()) || "[]");
      state.messages = Array.isArray(parsed)
        ? parsed.filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
            .slice(-MAX_HISTORY).map((item) => ({
              role: item.role,
              content: item.content.slice(0, 6000),
              sources: Array.isArray(item.sources) ? item.sources.slice(0, 6) : [],
              hasImage: item.hasImage === true
            }))
        : [];
    } catch {
      state.messages = [];
    }
  }

  function saveMessages() {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(state.messages.slice(-MAX_HISTORY)));
    } catch (error) {
      console.warn("Облачко chat history could not be saved:", error);
    }
  }

  async function apiRequest(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (state.supabase && state.userId) {
      const sessionResult = await state.supabase.auth.getSession();
      if (sessionResult.error) throw new Error("Похоже, нужно снова войти в QQCross.");
      const session = sessionResult.data?.session;
      if (!session?.access_token || session.user?.id !== state.userId) {
        throw new Error("Похоже, нужно снова войти в QQCross.");
      }
      state.token = session.access_token;
    }
    if (state.token) headers.Authorization = "Bearer " + state.token;
    if (options.body) headers["Content-Type"] = "application/json";

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(API + path, {
        ...options,
        headers,
        signal: controller.signal,
        cache: "no-store"
      });
      let data = {};
      try { data = await response.json(); } catch {}
      if (!response.ok) throw new Error(data.error || "Облачко временно недоступна.");
      return data;
    } catch (error) {
      if (error?.name === "AbortError") {
        throw new Error("Облачко пока не отвечает. Попробуй немного позже.");
      }
      if (error instanceof TypeError) throw new Error("Не удалось отправить вопрос. Проверь подключение к интернету и попробуй снова.");
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function refreshQuota() {
    const data = await apiRequest("/api/balance");
    state.quota = data.quota || null;
    renderQuota();
  }

  async function connect(context) {
    const sequence = ++connectSequence;
    const nextUserId = String(context.userId || "");
    if (state.userId !== nextUserId) {
      state.messages = [];
      state.imageDataUrl = "";
      state.imageName = "";
      state.memory = "";
      state.memoryCloudSync = false;
      state.cloudPreferences = [];
      state.busy = false;
      renderMessages();
      renderAttachment();
    }
    state.supabase = context.supabase;
    state.userId = nextUserId;
    state.ready = false;
    state.quota = null;
    state.token = "";
    renderQuota();
    renderMemory();

    if (!state.supabase || !state.userId || state.userId.startsWith("local-")) {
      state.messages = [];
      renderMessages();
      setStatus("Нужен аккаунт", "warning");
      setError("Чтобы поговорить с Облачком, войди в аккаунт QQCross.");
      window.QQCloudCompanion?.showReply?.("Чтобы поговорить со мной, сначала войди в аккаунт QQCross.");
      renderQuota();
      setComposerEnabled(false);
      return;
    }

    let session;
    try {
      const result = await state.supabase.auth.getSession();
      if (sequence !== connectSequence) return;
      if (result.error) throw result.error;
      session = result.data?.session;
    } catch {
      if (sequence !== connectSequence) return;
      state.messages = [];
      renderMessages();
      setStatus("Нет авторизации", "warning");
      setError("Не удалось проверить вход. Войди в аккаунт и попробуй снова.");
      window.QQCloudCompanion?.showReply?.("Не получилось проверить вход. Попробуй войти в QQCross ещё раз.");
      setComposerEnabled(false);
      return;
    }

    if (sequence !== connectSequence) return;
    const user = session?.user;
    if (!session?.access_token || !user?.id || user.id !== state.userId ||
        user.is_anonymous === true || !(user.email_confirmed_at || user.confirmed_at)) {
      state.messages = [];
      renderMessages();
      setStatus("Подтверди почту", "warning");
      setError("Для общения с Облачком нужен аккаунт QQCross с подтверждённой почтой.");
      window.QQCloudCompanion?.showReply?.("Для общения со мной нужен аккаунт QQCross с подтверждённой почтой.");
      setComposerEnabled(false);
      return;
    }

    state.token = session.access_token;
    loadMessages();
    await loadMemory();
    renderMemory();
    renderMessages();
    setError("");

    try {
      const health = await fetch(API + "/health", { cache: "no-store" });
      if (sequence !== connectSequence) return;
      if (!health.ok) throw new Error("Worker unavailable");
      await refreshQuota();
      if (sequence !== connectSequence) return;
      state.ready = true;
      setStatus("В сети", "ready");
      setError("");
      renderMessages();
      setComposerEnabled(true);
      if(!document.querySelector(".qq-cloud-chat-overlay")?.hidden)byId("qqQuantumPrompt")?.focus({preventScroll:true});
    } catch {
      if (sequence !== connectSequence) return;
      state.ready = false;
      setStatus("Облачко отдыхает", "warning");
      setError("Облачко пока не может ответить. Попробуй немного позже.");
      window.QQCloudCompanion?.showReply?.("Я пока не могу ответить. Попробуй немного позже.");
      setComposerEnabled(false);
    }
  }

  async function compressImage(file) {
    if (!file || !/^image\/(?:jpeg|png|webp)$/i.test(file.type)) {
      throw new Error("Выбери изображение JPG, PNG или WebP.");
    }
    if (typeof createImageBitmap !== "function") {
      throw new Error("Этот браузер не поддерживает обработку изображений. Обнови браузер.");
    }
    const bitmap = await createImageBitmap(file);
    const maxSide = 1280;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Не удалось обработать изображение.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();

    let dataUrl = "";
    for (const quality of [0.82, 0.72, 0.62, 0.52]) {
      dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= MAX_IMAGE_CHARS) break;
    }
    if (dataUrl.length > MAX_IMAGE_CHARS) throw new Error("Изображение слишком большое. Попробуй фотографию меньшего размера.");
    return dataUrl;
  }

  function renderAttachment() {
    const host = byId("qqQuantumAttachment");
    if (!host) return;
    host.replaceChildren();
    host.hidden = !state.imageDataUrl;
    if (!state.imageDataUrl) return;
    const image = document.createElement("img");
    image.src = state.imageDataUrl;
    image.alt = "Предпросмотр прикреплённого изображения";
    const name = document.createElement("span");
    name.textContent = state.imageName || "Изображение";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "qq-quantum-remove-image";
    remove.textContent = "Убрать";
    remove.addEventListener("click", () => {
      state.imageDataUrl = "";
      state.imageName = "";
      renderAttachment();
      setComposerEnabled(state.ready);
    });
    host.append(image, name, remove);
  }

  async function sendMessage() {
    const prompt = byId("qqQuantumPrompt");
    const text = prompt?.value.trim() || "";
    if ((!text && !state.imageDataUrl) || !state.ready || state.busy) return;

    const requestUserId = state.userId;
    state.busy = true;
    setError("");
    const userMessage = {
      role: "user",
      content: text || "Проанализируй прикреплённое изображение.",
      hasImage: !!state.imageDataUrl
    };
    state.messages.push(userMessage);
    state.messages = state.messages.slice(-MAX_HISTORY);
    renderMessages();
    if (prompt) prompt.value = "";
    setComposerEnabled(false);
    window.QQCloudCompanion?.hideInput?.();
    const imageDataUrl = state.imageDataUrl;
    setStatus("Облачко думает…", "loading");

    try {
      const data = await apiRequest("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: (() => { const history = state.messages.slice(state.memory ? -7 : -8).map(({ role, content }) => ({ role, content })); if (state.memory) history.unshift({ role: "user", content: "Сохранённая память, которую пользователь попросил учитывать: " + state.memory }); return history; })(),
          ...(imageDataUrl ? { imageDataUrl } : {})
        })
      });
      if (requestUserId !== state.userId) return;
      state.messages.push({
        role: "assistant",
        content: String(data.reply || "Ответ не получен."),
        sources: Array.isArray(data.sources) ? data.sources : []
      });
      state.messages = state.messages.slice(-MAX_HISTORY);
      state.quota = data.quota || state.quota;
      saveMessages();
      renderMessages();
      renderQuota();
      window.QQCloudCompanion?.showReply?.(String(data.reply || "Ответ не получен."), data.sources);
      setStatus("В сети", "ready");
      state.imageDataUrl = "";
      state.imageName = "";
      renderAttachment();
    } catch (error) {
      if (requestUserId !== state.userId) return;
      state.messages.pop();
      renderMessages();
      if (prompt) prompt.value = text;
      const friendlyError = error?.message || "Не удалось получить ответ. Попробуй ещё раз.";
      setError(friendlyError);
      window.QQCloudCompanion?.showReply?.(friendlyError);

      // A failed turn must not leave a stale reserved balance visible.
      let quotaUpdated = false;
      try {
        await refreshQuota();
        quotaUpdated = true;
      } catch {}
      if (requestUserId !== state.userId) return;
      setStatus(quotaUpdated ? "В сети" : "Баланс не обновлён", quotaUpdated ? "ready" : "warning");
    } finally {
      if (requestUserId === state.userId) {
        state.busy = false;
        setComposerEnabled(state.ready);
      }
    }
  }

  function bind(context) {
    const root = document.querySelector(".qq-quantum-ai");
    if (!root) return;
    const form = byId("qqQuantumForm");
    const prompt = byId("qqQuantumPrompt");
    const file = byId("qqQuantumFile");
    const memoryField = byId("qqQuantumMemory");
    const memorySave = byId("qqQuantumSaveMemory");
    const memoryClear = byId("qqQuantumClearMemory");
    const memorySync = byId("qqQuantumMemorySync");
    const searchButton = byId("qqQuantumSearch");
    const wikiButton = byId("qqQuantumWiki");
    const voiceButton = byId("qqQuantumVoice");
    if (memorySave) memorySave.onclick = saveMemory;
    if (memoryClear) memoryClear.onclick = async () => {
      state.memory = "";
      try { localStorage.removeItem(memoryKey()); } catch {}
      const hasCloudNote = state.cloudPreferences.some(item => item && typeof item === "object" && item.type === "qqcross_companion_note");
      if (state.supabase && state.token && (state.memoryCloudSync || hasCloudNote)) {
        try {
          await persistCloudMemory(state.memoryCloudSync, "");
        } catch { setError("Не удалось очистить облачную копию памяти."); }
      }
      renderMemory();
      const status = byId("qqQuantumMemoryStatus");
      if (status) status.textContent = "Память очищена.";
    };
    if (memoryField) memoryField.oninput = () => { if (memorySave) memorySave.disabled = !state.userId || !memoryField.value.trim(); };
    if (memorySync) memorySync.onchange = async () => {
      const previous = state.memoryCloudSync;
      state.memoryCloudSync = memorySync.checked;
      memorySync.disabled = true;
      try {
        if (state.memoryCloudSync && !state.memory) {
          const previousNote = state.cloudPreferences.find(item => item && typeof item === "object" && item.type === "qqcross_companion_note");
          if (typeof previousNote?.text === "string") {
            state.memory = previousNote.text.slice(0, 1200);
            try { localStorage.setItem(memoryKey(), state.memory); } catch {}
          }
        }
        await persistCloudMemory(state.memoryCloudSync, state.memory);
        const status = byId("qqQuantumMemoryStatus");
        if (status) status.textContent = state.memoryCloudSync ? "Память синхронизируется с аккаунтом." : "Синхронизация выключена; запись в аккаунте сохранена.";
      } catch {
        state.memoryCloudSync = previous;
        memorySync.checked = previous;
        setError("Не удалось изменить настройку синхронизации памяти.");
      } finally { renderMemory(); }
    };
    if (searchButton) searchButton.onclick = () => prefill("Найди актуальную информацию в интернете, сопоставь надёжные источники и приложи ссылки: ");
    if (wikiButton) wikiButton.onclick = () => prefill("Найди информацию именно в Википедии: используй поиск по сайту ru.wikipedia.org, кратко объясни найденное и приложи ссылку на статью: ");
    if (voiceButton) {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition) { voiceButton.disabled = true; voiceButton.title = "Голосовой ввод не поддерживается этим браузером."; }
      else voiceButton.onclick = () => {
        if (state.busy) return;
        const recognition = new Recognition();
        recognition.lang = "ru-RU"; recognition.interimResults = false; recognition.maxAlternatives = 1;
        recognition.onstart = () => { voiceButton.textContent = "Слушаю…"; voiceButton.disabled = true; };
        recognition.onresult = event => { const spoken = event.results?.[0]?.[0]?.transcript || ""; if (prompt && spoken) { prompt.value = [prompt.value.trim(), spoken].filter(Boolean).join(" "); setComposerEnabled(state.ready); } };
        recognition.onerror = () => setError("Не удалось распознать речь. Проверь разрешение микрофона и попробуй ещё раз.");
        recognition.onend = () => { voiceButton.textContent = "🎙 Голос"; voiceButton.disabled = false; };
        try { recognition.start(); } catch { voiceButton.disabled = false; voiceButton.textContent = "🎙 Голос"; setError("Не удалось запустить голосовой ввод."); }
      };
    }
    if (form) form.onsubmit = (event) => { event.preventDefault(); sendMessage(); };
    if (prompt) {
      prompt.oninput = () => setComposerEnabled(state.ready);
      prompt.onkeydown = (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          sendMessage();
        }
      };
    }
    if (file) file.onchange = async () => {
      const selected = file.files?.[0];
      if (!selected) return;
      setError("");
      try {
        state.imageDataUrl = await compressImage(selected);
        state.imageName = selected.name || "Изображение";
        renderAttachment();
        setComposerEnabled(state.ready);
      } catch (error) {
        setError(error?.message || "Не удалось прикрепить изображение.");
      } finally {
        file.value = "";
      }
    };
    connect(context);
  }

  function prefill(value) {
    const prompt = byId("qqQuantumPrompt");
    if (!prompt) return;
    prompt.value = String(value || "").slice(0, 1800);
    prompt.focus();
    setComposerEnabled(state.ready);
  }

  window.QQQuantumAI = { markup, bind, prefill, focus(){const prompt=byId("qqQuantumPrompt");if(prompt&&!prompt.disabled)prompt.focus({preventScroll:true});} };
})();