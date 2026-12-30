import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { openCatalog } from '../../backend/src/catalog/catalog.js';
import { createApp } from '../../backend/src/server.js';
import { activateTestAccount, testMailbox } from '../../backend/test/support/accountEmail.js';
import { createServer } from '../../frontend/node_modules/vite/dist/node/index.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const captures = 'evidencias/capturas/admin-responsive';
mkdirSync(captures, {recursive:true});
const db = openCatalog(':memory:');
const mailbox = testMailbox();
const api = createApp(db, false, mailbox.deliver);
await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
const target = 'http://127.0.0.1:' + api.address().port;
const vite = await createServer({ root: 'frontend', server: { host: '127.0.0.1', port: 0, proxy: { '/api': target } } });
let browser;
try {
  await vite.listen();
  const email = 'equipe@example.org';
  const password = 'Orbitas!47-Luas';
  const registered = await fetch(target + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-BuscaGames-Request': '1' }, body: JSON.stringify({ name: 'Equipe BuscaGames', email, password, passwordConfirmation: password }) });
  assert.equal(registered.status, 201);
  await activateTestAccount((path, method, body) => fetch(target + path, { method,
    headers: { 'Content-Type': 'application/json', 'X-BuscaGames-Request': '1' }, body: JSON.stringify(body),
  }), mailbox, { email, password });
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  await page.addInitScript(() => localStorage.setItem('buscagames:cookie-choice', 'rejected'));
  await page.goto(vite.resolvedUrls.local[0] + 'admin');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar no painel' }).click();
  await page.getByText('E-mail ou senha incorretos.').waitFor();
  db.prepare('INSERT INTO administrators VALUES (1)').run();
  await page.getByRole('button', { name: 'Entrar no painel' }).click();
  await page.getByRole('heading', { name: 'Dashboard' }).waitFor();

  const routes = ['dashboard','usuarios','verificacoes','administradores','registros','atividades','rotina','vinculos','chat','relatorios'];
  const sizes = [[320,568],[360,800],[390,844],[568,320],[667,375],[760,900],[761,900],[768,1024],[820,1180],[1000,768],[1001,768],[1024,768],[1280,720],[1440,900],[1920,1080],[2560,1080]];
  const results = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  async function inspect(label, capture=false) {
    await page.evaluate(() => document.fonts.ready);
    const result = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const visible = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
      const outside = [...document.querySelectorAll('main *')].filter(e => {
        if (!visible(e)) return false;
        for(let p=e.parentElement;p && p!==document.body;p=p.parentElement) {
          if(['auto','scroll'].includes(getComputedStyle(p).overflowX) && p.scrollWidth>p.clientWidth+1) return false;
        }
        const r=e.getBoundingClientRect(); return r.width>0 && (r.left < -1 || r.right>width+1);
      }).map(e => ({tag:e.tagName, class:e.getAttribute('class'),text:e.textContent.slice(0,65)}));
      return {width,scrollWidth:document.documentElement.scrollWidth,outside,
        smallTargets:[...document.querySelectorAll('main button,main a,main summary')].filter(visible).map(e=>{const r=e.getBoundingClientRect();return {text:e.getAttribute('aria-label')||e.textContent,width:r.width,height:r.height}}).filter(r=>r.width<24||r.height<24),
        tables:[...document.querySelectorAll('.admin-table-wrap')].map(e=>({width:e.clientWidth,scrollWidth:e.scrollWidth})),
        headingTop:document.querySelector('main h1')?.getBoundingClientRect().top,
        title:document.title};
    });
    results.push({label,viewport:page.viewportSize(),...result});
    if(capture) await page.screenshot({path:join(captures,label+'.png'),fullPage:true});
  }
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    for(const route of routes){
      await page.goto(vite.resolvedUrls.local[0]+'admin/'+route);
      await page.locator('.admin-work h1').waitFor();
      await inspect(`${route}-${width}x${height}`, [320,761,1440].includes(width));
    }
  }
  // Synthetic stress data retains the API's actual column contracts; no real records are changed.
  await page.route('**/api/admin/*?page=*',async route=>{
    const response=await route.fetch(); const data=await response.json();
    data.admin.name='AdministradorComNomeMuitoLongoSemEspacos';
    if(data.metrics) data.metrics=data.metrics.map(m=>({...m,value:123456789}));
    if(data.rows){
      if(!data.rows.length) {
        const section=new URL(route.request().url()).pathname.split('/').at(-1);
        const fields={atividades:{Autor:'Jogador',Jogo:'Jogo',Comentário:'Comentário'},vinculos:{Conta:'Jogador','E-mail':'teste@example.org',Provedor:'Google'},chat:{Autor:'Equipe',Mensagem:'Mensagem',Data:'2026-11-17 10:00:00'}};
        data.rows=[{id:2,...fields[section]}];
      }
      data.rows=data.rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='string' && k!=='Data' && k!=='Status' && k!=='avatarUrl' ? (k==='E-mail'?'endereco.muito.longo.para.verificar.quebra@example.org':'ConteudoExtensoSemEspacos'.repeat(4)):v])));
      data.pages=99;
    }
    await route.fulfill({response,json:data});
  });
  for(const width of [320,761,1440]){
    await page.setViewportSize({width,height:800});
    for(const route of routes){
      await page.goto(vite.resolvedUrls.local[0]+'admin/'+route); await page.locator('.admin-work h1').waitFor();
      await inspect(`long-${route}-${width}`,true);
      if(width>760) {
        await page.getByRole('button',{name:'Recolher menu'}).click();
        await inspect(`compact-${route}-${width}`);
      }
    }
  }
  await page.setViewportSize({width:568,height:320});
  await page.goto(vite.resolvedUrls.local[0]+'admin/administradores'); await page.locator('#grant-email').fill('conta.muito.longa@example.org');
  await page.getByRole('button',{name:'Conceder acesso',exact:true}).click();
  await inspect('dialog-landscape',true);
  assert.equal(await page.getByRole('dialog').getByRole('button',{name:'Cancelar'}).evaluate(e=>e===document.activeElement),true);
  await page.keyboard.press('Escape');
  await page.unroute('**/api/admin/*?page=*');
  await page.route('**/api/admin/*?page=*',route=>route.fulfill({status:503,json:{error:'Serviço temporariamente indisponível. Tente novamente.'}}));
  await page.setViewportSize({width:320,height:568}); await page.reload(); await page.getByRole('button',{name:'Tentar novamente'}).waitFor(); await inspect('error-320',true);
  await page.unroute('**/api/admin/*?page=*');
  await page.route('**/api/admin/*?page=*',route=>route.fulfill({status:401,json:{error:'Entre novamente.'}}));
  for(const [width,height] of [[320,568],[568,320],[768,1024],[1440,900]]){
    await page.setViewportSize({width,height}); await page.reload(); await page.getByRole('heading',{name:'Acesso administrativo'}).waitFor(); await inspect(`login-${width}x${height}`,true);
  }
  writeFileSync('evidencias/resultados/admin-responsive.json',JSON.stringify({errors,results},null,2));
  console.log(JSON.stringify({cases:results.length,errors,overflow:results.filter(r=>r.outside.length||r.scrollWidth>r.viewport.width).map(r=>({label:r.label,outside:r.outside.slice(0,3)}))},null,2));
} finally {
  await browser?.close(); await vite.close(); await new Promise(resolve => api.close(resolve)); db.close();
}
