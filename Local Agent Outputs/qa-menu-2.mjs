export default async function run(page, ui) {
  // Provide a minimal fake bridge so the real renderer wires up its menu, then
  // reload the workspace so the stub is present before renderer.js runs.
  await page.addInitScript(() => {
    const noop = () => { };
    const listeners = () => noop;
    const fakeModelData = {
      models: ['qwen2.5vl:7b', 'qwen2.5-docker:latest'],
      selected: 'auto',
      error: '',
      llamaModels: [],
      llamaError: 'fetch failed',
      llamaServerUrl: 'http://127.0.0.1:8080',
      openAiModels: [],
      openAiError: '',
      openAiKeyStatus: { hasKey: false, source: 'none', preview: '' }
    };
    window.agent = {
      onOpenLlamaChat: listeners,
      onNewChat: listeners,
      onTool: listeners,
      onProgress: listeners,
      onFileChange: listeners,
      onOpenUrl: listeners,
      onMoveCursor: listeners,
      onTypeText: listeners,
      onHideCursor: listeners,
      onPressKey: listeners,
      onDocumentEdit: listeners,
      onPageQuery: listeners,
      onClickSearch: listeners,
      listModels: async () => fakeModelData,
      setModel: async name => name,
      getOpenAiKeyStatus: async () => fakeModelData.openAiKeyStatus,
      listChats: async () => [],
      listOutputs: async () => [],
      setApprovalMode: async m => m
    };
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(500);

  // Open the model menu like a user would.
  await page.evaluate(() => document.getElementById('modelBtn').click());
  await page.waitForFunction(
    () => [...document.querySelectorAll('#modelMenu .model-menu-configure')]
      .some(b => /ChatGPT API key/.test(b.textContent)),
    null, { timeout: 3000 }
  ).catch(() => { });

  const early = await page.evaluate(() => ({
    openAiEntry: [...document.querySelectorAll('#modelMenu .model-menu-configure')]
      .map(b => b.textContent).filter(t => /ChatGPT/.test(t)),
    note: [...document.querySelectorAll('#modelMenu .model-menu-hint')].map(n => n.textContent)
  }));

  await page.waitForTimeout(1500);
  const settled = await page.evaluate(() => ({
    headings: [...document.querySelectorAll('#modelMenu .model-menu-heading')].map(h => h.textContent),
    openAiEntry: [...document.querySelectorAll('#modelMenu .model-menu-configure')]
      .map(b => b.textContent).filter(t => /ChatGPT/.test(t))
  }));

  await page.screenshot({ path: 'C:/Users/dexin/Downloads/local-agent-app/Local Agent Outputs/verify-menu-now.png' });
  return { early, settled };
}
