(function () {
  "use strict";

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function getSecUidAsync() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: "getSecUid" }, (response) => {
        resolve(response?.secUid ?? null);
      });
    });
  }

  async function resolveSecUid() {
    let secUid = await getSecUidAsync();
    if (secUid) return secUid;

    for (let i = 0; i < 12; i++) {
      await sleep(1500);
      secUid = await getSecUidAsync();
      if (secUid) return secUid;
    }
    return null;
  }

  async function fetchRepostPage(cursor, secUid) {
    const params = new URLSearchParams({
      aid: "1988",
      count: "30",
      coverFormat: "2",
      cursor: String(cursor),
      needPinnedItemIds: "true",
      post_item_list_request_type: "0",
      secUid,
    });

    const res = await fetch(
      `https://www.tiktok.com/api/repost/item_list/?${params}`,
      { method: "GET", headers: { accept: "*/*" } }
    );

    const raw = await res.text();
    let json;
    try {
      json = JSON.parse(raw);
    } catch {
      return null;
    }

    if (json.status_code !== 0) return null;

    const items = (json.itemList || []).map((item) => ({
      id: item.id,
      authorName: `@${item.author?.uniqueId ?? "unknown"}`,
      desc: item.desc || "",
      url: `https://www.tiktok.com/@${item.author?.uniqueId ?? ""}/video/${item.id}`,
    }));

    return {
      hasMore: !!json.hasMore,
      nextCursor: json.cursor != null ? String(json.cursor) : null,
      items,
    };
  }

  async function countAllReposts(secUid, onProgress) {
    let cursor = "0";
    let total = 0;
    let page = 1;

    while (true) {
      const result = await fetchRepostPage(cursor, secUid);
      if (!result?.items?.length) break;

      total += result.items.length;
      onProgress?.({ page, total, lastBatch: result.items.length });

      if (!result.hasMore || !result.nextCursor) break;
      cursor = result.nextCursor;
      page += 1;
      await sleep(400);
    }

    return total;
  }

  async function removeRepostItem(itemId, retries = 2) {
    const params = new URLSearchParams({
      aid: "1988",
      item_id: String(itemId),
    });

    const url = `https://www.tiktok.com/tiktok/v1/upvote/delete?${params}`;
    let lastError;

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: "",
        });

        const json = JSON.parse(await res.text());
        if (json.status_code !== 0) {
          throw new Error(JSON.stringify(json));
        }
        return true;
      } catch (error) {
        lastError = error;
        if (attempt < retries) await sleep(2000);
      }
    }

    throw lastError;
  }

  function randomDelayMs(config) {
    const min = Math.max(0, config.delayMin ?? 1);
    const max = Math.max(min, config.delayMax ?? 3);
    const seconds = min + Math.random() * (max - min);
    return seconds * 1000;
  }

  function ensurePanel() {
    const id = "tiktok-unrepost-panel";
    let panel = document.getElementById(id);
    if (panel) return panel;

    panel = document.createElement("div");
    panel.id = id;
    panel.innerHTML = `
      <div class="tu-header">
        <span class="tu-title">TikTok Unrepost</span>
        <button type="button" class="tu-close" aria-label="Cerrar">×</button>
      </div>
      <div class="tu-status" id="tu-status">Preparando…</div>
      <div class="tu-stats" id="tu-stats"></div>
      <div class="tu-actions">
        <button type="button" class="tu-btn tu-pause" id="tu-pause-btn">Pausar</button>
      </div>
    `;

    const style = document.createElement("style");
    style.textContent = `
      #tiktok-unrepost-panel {
        position: fixed;
        top: 16px;
        right: 16px;
        width: 320px;
        max-width: calc(100vw - 32px);
        background: #0d0d0d;
        border: 1px solid #2a2a2a;
        border-left: 3px solid #00f2ea;
        border-radius: 12px;
        box-shadow: 0 12px 40px rgba(0,0,0,0.5);
        z-index: 2147483647;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 13px;
        color: #f2f2f2;
        overflow: hidden;
      }
      #tiktok-unrepost-panel .tu-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 14px;
        background: #161616;
        border-bottom: 1px solid #2a2a2a;
        cursor: move;
        user-select: none;
      }
      #tiktok-unrepost-panel .tu-title {
        font-weight: 600;
        color: #00f2ea;
      }
      #tiktok-unrepost-panel .tu-close {
        background: none;
        border: none;
        color: #888;
        cursor: pointer;
        font-size: 20px;
        line-height: 1;
      }
      #tiktok-unrepost-panel .tu-close:hover { color: #fff; }
      #tiktok-unrepost-panel .tu-status {
        padding: 12px 14px;
        min-height: 20px;
        line-height: 1.4;
      }
      #tiktok-unrepost-panel .tu-stats {
        padding: 0 14px 10px;
        color: #888;
        font-size: 12px;
      }
      #tiktok-unrepost-panel .tu-actions {
        padding: 12px 14px;
        border-top: 1px solid #2a2a2a;
      }
      #tiktok-unrepost-panel .tu-btn {
        padding: 9px 14px;
        border: none;
        border-radius: 8px;
        cursor: pointer;
        font-size: 13px;
        font-weight: 500;
      }
      #tiktok-unrepost-panel .tu-pause {
        background: #ff0050;
        color: #fff;
      }
      #tiktok-unrepost-panel .tu-pause.is-resumed {
        background: #00f2ea;
        color: #0d0d0d;
      }
      #tiktok-unrepost-panel .tu-pause:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    `;

    document.documentElement.appendChild(style);
    document.documentElement.appendChild(panel);

    panel.querySelector(".tu-close").onclick = () => panel.remove();
    makeDraggable(panel);

    return panel;
  }

  function makeDraggable(panel) {
    const header = panel.querySelector(".tu-header");
    header.onmousedown = (event) => {
      event.preventDefault();
      const rect = panel.getBoundingClientRect();
      const startX = event.clientX;
      const startY = event.clientY;
      const startTop = rect.top + window.scrollY;
      const startLeft = rect.left + window.scrollX;

      panel.style.top = `${startTop}px`;
      panel.style.left = `${startLeft}px`;
      panel.style.right = "auto";

      const onMove = (moveEvent) => {
        panel.style.top = `${Math.max(0, startTop + moveEvent.clientY - startY)}px`;
        panel.style.left = `${Math.max(0, startLeft + moveEvent.clientX - startX)}px`;
      };

      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };

      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    };
  }

  function updatePanel(panel, state) {
    const statusEl = panel.querySelector("#tu-status");
    const statsEl = panel.querySelector("#tu-stats");
    const pauseBtn = panel.querySelector("#tu-pause-btn");

    if (statusEl) statusEl.textContent = state.status || "—";

    if (statsEl) {
      const parts = [];
      if (state.total != null) parts.push(`Detectados: ${state.total}`);
      if (state.removed != null) parts.push(`Eliminados: ${state.removed}`);
      if (state.failed != null && state.failed > 0) {
        parts.push(`Fallidos: ${state.failed}`);
      }
      statsEl.textContent = parts.join(" · ");
    }

    if (pauseBtn) {
      pauseBtn.textContent = state.paused ? "Continuar" : "Pausar";
      pauseBtn.classList.toggle("is-resumed", !!state.paused);
      pauseBtn.disabled = !!state.disablePause;
    }
  }

  async function runCount(config) {
    const panel = ensurePanel();
    const state = {
      status: "Identificando tu cuenta…",
      total: 0,
      paused: false,
      disablePause: true,
    };

    updatePanel(panel, state);

    if (config.notLoggedIn) {
      state.status =
        "No has iniciado sesión. Entra a TikTok, inicia sesión y vuelve a intentar.";
      updatePanel(panel, state);
      return { total: 0, error: "not_logged_in" };
    }

    const secUid = await resolveSecUid();
    if (!secUid) {
      state.status = "No se pudo identificar tu cuenta. ¿Estás logueado en TikTok?";
      updatePanel(panel, state);
      return { total: 0, error: "no_sec_uid" };
    }

    state.status = "Contando reposts…";
    updatePanel(panel, state);

    const total = await countAllReposts(secUid, ({ total: runningTotal }) => {
      state.total = runningTotal;
      state.status = `Contando reposts… (${runningTotal} encontrados)`;
      updatePanel(panel, state);
    });

    state.total = total;
    state.status =
      total === 0
        ? "No tienes reposts."
        : `Encontrados ${total} repost${total === 1 ? "" : "s"}.`;
    updatePanel(panel, state);

    chrome.storage.local.set({ lastRepostCount: total, lastCountAt: Date.now() });
    setTimeout(() => panel.remove(), 4000);

    return { total };
  }

  async function runRemoval(config) {
    const panel = ensurePanel();
    const state = {
      status: "Identificando tu cuenta…",
      total: 0,
      removed: 0,
      failed: 0,
      paused: false,
      disablePause: false,
    };

    const pauseBtn = panel.querySelector("#tu-pause-btn");
    pauseBtn.onclick = () => {
      state.paused = !state.paused;
      state.status = state.paused ? "Pausado" : "Reanudando…";
      updatePanel(panel, state);
    };

    updatePanel(panel, state);

    if (config.notLoggedIn) {
      state.status =
        "No has iniciado sesión. Entra a TikTok, inicia sesión y vuelve a intentar.";
      state.disablePause = true;
      updatePanel(panel, state);
      return;
    }

    const secUid = await resolveSecUid();
    if (!secUid) {
      state.status = "No se pudo identificar tu cuenta. ¿Estás logueado en TikTok?";
      state.disablePause = true;
      updatePanel(panel, state);
      return;
    }

    let cursor = "0";
    let page = 1;
    const maxFailures = 5;
    let consecutiveFailures = 0;

    while (true) {
      while (state.paused) await sleep(500);

      state.status = `Listando reposts (página ${page})…`;
      updatePanel(panel, state);

      const result = await fetchRepostPage(cursor, secUid);
      if (!result?.items?.length) {
        state.status =
          state.removed > 0
            ? `Listo. Se eliminaron ${state.removed} repost${state.removed === 1 ? "" : "s"}.`
            : "No hay reposts para eliminar.";
        state.disablePause = true;
        updatePanel(panel, state);
        chrome.storage.local.set({
          lastRepostCount: 0,
          lastCountAt: Date.now(),
        });
        break;
      }

      state.total = (state.total || 0) + result.items.length;
      state.status = `Eliminando ${result.items.length} reposts de la página ${page}…`;
      updatePanel(panel, state);

      for (const item of result.items) {
        while (state.paused) await sleep(500);

        try {
          await removeRepostItem(item.id);
          consecutiveFailures = 0;
          state.removed += 1;
          state.status = `Eliminado: ${item.authorName}`;
          updatePanel(panel, state);
        } catch (error) {
          console.error("Error eliminando repost", item.id, error);
          consecutiveFailures += 1;
          state.failed += 1;
          state.status = `Error al eliminar ${item.id}`;
          updatePanel(panel, state);

          if (consecutiveFailures >= maxFailures) {
            state.paused = true;
            state.disablePause = true;
            state.status = `Detenido: ${maxFailures} fallos seguidos. Revisa tu conexión o espera un momento.`;
            updatePanel(panel, state);
            return;
          }
        }

        await sleep(randomDelayMs(config));
      }

      if (!result.hasMore || !result.nextCursor) {
        state.status = `Listo. Se eliminaron ${state.removed} repost${state.removed === 1 ? "" : "s"}.`;
        state.disablePause = true;
        updatePanel(panel, state);
        chrome.storage.local.set({
          lastRepostCount: Math.max(0, state.total - state.removed),
          lastCountAt: Date.now(),
        });
        break;
      }

      cursor = result.nextCursor;
      page += 1;
      await sleep(Math.max(0, (config.pagePauseSeconds ?? 3)) * 1000);
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action === "countReposts") {
      runCount(message.config || {})
        .then((result) => sendResponse({ ok: true, ...result }))
        .catch((error) =>
          sendResponse({ ok: false, error: error.message || String(error) })
        );
      return true;
    }

    if (message.action === "removeReposts") {
      runRemoval(message.config || {})
        .then(() => sendResponse({ ok: true }))
        .catch((error) =>
          sendResponse({ ok: false, error: error.message || String(error) })
        );
      return true;
    }

    return false;
  });
})();
