// Renders Gate's token image (1000×1000, 512×512), X profile picture (800×800) and X banner (3000×1000).
//   node brand/render.js
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const here = __dirname;
const b64 = (f) => fs.readFileSync(f).toString("base64");
const SEMI = b64(path.join(here, "../web/assets/InterDisplay-SemiBold.otf"));
const MONO = b64(path.join(here, "JetBrainsMono.woff2"));
const mark = (size, glow) =>
  `<svg viewBox="0 0 64 64" width="${size}" height="${size}" style="${glow ? "filter:drop-shadow(0 0 22px rgba(34,211,238,.5))" : ""}"><g fill="none"><path d="M14 56V28a18 18 0 0 1 36 0v28" stroke="#22D3EE" stroke-width="6" stroke-linecap="round"/><path d="M22 41l7 7 13-14" stroke="#E879F9" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
const base = `@font-face{font-family:S;src:url(data:font/otf;base64,${SEMI})}
@font-face{font-family:J;src:url(data:font/woff2;base64,${MONO}) format("woff2");font-weight:100 800}
*{box-sizing:border-box;margin:0}body{background:#050607;color:#E6EDF3;overflow:hidden}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(34,211,238,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(34,211,238,.06) 1px,transparent 1px)}`;

const square = (label) => `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{width:500px;height:500px;background:radial-gradient(circle at 50% ${label ? 44 : 50}%,rgba(34,211,238,.2),transparent 58%),#050607}
.grid{background-size:40px 40px;-webkit-mask-image:radial-gradient(circle,#000 30%,transparent 75%)}
.m{position:absolute;left:50%;top:${label ? 44 : 50}%;transform:translate(-50%,-50%)}
.t{position:absolute;left:0;right:0;bottom:62px;text-align:center;font-family:J;font-weight:800;font-size:36px;letter-spacing:.1em}
.t span{color:#22D3EE}
</style></head><body><div class="grid"></div><div class="m">${mark(label ? 250 : 300, true)}</div>${label ? '<div class="t"><span>$</span>GATE</div>' : ""}</body></html>`;

const banner = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{width:1500px;height:500px;background:radial-gradient(ellipse at 90% 15%,rgba(34,211,238,.16),transparent 45%),radial-gradient(ellipse at 70% 100%,rgba(232,121,249,.1),transparent 50%),#050607}
.grid{background-size:50px 50px}
.wrap{position:absolute;left:80px;top:64px}
.kick{font-family:J;font-weight:700;font-size:17px;letter-spacing:.2em;color:#E879F9;margin-top:30px}
h1{font-family:S;font-size:58px;line-height:1.08;letter-spacing:-1.6px;margin-top:18px}
h1 span{color:#22D3EE}
.row{display:flex;align-items:center;gap:16px;font-family:S;font-size:30px}
.row b{color:#22D3EE;font-weight:inherit}
.tag{font-family:J;font-weight:700;font-size:15px;letter-spacing:.14em;color:#22D3EE;border:1.5px solid rgba(34,211,238,.5);padding:7px 12px;margin-left:8px}
.feed{position:absolute;right:56px;top:84px;width:400px;border:1.5px solid #243039;background:rgba(10,13,16,.85);font-family:J;font-size:14px}
.feed div{display:flex;justify-content:space-between;padding:11px 14px;border-bottom:1px solid #1a2229;color:#B4C0CB}
.feed div:last-child{border:0}.feed b{color:#22D3EE;font-weight:700}.feed i{font-style:normal;color:#4E5A65}
</style></head><body><div class="grid"></div>
<div class="wrap">
  <div class="row">${mark(42)}<span><b>Gate</b></span><span class="tag">$GATE</span></div>
  <div class="kick">ELYSIUM · HOLDER PASSES</div>
  <h1>Holders only.<br><span>Checked on-chain.</span></h1>
</div>
<div class="feed">
  <div><span>any Montra coin</span><b>hold or lock</b></div>
  <div><span>discord · telegram</span><b>one-time link codes</b></div>
  <div><span>apps</span><i>one call to check</i></div>
  <div><span>lock gates</span><b>can't be borrowed</b></div>
</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch();
  const shot = async (html, w, h, scale, out) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(here, out) });
    await page.close();
    console.log(`Wrote brand/${out}`);
  };
  await shot(square(true), 500, 500, 2, "token-1000.png");
  await shot(square(true), 500, 500, 512 / 500, "token-512.png");
  await shot(square(false), 500, 500, 1.6, "x-profile.png");
  await shot(banner, 1500, 500, 2, "x-banner.png");
  await browser.close();
})();
