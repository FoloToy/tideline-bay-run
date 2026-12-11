/* 体感手柄的安装说明，专区和每个体感游戏共用这一份。
   所有体感游戏用同一个手柄：AI PASSPORT 默认固件里的「体感手柄」，装一次，专区里的游戏都能玩。
   游戏页用 PadSetup.link() 放一个入口；专区的 #setup 也会直接打开它，所以用户上传的游戏只要链到
   官网 /motion/#setup 即可。安装地址集中在 LINKS，上线海外站（.com、英文固件）时只换这里。
   配色可用 --ps-accent、--ps-on-accent、--ps-link、--ps-bg、--ps-font 覆盖，默认是游戏的橙色。 */
window.PadSetup = (() => {
  "use strict";
  const LINKS = {
    community: "https://ai-passport.folotoy.cn/plays/",
    flasher: "https://ai-passport.folotoy.cn/tools/web-flasher/",
    package: "https://github.com/FoloToy/ai-passport-default-firmware/releases/latest"
  };
  const ZONE = (() => { try { return new URL("./#setup", document.currentScript.src).href; } catch (e) { return "#setup"; } })();
  const CSS = `
dialog.pad-setup{width:min(780px,calc(100vw - 28px));max-width:none;max-height:min(90vh,880px);overflow:auto;margin:auto;padding:26px 28px 22px;border:1px solid #3a3b3f;border-radius:14px;background:var(--ps-bg,#1b1c1e);color:#f4f1ea;font:15px/1.6 var(--ps-font,"Inter","PingFang SC","Microsoft YaHei",system-ui,sans-serif);text-align:left;box-shadow:0 24px 90px #000a}
dialog.pad-setup::backdrop{background:#000000b8}
.pad-setup *{box-sizing:border-box}
.pad-setup .ps-kicker{font-size:12px;font-weight:850;letter-spacing:.18em;color:var(--ps-accent,#f58220)}
.pad-setup h2{margin:6px 0;font-size:26px;line-height:1.25;letter-spacing:-.03em;color:#f4f1ea}
.pad-setup h3{margin:22px 0 10px;font-size:16px;color:#f4f1ea}
.pad-setup p{margin:0;color:#c9c6bf}
.pad-setup .ps-x{position:absolute;top:14px;right:14px;width:34px;height:34px;padding:0;border-radius:50%;border:0;background:#2a2b2e;color:#f4f1ea;font:20px/1 system-ui,sans-serif;cursor:pointer}
.pad-setup .ps-needs{list-style:none;margin:16px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.pad-setup .ps-needs li{background:#232427;border:1px solid #2c2d30;border-radius:10px;padding:10px 12px;font-size:13.5px;line-height:1.5;color:#d9d6cf}
.pad-setup .ps-needs b{display:block;font-size:12px;color:#a19f99;margin-bottom:2px}
.pad-setup .ps-check{margin-top:14px;padding:10px 14px;border-left:3px solid #5bd08a;background:#5bd08a14;border-radius:0 8px 8px 0;color:#d9f2e2}
.pad-setup .ps-ways{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.pad-setup .ps-ways section{background:#232427;border:1px solid #2c2d30;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px}
.pad-setup .ps-ways h4{margin:0;font-size:15px;color:#f4f1ea}
.pad-setup .ps-ways h4 em{font-style:normal;font-size:11px;font-weight:800;color:var(--ps-on-accent,#1a1006);background:var(--ps-accent,#f58220);border-radius:99px;padding:1px 7px;margin-left:6px;vertical-align:2px}
.pad-setup .ps-ways p{font-size:13.5px;line-height:1.55;flex:1}
.pad-setup .ps-ways a{color:var(--ps-link,#ffb070);font-weight:750;font-size:13.5px;text-decoration:none}
.pad-setup .ps-ways a:hover{text-decoration:underline}
.pad-setup .ps-note{margin-top:10px;font-size:13px;color:#a19f99}
.pad-setup .ps-steps{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;counter-reset:ps}
.pad-setup .ps-steps li{counter-increment:ps;position:relative;background:#232427;border:1px solid #2c2d30;border-radius:10px;padding:10px 12px 10px 44px;font-size:13.5px;line-height:1.5;color:#d9d6cf}
.pad-setup .ps-steps li:before{content:counter(ps);position:absolute;left:12px;top:10px;width:22px;height:22px;border-radius:50%;background:var(--ps-accent,#f58220);color:var(--ps-on-accent,#1a1006);font-weight:900;font-size:12px;display:grid;place-items:center}
.pad-setup em.k{font-style:normal;color:var(--ps-link,#ffc48f);font-weight:700}
.pad-setup .ps-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}
.pad-setup .ps-actions button{border:0;border-radius:8px;padding:10px 18px;font:inherit;font-weight:800;cursor:pointer;background:#2a2b2e;color:#f4f1ea}
.pad-setup .ps-actions .ps-go{background:var(--ps-accent,#f58220);color:var(--ps-on-accent,#1a1006)}
.pad-setup [hidden]{display:none!important}
@media(max-width:640px){.pad-setup .ps-needs,.pad-setup .ps-ways,.pad-setup .ps-steps{grid-template-columns:1fr}}
.pad-setup-link{cursor:pointer}`;
  const HTML = `
<button type="button" class="ps-x" data-close aria-label="关闭">×</button>
<span class="ps-kicker">MOTION PLAY · 手柄固件</span>
<h2 id="pad-setup-title">准备体感手柄</h2>
<p class="ps-lead"></p>
<ul class="ps-needs">
<li><b>设备</b>AI PASSPORT Motion 版（带陀螺仪，标准版不能当体感手柄）</li>
<li><b>固件</b>AI PASSPORT 默认固件最新版，首页有「体感手柄」</li>
<li><b>电脑</b>Chrome 或 Edge，打开蓝牙</li>
</ul>
<p class="ps-check">先看一眼手柄首页：已经有「体感手柄」就不用装，直接按最后一步连接。</p>
<h3>没有「体感手柄」？选一种方式安装</h3>
<div class="ps-ways">
<section><h4>手机安装<em>推荐</em></h4><p>手柄进入<em class="k">「更多玩法 → 通过 APP/小程序换一个玩法」</em>，用微信小程序或 App 连上设备，在玩法社区选择「AI PASSPORT 默认固件」并安装，完成后设备自动重启。</p><a data-link="community" target="_blank" rel="noopener">打开玩法社区 →</a></section>
<section><h4>电脑 USB 安装</h4><p>首次安装，或从潮汐等其他固件换回时用。用能传数据的 USB 线连接电脑，打开官网<em class="k">「网页刷机」</em>，选择默认固件的完整四段包。</p><a data-link="flasher" target="_blank" rel="noopener">打开网页刷机 →</a><a data-link="package" target="_blank" rel="noopener">下载固件包 →</a></section>
<section><h4>已有默认固件，但版本旧</h4><p>手柄进入<em class="k">「更多玩法 → 固件更新」</em>，连上 2.4 GHz Wi-Fi 后选择「安装新版」，完成后自动重启。</p></section>
</div>
<p class="ps-note">手柄正在运行其他玩法、找不到「更多玩法」？在关机状态下同时按住开机键和上键，进入安装器后再用手机安装。</p>
<h3>装好之后</h3>
<ol class="ps-steps">
<li>手柄首页进入<em class="k">「体感手柄」</em>，屏幕显示 Passport-XXXX</li>
<li>回到网页，点<em class="k">「连接手柄」</em></li>
<li>在蓝牙列表里选择<em class="k">【Passport-XXXX】</em></li>
</ol>
<div class="ps-actions"><button type="button" data-close>知道了</button><button type="button" class="ps-go" data-go>去连接手柄</button></div>`;
  let dialog = null, go = null, onClose = null;

  function build() {
    if (dialog) return dialog;
    const style = document.createElement("style"); style.textContent = CSS; document.head.append(style);
    dialog = document.createElement("dialog");
    dialog.className = "pad-setup"; dialog.setAttribute("aria-labelledby", "pad-setup-title");
    dialog.innerHTML = HTML;
    for (const a of dialog.querySelectorAll("[data-link]")) a.href = LINKS[a.dataset.link];
    dialog.addEventListener("click", e => {
      const r = dialog.getBoundingClientRect();
      if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) { finish(null); return; }
      const b = e.target.closest("[data-close],[data-go]");
      if (b) finish(b.hasAttribute("data-go") ? go : null);
    });
    dialog.addEventListener("close", () => finish(null));
    document.body.append(dialog);
    return dialog;
  }
  /* Runs the close hook right away (the dialog's close event is async), then the
     connect callback while the click's user gesture is still valid. */
  function finish(next) {
    const hook = onClose; go = onClose = null;
    if (dialog.open) dialog.close();
    if (hook) hook();
    if (next) next();
  }
  /* options: game（游戏名）、onConnect（「去连接手柄」时调用，留空则不显示该按钮）、onClose。 */
  function open(options = {}) {
    const d = build();
    go = typeof options.onConnect === "function" ? options.onConnect : null;
    onClose = typeof options.onClose === "function" ? options.onClose : null;
    d.querySelector(".ps-lead").textContent = options.game
      ? "「" + options.game + "」用 AI PASSPORT 的通用体感手柄。专区里的体感游戏共用这一个固件，装一次就都能玩。"
      : "专区里的体感游戏都用 AI PASSPORT 的通用体感手柄，共用这一个固件，装一次就都能玩。";
    d.querySelector("[data-go]").hidden = !go;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }
  /* 页面里的入口。options 可以是函数，点开时再取当时的连接状态。 */
  function link(label, options) {
    const a = document.createElement("a");
    a.className = "pad-setup-link"; a.href = ZONE; a.textContent = label || "安装手柄固件";
    a.addEventListener("click", e => { e.preventDefault(); open(typeof options === "function" ? options() : options || {}); });
    return a;
  }
  return {open, link, LINKS};
})();
