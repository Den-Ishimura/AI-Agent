export default async function run(page, ui) {
  const report = {};
  // The real model menu is gated on the agent bridge, so trigger the dialog the
  // same way the menu's configure button does: find it via the renderer's button.
  await page.evaluate(() => {
    const menu = document.getElementById('modelMenu');
    const btn = document.getElementById('modelBtn');
    btn.click();
  });
  await page.waitForFunction(() => {
    const menu = document.getElementById('modelMenu');
    return !menu.classList.contains('hidden') && menu.querySelector('.model-menu-configure');
  }, null, { timeout: 15000 }).catch(() => { });

  report.menuConfigureTexts = await page.evaluate(() =>
    [...document.querySelectorAll('#modelMenu .model-menu-configure')].map(b => b.textContent)
  );
  report.headings = await page.evaluate(() =>
    [...document.querySelectorAll('#modelMenu .model-menu-heading')].map(b => b.textContent)
  );

  // Open the dialog directly to verify its markup and screenshot it.
  await page.evaluate(() => {
    const d = document.getElementById('openAiKeyDialog');
    d.showModal();
  });
  await page.waitForTimeout(300);
  report.dialogOpen = await page.evaluate(() => document.getElementById('openAiKeyDialog').open);
  await page.screenshot({ path: 'C:/Users/dexin/Downloads/local-agent-app/Local Agent Outputs/verify-openai-dialog.png' });
  return report;
}
