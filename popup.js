const statusText = document.getElementById("status-text");
const countCard = document.getElementById("count-card");
const countNumber = document.getElementById("count-number");
const btnCount = document.getElementById("btn-count");
const btnRemove = document.getElementById("btn-remove");
const delayMinInput = document.getElementById("delay-min");
const delayMaxInput = document.getElementById("delay-max");

function setStatus(text) {
  statusText.textContent = text;
}

function setBusy(isBusy) {
  btnCount.disabled = isBusy;
  btnRemove.disabled = isBusy || !lastCount;
}

let lastCount = 0;

function getConfig() {
  const delayMin = Number(delayMinInput.value) || 1;
  const delayMax = Number(delayMaxInput.value) || 3;
  return {
    delayMin: Math.min(delayMin, delayMax),
    delayMax: Math.max(delayMin, delayMax),
    pagePauseSeconds: 3,
  };
}

async function saveSettings() {
  await chrome.storage.local.set({
    delayMin: Number(delayMinInput.value) || 1,
    delayMax: Number(delayMaxInput.value) || 3,
  });
}

async function loadSettings() {
  const stored = await chrome.storage.local.get([
    "delayMin",
    "delayMax",
    "lastRepostCount",
    "lastCountAt",
  ]);

  if (stored.delayMin != null) delayMinInput.value = stored.delayMin;
  if (stored.delayMax != null) delayMaxInput.value = stored.delayMax;

  if (stored.lastRepostCount != null) {
    showCount(stored.lastRepostCount);
    setStatus("Último conteo guardado. Puedes volver a detectar o eliminar.");
  }
}

function showCount(total) {
  lastCount = total;
  countNumber.textContent = String(total);
  countCard.hidden = false;
  btnRemove.disabled = total <= 0;
}

async function getActiveTikTokTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url && tab.url.includes("tiktok.com")) {
    return tab;
  }
  return null;
}

async function sendToTikTok(action) {
  const config = getConfig();
  await saveSettings();

  let tab = await getActiveTikTokTab();

  if (!tab) {
    setStatus("Abriendo TikTok…");
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { action: "openTikTokAndRun", mode: action, config },
        () => resolve({ openedNewTab: true })
      );
    });
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action, config });
    return response;
  } catch {
    setStatus("Recargando TikTok…");
    await chrome.tabs.reload(tab.id);
    await new Promise((r) => setTimeout(r, 2500));

    try {
      return await chrome.tabs.sendMessage(tab.id, { action, config });
    } catch (error) {
      throw new Error(
        "No se pudo conectar con TikTok. Recarga la página e inténtalo de nuevo."
      );
    }
  }
}

btnCount.addEventListener("click", async () => {
  setBusy(true);
  setStatus("Detectando reposts…");

  try {
    const response = await sendToTikTok("countReposts");

    if (response?.openedNewTab) {
      setStatus("Se abrió TikTok. Inicia sesión si hace falta y vuelve a detectar.");
      return;
    }

    if (!response?.ok) {
      throw new Error(response?.error || "Error al detectar reposts");
    }

    showCount(response.total ?? 0);
    setStatus(
      response.total > 0
        ? `Se encontraron ${response.total} reposts.`
        : "No tienes reposts."
    );
  } catch (error) {
    setStatus(error.message || "Error al detectar reposts");
  } finally {
    setBusy(false);
  }
});

btnRemove.addEventListener("click", async () => {
  if (lastCount <= 0) return;

  const confirmed = confirm(
    `¿Eliminar ${lastCount} repost${lastCount === 1 ? "" : "s"}? Esta acción no se puede deshacer.`
  );
  if (!confirmed) return;

  setBusy(true);
  setStatus("Eliminando reposts… No cierres la pestaña de TikTok.");

  try {
    const response = await sendToTikTok("removeReposts");

    if (response?.openedNewTab) {
      setStatus("Se abrió TikTok. Inicia sesión y pulsa Eliminar de nuevo.");
      return;
    }

    if (response?.ok === false) {
      throw new Error(response.error || "Error al eliminar reposts");
    }

    showCount(0);
    setStatus("Proceso iniciado. Mira el panel flotante en TikTok.");
    window.close();
  } catch (error) {
    setStatus(error.message || "Error al eliminar reposts");
  } finally {
    setBusy(false);
  }
});

loadSettings();
