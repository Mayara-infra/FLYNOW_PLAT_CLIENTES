const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(400);

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  check('Tela de login está visível (banco não configurado ainda)', await page.locator('#loginScreen').isVisible());
  check('App shell fica escondido antes do login', !(await page.locator('#appShell').isVisible()));
  check('Logo aparece na tela de login', await page.locator('#loginLogo').getAttribute('src').then(s=>s && s.startsWith('data:image/png')));
  check('Subtítulo da marca correto', (await page.locator('.login-box .subtitulo').textContent()).includes('Organize. Controle. Analise. Cresça.'));
  check('Aviso de banco não configurado aparece', (await page.locator('#loginErro').textContent()).includes('banco de dados'));
  check('Formulário de login fica oculto quando não configurado', !(await page.locator('#formLogin').isVisible()));
  check('Nenhum erro de JS na página', pageErrors.length === 0);

  await page.screenshot({ path: 'shot-login.png' });

  console.log('=== RESULTADO (smoke test de UI) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
