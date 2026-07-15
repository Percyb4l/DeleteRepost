function getSecUidInPage() {
  try {
    const data = window.__$UNIVERSAL_DATA$__;
    if (!data || !data.__DEFAULT_SCOPE__) return null;
    const ctx = data.__DEFAULT_SCOPE__["webapp.app-context"];
    if (!ctx || !ctx.user) return null;
    return ctx.user.secUid || null;
  } catch {
    return null;
  }
}

async function getSecUidFromTab(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: getSecUidInPage,
  });
  return results?.[0]?.result ?? null;
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "getSecUid") {
    const tabId = sender.tab?.id;
    if (!tabId) {
      sendResponse({ secUid: null });
      return false;
    }

    getSecUidFromTab(tabId)
      .then((secUid) => sendResponse({ secUid }))
      .catch(() => sendResponse({ secUid: null }));

    return true;
  }

  if (request.action === "openTikTokAndRun") {
    const { mode, config } = request;

    chrome.tabs.create({ url: "https://www.tiktok.com/", active: true }, (tab) => {
      const tabId = tab.id;

      const onUpdated = (id, info) => {
        if (id !== tabId || info.status !== "complete") return;
        chrome.tabs.onUpdated.removeListener(onUpdated);

        setTimeout(async () => {
          const tabInfo = await chrome.tabs.get(tabId);
          const url = tabInfo.url || "";
          const notLoggedIn =
            /\/foryou(\?|$)/i.test(url) || /\/login(\?|$|\/)/i.test(url);

          for (let attempt = 0; attempt < 5; attempt++) {
            try {
              await chrome.tabs.sendMessage(tabId, {
                action: mode,
                config: { ...config, notLoggedIn },
              });
              break;
            } catch {
              await new Promise((r) => setTimeout(r, 800));
            }
          }
        }, 3000);
      };

      chrome.tabs.onUpdated.addListener(onUpdated);
    });

    sendResponse({ ok: true });
    return false;
  }

  return false;
});
