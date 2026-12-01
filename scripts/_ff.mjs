import { firefox } from '@playwright/test';
try {
  const b = await firefox.launch();
  const p = await b.newPage();
  await p.goto('data:text/html,<h1>hi</h1>');
  console.log('ok', await p.textContent('h1'));
  await b.close();
} catch (e) { console.log('FAIL', e.message.split('\n')[0]); }
