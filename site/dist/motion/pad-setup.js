/* Shared by all four games and the arcade. Only the owner's QR page can
   identify a device for recovery. Never collect or reconstruct that URL. */
globalThis.PadSetup = (() => {
  "use strict";
  const ZONE = (() => { try { return new URL("./#setup", document.currentScript.src).href; } catch { return "#setup"; } })();
  const GUIDE = en => (en ? "https://ai-passport.folotoy.com" : "https://ai-passport.folotoy.cn") + "/guides/restore-factory-firmware/";
  const copy = {
    zh: {
      title: "恢复默认固件", lead: "首页已有「体感手柄」？直接打开它，跳到第 4 步。仅支持 AI PASSPORT Motion 版。",
      steps: [
        ["扫手柄背面的二维码", "用手机相机扫描自己设备背面的二维码。打开专属页面，滑到底部点「复制设备链接到电脑」。链接含设备密钥，请只发给自己。"],
        ["用数据线连接电脑", "在电脑 Chrome 或 Edge 打开完整链接。插上支持数据传输的 USB-C 线，长按设备左侧电源键开机。"],
        ["核对设备，恢复默认固件", "在页面底部点「恢复默认固件」→「连接并核对设备」。选择 USB JTAG/serial 串口，核对无误后勾选确认，点「执行完整恢复」。"],
        ["重启后进入「体感手柄」", "打开首页的「体感手柄」。在专区选 P1–P4 的位置，匹配屏幕上的 Passport-XXXX，连上就能玩。换游戏不用重新配对。"]
      ],
      warning: "完整恢复会覆盖设备上的现有内容。请保持页面打开、不要拔线，直到提示完成。",
      guide: "查看图文教程", closeLabel: "关闭", close: "知道了", go: "去连接手柄"
    },
    en: {
      title: "Restore default firmware", lead: "Already have Motion Pad? Open it and skip to step 4. Requires AI Passport Motion Edition.",
      steps: [
        ["Scan the QR code on the back", "Use your phone camera to scan your own device. At the bottom of its page, tap “Copy device link to computer”. The link contains a private device key. Send it only to yourself."],
        ["Connect over USB-C", "Open the full link in Chrome or Edge on your computer. Connect a USB-C data cable and hold the left power button to turn on the device."],
        ["Verify and restore", "Select “Restore default firmware” at the bottom of the page, then “Connect and verify device”. Choose the USB JTAG/serial port. Check the device, tick the confirmation box and select “Run full recovery”."],
        ["Open Motion Pad after restart", "Open Motion Pad on the home screen. Choose a slot (P1–P4) in the arcade, match Passport-XXXX and play. Stay paired when switching games."]
      ],
      warning: "Full recovery replaces the content on this device. Keep the page open and the cable connected until recovery finishes.",
      guide: "View illustrated guide", closeLabel: "Close", close: "Got it", go: "Connect controller"
    }
  };
  const CSS = `
dialog.pad-setup{--ink:#eff6f3;--muted:#c2d0cb;--panel:#19241f;--soft:#26352f;--accent:#80e9ad;--strong:#09331e;--warn:#ffcc87;
 box-sizing:border-box;width:min(640px,calc(100vw - 24px));max-width:none;max-height:92vh;max-height:92dvh;overflow:auto;overscroll-behavior:contain;margin:auto;padding:clamp(16px,4vw,26px);border:1px solid var(--soft);border-radius:18px;background:var(--panel);color:var(--ink);font:15px/1.5 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left;text-shadow:none;letter-spacing:normal;box-shadow:0 24px 90px #050d0966}
html[data-theme="light"] dialog.pad-setup{--ink:#132920;--muted:#465f54;--panel:#fff;--soft:#edf4f0;--accent:#087346;--strong:#fff;--warn:#894506}
dialog.pad-setup::backdrop{background:rgba(4,14,10,.62)}
dialog.pad-setup *{box-sizing:border-box}
dialog.pad-setup h2{margin:0 38px 8px 0;color:var(--ink);font:bold clamp(21px,4vw,27px)/1.2 system-ui,sans-serif;letter-spacing:normal}
dialog.pad-setup p{margin:0;color:var(--muted);font:inherit;font-size:14px;overflow-wrap:anywhere}
dialog.pad-setup ol{list-style:none;display:grid;padding:0;margin:18px 0;gap:13px;counter-reset:steps}
dialog.pad-setup li{position:relative;padding:0 0 0 40px;counter-increment:steps}
dialog.pad-setup li:before{content:counter(steps);position:absolute;left:0;top:0;width:28px;height:28px;line-height:28px;border-radius:50%;text-align:center;color:var(--accent);background:var(--soft);font-weight:800}
dialog.pad-setup li:last-child:before{color:var(--strong);background:var(--accent)}
dialog.pad-setup b{display:block;font-weight:750;color:var(--ink);margin:0 0 3px}
dialog.pad-setup .ps-note{color:var(--warn);font-weight:600;font-size:13px;margin-top:4px}
dialog.pad-setup .ps-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end}
dialog.pad-setup a{margin-right:auto;font-size:14px;text-underline-offset:4px;color:var(--accent)}
dialog.pad-setup button{transition:none;display:inline-flex;justify-content:center;align-items:center;border:0;border-radius:10px;min-width:0;min-height:40px;padding:8px 14px;font:700 14px/1.35 system-ui,sans-serif;color:var(--ink);background:var(--soft);box-shadow:none;cursor:pointer}
dialog.pad-setup button.ps-x{position:absolute;top:12px;right:12px;min-height:32px;width:32px;height:32px;border-radius:50%;font-size:22px}
dialog.pad-setup button[data-go]{background:var(--accent);color:var(--strong)}
dialog.pad-setup button[hidden]{display:none}
@media(max-width:470px){dialog.pad-setup a{width:100%}dialog.pad-setup li{padding-left:34px}dialog.pad-setup button{padding:7px 10px}}
@media(max-height:540px) and (orientation:landscape){
 dialog.pad-setup{width:min(790px,calc(100vw - 20px));max-height:calc(100dvh - 14px);padding:10px 14px;font-size:12px;line-height:1.34;overflow:hidden;border-radius:14px}
 dialog.pad-setup h2{font-size:17px;margin:0 34px 3px 0}
 dialog.pad-setup p{font-size:11px;line-height:1.32}
 dialog.pad-setup ol{grid-template-columns:1fr 1fr;gap:7px 14px;margin:8px 0}
 dialog.pad-setup li{padding-left:26px}
 dialog.pad-setup li:before{width:20px;height:20px;line-height:20px;font-size:11px}
 dialog.pad-setup b{font-size:12px;margin:0 0 1px}
 dialog.pad-setup .ps-note{font-size:10px;margin-top:2px;line-height:1.25}
 dialog.pad-setup .ps-actions{gap:8px;margin-top:2px}
 dialog.pad-setup a{font-size:11.5px}
 dialog.pad-setup button{min-height:30px;padding:4px 12px;font-size:12px;border-radius:8px}
 dialog.pad-setup button.ps-x{top:8px;right:8px;width:28px;height:28px;min-height:28px;font-size:18px}
}
`;
  let dialog = null, go = null, onClose = null;
  function build() {
    if (dialog) return dialog;
    const en = globalThis.MotionI18n?.isEn ?? document.documentElement.lang.startsWith("en");
    const t = copy[en ? "en" : "zh"];
    const style = document.createElement("style"); style.textContent = CSS; document.head.append(style);
    dialog = document.createElement("dialog");
    dialog.className = "pad-setup"; dialog.setAttribute("aria-labelledby", "pad-setup-title");
    // Only static translations enter the template. Game names are assigned as text.
    dialog.innerHTML = `
      <button type="button" class="ps-x" data-close aria-label="${t.closeLabel}">×</button>
      <h2 id="pad-setup-title">${t.title}</h2><p class="ps-lead"></p>
      <ol>${t.steps.map(([title, body], i) => `<li><b>${title}</b><p>${body}</p>${i === 2 ? '<p class="ps-note">' + t.warning + '</p>' : ''}</li>`).join("")}</ol>
      <div class="ps-actions"><a target="_blank" rel="noopener noreferrer" href="${GUIDE(en)}">${t.guide} ↗</a>
      <button type="button" data-close>${t.close}</button><button type="button" data-go>${t.go}</button></div>`;
    dialog.addEventListener("click", e => {
      const r = dialog.getBoundingClientRect();
      if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) { finish(null); return; }
      const b = e.target.closest("[data-close],[data-go]");
      if (b) finish(b.hasAttribute("data-go") ? go : null);
    });
    dialog.addEventListener("close", () => { if (!dialog.open) finish(null); });
    document.body.append(dialog);
    return dialog;
  }
  function finish(next) {
    const hook = onClose; go = onClose = null;
    if (dialog.open) dialog.close();
    if (hook) hook();
    if (next) next(); // Retain the click's Bluetooth user activation.
  }
  function open(options = {}) {
    const d = build();
    const en = globalThis.MotionI18n?.isEn ?? document.documentElement.lang.startsWith("en");
    go = typeof options.onConnect === "function" ? options.onConnect : null;
    onClose = typeof options.onClose === "function" ? options.onClose : null;
    const game = options.game;
    d.querySelector(".ps-lead").textContent = (game && !en ? "「" + game + "」 · " : "") + copy[en ? "en" : "zh"].lead;
    d.querySelector("[data-go]").hidden = !go;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }
  function link(label, options) {
    const a = document.createElement("a");
    a.dataset.padSkip = "";
    a.className = "pad-setup-link"; a.href = ZONE; a.textContent = label || "恢复默认固件";
    a.addEventListener("click", e => { e.preventDefault(); open(typeof options === "function" ? options() : options || {}); });
    return a;
  }
  return {open, link, copy};
})();
