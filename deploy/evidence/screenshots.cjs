const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require('playwright');

async function capture(output, mode) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1050 } });
  try {
    if (mode === 'kubernetes') {
      for (const [name, title] of [['cluster', 'Cluster Kubernetes'], ['deployment', 'Deployment BuscaGames']]) {
        const commandOutput = await readFile(join(output, name + '.txt'), 'utf8');
        await page.setContent(`<meta charset="utf-8"><title>${title}</title>
          <style>body{margin:40px;background:#151a22;color:#edf1f7;font:18px system-ui}
          pre{background:#202936;padding:24px;border-radius:8px;font:15px/1.6 monospace;overflow-wrap:anywhere;white-space:pre-wrap}</style>
          <h1>${title}</h1><pre></pre>`);
        await page.locator('pre').evaluate((element, text) => { element.textContent = text; }, commandOutput);
        await page.screenshot({ path: join(output, name + '.png'), fullPage: true });
      }
      return;
    }

    await page.goto('http://127.0.0.1:3000/login');
    await page.getByLabel('Email or username').fill('admin');
    await page.getByLabel('Password', { exact: true }).fill(process.env.GRAFANA_ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL(url => !url.pathname.startsWith('/login'));

    if (mode === 'dashboard') {
      await page.goto('http://127.0.0.1:3000/d/buscagames/buscagames-operacao?from=now-2m&to=now');
      await page.getByText('CPU por serviço', { exact: true }).waitFor();
      await page.getByText('Disponível', { exact: true }).first().waitFor();
      await page.screenshot({ path: join(output, 'grafana-dashboard.png'), fullPage: true });
    } else {
      await page.goto('http://127.0.0.1:3000/alerting/list');
      await page.getByText('API indisponível', { exact: true }).first().waitFor();
      await page.screenshot({ path: join(output, 'grafana-alerta.png'), fullPage: true });
    }
  } finally {
    await browser.close();
  }
}

capture(process.argv[2], process.argv[3]).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
