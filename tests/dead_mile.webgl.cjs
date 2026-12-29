const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const {chromium} = require('playwright');

const base = 'https://mile.test/dead_mile/';

for (const mode of ['road','endless']) {
  test(`${mode}: потеря WebGL, пауза и восстановление забега`,async t => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport:{width:393,height:708},isMobile:true,hasTouch:true,serviceWorkers:'block'
    });
    const errors = [];
    page.on('pageerror',error => errors.push(error));
    page.on('console',message => {
      if (message.type()==='error' || message.text().includes('WebGL: INVALID_')) errors.push(message.text());
    });
    await page.route(base+'**',route => route.fulfill({
      path:path.join(__dirname,'..',new URL(route.request().url()).pathname)
    }));
    await page.goto(base+'index.html');
    await page.tap('#'+mode);
    await page.tap('#start');
    const progress = () => page.locator('#progress').evaluate(node => node.style.width);
    const moving = width => page.waitForFunction(value => document.getElementById('progress').style.width!==value,width);
    await moving(await progress());
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.ok(await page.isHidden('#overlay'));

    await page.evaluate(() => {
      const gl = document.getElementById('world').getContext('webgl2');
      window.loss = gl.getExtension('WEBGL_lose_context');
      window.loss.loseContext();
    });
    await page.waitForSelector('#recovery[open]');
    const stopped = await progress();
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.getElementById('continue').click());
    await page.setViewportSize({width:393,height:760});
    assert.ok(await page.isVisible('#recovery'));
    assert.ok(await page.isVisible('#overlay'));
    assert.equal(await progress(),stopped);

    if (mode==='road') {
      await page.evaluate(() => window.loss.restoreContext());
    } else {
      // Браузер вернул контекст, но кадр остался белым.
      await page.evaluate(() => new Promise(resolve => {
        const canvas = document.getElementById('world');
        canvas.getContext('webgl2').readPixels = (...args) => args.at(-1).fill(255);
        canvas.addEventListener('webglcontextrestored',() => resolve(),{once:true});
        window.loss.restoreContext();
      }));
      assert.ok(await page.isVisible('#recovery'));
      await page.tap('#retry');
    }
    await page.waitForSelector('#recovery',{state:'hidden'});
    assert.ok(await page.isVisible('#continue'));
    assert.equal(await progress(),stopped);
    await page.tap('#continue');
    await moving(stopped);
    await page.tap('#pause');
    await page.tap('#change');
    await page.waitForSelector('#start:enabled');
    assert.deepEqual(errors,[]);
  });
}
