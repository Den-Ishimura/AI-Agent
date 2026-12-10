export default async function run(page, ui) {
  // Open the model menu like a user would.
  await page.evaluate(() => document.getElementById('modelBtn').click());
  // The ChatGPT entry should be present almost immediately, before local models.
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

  // Then let the local model list finish loading.
  await page.waitForTimeout(8000);
  const settled = await page.evaluate(() => ({
    headings: [...document.querySelectorAll('#modelMenu .model-menu-heading')].map(h => h.textContent),
    openAiEntry: [...document.querySelectorAll('#modelMenu .model-menu-configure')]
      .map(b => b.textContent).filter(t => /ChatGPT/.test(t))
  }));

  await page.screenshot({ path: 'C:/Users/dexin/Downloads/local-agent-app/Local Agent Outputs/verify-menu-now.png' });
  return { early, settled };
}
