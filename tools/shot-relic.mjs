// node tools/shot-relic.mjs [trackId,…] [--size 1280x800] [--q low|high|ultra] [--touch] [--png] [--out dir] [--wait 0.6]
//
// Screenshots of the Time Trial extras (DESIGN.md "Modes and UI" → Time Trial extras) to shots/relic/:
//   <id>-crates.jpg      chase view ~20 m before the first crate cluster (?skip=1&solo=1&crates=1, the autopilot drives)
//   <id>-freeze.jpg      just after steering into that crate: the +1 freeze pop, the blue clock, the frosty edge
//   <id>-dad.jpg         King Dad's gold ghost a few metres ahead (?skip=1&solo=1&dad=1; the player waits 1.5 s at GO)
//   results-relic-<id>.jpg   a Time Crates results screen (?screen=results&mode=tt&crates=1; the autopilot, no seeking)
//   results-plat-<id>.jpg    …with every crate pre-smashed (&cratesgot=99: fake, never saved)
//   results-dad-<id>.jpg     a plain Time Trial results screen racing King Dad (&dad=1; the hard autopilot beats him)
//   tracks-tt.jpg / tracks-tt-crates.jpg   the Time Trial tracks screen: chips + faked medals / crowns (&medals= &crowns=)
// Pages are closed in finally. Prints draw calls with the crates / King Dad in view. The profile's save (otrSave) is put
// back afterwards: the results shots record real medals / King Dad wins. --results: also the results + tracks screens
// (first track only). --q forces the graphics tier (FAST / FANCY / ULTRA; files get a -<q> suffix), --touch adds &touch=1
// (phone layout: use with --size 844x390), --png writes PNGs, --wait = how long the player sits at GO in the King Dad shot.
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import { TRACKS } from '../src/tracks/index.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ids = (args.find(a => !a.startsWith('--') && !/^\d+x\d+$/.test(a)) || 'beach').split(',');
const [W, H] = opt('size', '1280x800').split('x').map(Number);
const BASE = process.env.BASE || 'http://192.168.15.78:8960/';
const OUT = opt('out', 'shots/relic');
const QL = opt('q', ''), TOUCH = args.includes('--touch'), PNG = args.includes('--png'), WAIT = +opt('wait', '0.6');
const XQ = (QL ? `&q=${QL}` : '') + (TOUCH ? '&touch=1' : ''), SUF = (QL ? `-${QL}` : '') + (TOUCH ? '-touch' : '');
await fs.mkdir(OUT, { recursive: true });
const browser = await chromium.connectOverCDP(process.env.CDP || 'http://192.168.15.100:9333');
const ctx = browser.contexts()[0] || await browser.newContext();
let fails = 0;
const RESULTS = args.includes('--results');
let keepSave = null;
await withPage('save', async page => { await page.goto(BASE + 'index.html?screen=title', { waitUntil: 'load', timeout: 60000 }); keepSave = await page.evaluate(() => localStorage.getItem('otrSave')); });
async function withPage(name, fn) {
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message.slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  try { await page.setViewportSize({ width: W, height: H }); await fn(page); }
  catch (e) { console.error(name, 'FAILED:', e.message); fails++; }
  finally { if (errs.length) { console.log(name, 'errors:\n  ' + errs.join('\n  ')); fails++; } await page.close().catch(() => {}); }
}
const shot = (page, f) => { f = f.replace(/\.jpg$/, SUF + (PNG ? '.png' : '.jpg')); return PNG ? page.screenshot({ path: `${OUT}/${f}` }) : page.screenshot({ path: `${OUT}/${f}`, type: 'jpeg', quality: 84 }); };

for (const id of ids) {
  const br = TRACKS.find(t => t.id === id)?.branches?.[0]?.id;
  await withPage(id + ' crates', async page => {
    await page.goto(`${BASE}index.html?track=${id}&skip=1&solo=1&crates=1&diff=easy${XQ}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__OTR?.ready && __OTR.crates, null, { timeout: 60000 });
    const r = await page.evaluate(() => {
      const O = __OTR, C = O.crates, mains = C.list.filter(c => !c.route).sort((a, b) => a.s - b.s), e = mains.find(c => c.s > 120) || mains[0];   // past GO
      O.race.autoPlayer = true; O.hold(true);
      const d = () => Math.hypot(O.player.pos.x - e.x, O.player.pos.z - e.z);
      const ahead = () => { const k = O.player; return (e.x - k.pos.x) * Math.sin(k.yaw) + (e.z - k.pos.z) * Math.cos(k.yaw) > 0; };
      let n = 0;
      while (!(d() < 21 && ahead()) && n++ < 3000) O.script(3, () => null);
      O.hud.count(null); O.render(); return { d: d(), i: e.i, total: C.total, calls: O.info().calls };
    });
    await page.waitForTimeout(250); await shot(page, `${id}-crates.jpg`);
    const g = await page.evaluate(({ i }) => {
      const O = __OTR, C = O.crates, e = C.list[i];
      O.race.autoPlayer = false;
      const steer = k => { const a = Math.atan2(e.x - k.pos.x, e.z - k.pos.z) - k.yaw; const err = Math.atan2(Math.sin(a), Math.cos(a)); return { steer: Math.max(-1, Math.min(1, err * 2.6)), throttle: 1, brake: 0, hopA: false, hopB: false }; };
      let m = 0;
      while (!C.got[i] && m++ < 200) O.script(1, steer, { draw: true });
      O.script(14, () => ({ steer: 0, throttle: 1, brake: 0, hopA: false, hopB: false }), { draw: true });
      return { got: C.got[i], n: C.n, frozen: C.freezeLeft > 0, clock: C.clock(), t: O.race.t, time: document.getElementById('hTime').textContent, cls: document.getElementById('hTime').className };
    }, { i: r.i });
    await page.waitForTimeout(150); await shot(page, `${id}-freeze.jpg`);
    console.log(`${id} crates: ${r.total} crates, ${r.d.toFixed(1)} m before #${r.i}, draw calls ${r.calls}; smash: ${g.got ? 'GOT' : 'MISSED'} → ${g.n} smashed, frozen ${g.frozen}, clock ${g.clock.toFixed(2)} vs race ${g.t.toFixed(2)} (HUD "${g.time}" .${g.cls})`);
    if (!g.got) fails++;
  });
  await withPage(id + ' dad', async page => {
    await page.goto(`${BASE}index.html?track=${id}&skip=1&solo=1&dad=1&diff=easy${XQ}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__OTR?.ready && __OTR.menu?.M.dad, null, { timeout: 60000 });
    const r = await page.evaluate(WAIT => {
      const O = __OTR; O.hold(true);
      O.script(Math.round((3.6 + WAIT) * 60), () => ({ steer: 0, throttle: 0, brake: 0, hopA: false, hopB: false }));   // the player waits at GO
      O.race.autoPlayer = true; O.script(5 * 60, () => null);
      O.hud.count(null); O.render();
      const g = O.menu.M.dad.root, P = O.player;
      return { vis: g.visible, d: Math.hypot(g.position.x - P.pos.x, g.position.z - P.pos.z), calls: O.info().calls, dadT: O.race.dadTime };
    }, WAIT);
    await page.waitForTimeout(250); await shot(page, `${id}-dad.jpg`);
    console.log(`${id} King Dad: visible ${r.vis}, ${r.d.toFixed(1)} m from the player, his time ${r.dadT?.toFixed(2)}, draw calls ${r.calls}`);
    if (!r.vis) fails++;
  });
  if (RESULTS && id === ids[0]) for (const [f, q] of [[`results-relic-${id}.jpg`, 'crates=1'], [`results-plat-${id}.jpg`, 'crates=1&cratesgot=99'], [`results-dad-${id}.jpg`, 'dad=1&crates=0']]) {
    await withPage(f, async page => {
      await page.goto(`${BASE}index.html?screen=results&mode=tt&track=${id}&${q}${XQ}`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__OTR?.menu?.screen === 'results', null, { timeout: 90000 });
      await page.waitForTimeout(1600); await shot(page, f);
      console.log(f, await page.evaluate(() => JSON.stringify({ relic: __OTR.menu.M.relic && { medal: __OTR.menu.M.relic.medal, time: +__OTR.menu.M.relic.time.toFixed(2), n: __OTR.menu.M.relic.n }, dad: __OTR.menu.M.dadRes, title: document.querySelector('.scr-results h2')?.textContent })));
    });
  }
}
if (RESULTS) for (const [f, extra] of [['tracks-tt.jpg', ''], ['tracks-tt-crates.jpg', 'crates']]) {
  await withPage(f, async page => {
    await page.goto(`${BASE}index.html?screen=tracks&mode=tt&medals=beach:plat,ice:gold,volcano:bronze,jungle:gold&crowns=beach,castle,ice${XQ}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__OTR?.menu?.screen === 'tracks', null, { timeout: 60000 });
    await page.evaluate(x => { const st = __OTR.menu.save.settings(); window.__keep = { c: st.ttCrates, d: st.ttDad }; if (!!st.ttCrates !== !!x) document.querySelector('[data-key="ttc"]').click(); }, extra);   // the chip as this shot wants it, whatever the profile had
    await page.waitForTimeout(500); await shot(page, f);
    console.log(f, await page.evaluate(() => JSON.stringify({ chips: [...document.querySelectorAll('.ttchip')].map(c => c.className), medals: document.querySelectorAll('.tmeds').length })));
    await page.evaluate(() => { const S = __OTR.menu.save; S.setSetting('ttCrates', window.__keep.c); S.setSetting('ttDad', window.__keep.d); });   // the profile's chips as they were
  });
}
await withPage('restore', async page => { await page.goto(BASE + 'index.html?screen=title', { waitUntil: 'load', timeout: 60000 }); await page.evaluate(k => { if (k == null) localStorage.removeItem('otrSave'); else localStorage.setItem('otrSave', k); }, keepSave); });
await browser.close().catch(() => {});
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
