t canexport default async function run(page, ui) {
  // Minimal bridge stub so renderer.js can wire the menu (headless has no preload).
  await page.addInitScript(() => {
    const noop = () => {};
    const L = () => noop;
    const data = {
      models: ['qwen2.5vl:7b'], selected: 'auto', error: '',
      llamaModels: [], llamaError: 'fetch failed', llamaServerUrl: 'http://127.0.0.1:8080',
      openAiModels: [], openAiError: '', openAiKeyStatus: { hasKey: false, source: 'none', preview: '' }
    };
    window.agent = {
      onOpenLlamaChat: L, onNewChat: L, onTool: L, onProgress: L, onFileChange: L,
      onOpenUrl: L, onMoveCursor: L, onTypeText: L, onHideCursor: L, onPressKey: L,
      onDocumentEdit: L, onPageQuery: L, onClickSearch: L,
      listModels: async () => data, setModel: async n => n,
      getOpenAiKeyStatus: async () => data.openAiKeyStatus,
      listChats: async () => [], listOutputs: async () => [], setApprovalMode: async m => m
    };
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.evaluate(() => document.getElementById('modelBtn').click());
  await page.waitForFunction(
    () => !document.getElementById('modelMenu').classList.contains('hidden'),
    null, { timeout: 4000 }
  );
  await page.waitForTimeout(800);
  const menu = await page.evaluate(() => ({
    headings: [...document.querySelectorAll('#modelMenu .model-menu-heading')].map(h => h.textContent),
    configure: [...document.querySelectorAll('#modelMenu .model-menu-configure')].map(b => b.textContent)
  }));
  // Click the ChatGPT key button and confirm the dialog opens.
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('#modelMenu .model-menu-configure')]
      .find(b => /ChatGPT API key/.test(b.textContent));
    if (btn) btn.click();
  });
  await page.waitForTimeout(400);
  const dialogOpen = await page.evaluate(() => document.getElementById('openAiKeyDialog').open);
  await page.screenshot({ path: 'C:/Users/dexin/Downloads/local-agent-app/Local Agent Outputs/verify-cachefix.png' });
  return { menu, dialogOpen };
}
