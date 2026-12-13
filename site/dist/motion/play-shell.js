/* Motion Play 游戏页的公共逻辑，游戏页最后加载。
   - 在专区里（父页面有 PassportZone）：<html> 加 in-zone，页头隐藏；游戏切换链接交给专区打开，手柄连接不断。
   - 单独打开：页头照常显示。离线包（file:）里没有专区，品牌不再链出去。
   - 标题行（.play-tools）里还没有「恢复默认固件」时补一个，放在「测试手柄」后面。 */
(() => {
  "use strict";
  const body = document.body;
  let zone = null;
  try { if (window.parent !== window && window.parent.PassportZone) zone = window.parent.PassportZone; } catch (e) {}
  if (zone) document.documentElement.classList.add("in-zone");

  const tabs = document.querySelector(".play-tabs");
  const scriptUrl = document.currentScript && document.currentScript.src;
  if (tabs && scriptUrl && window.MotionGames) {
    const links = MotionGames.list.map(game => {
      const link = document.createElement("a");
      link.dataset.game = game.id;
      link.textContent = game.short;
      link.setAttribute("aria-label", game.title);
      if (game.id === body.dataset.game) link.setAttribute("aria-current", "page");
      else link.href = new URL("../" + game.page, scriptUrl).href;
      return link;
    });
    tabs.replaceChildren(...links);
  }

  document.addEventListener("click", event => {
    if (!zone || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = event.target.closest && event.target.closest("a[data-game],a[data-zone-home]");
    if (!link) return;
    event.preventDefault();
    if (link.dataset.game && typeof zone.open === "function") zone.open(link.dataset.game);
    else if (typeof zone.home === "function") zone.home();
  });

  const brand = document.querySelector(".play-brand[href]");
  if (brand && location.protocol === "file:") brand.removeAttribute("href");

  const tools = document.querySelector(".play-tools");
  if (tools && window.PadSetup && !tools.querySelector(".pad-setup-link")) {
    const game = window.MotionGames && window.MotionGames.byId(body.dataset.game);
    const link = PadSetup.link("恢复默认固件", () => {
      const rod = document.getElementById("connect-rod");
      // Only offer a new link. A reconnect action would interrupt a live seat.
      const target = body.dataset.game === "fishing" ? (!document.getElementById("rod-device")?.textContent && rod)
        : body.dataset.game === "magic" ? document.querySelector('#link0:not([data-phase="paired"])')
        : body.dataset.game === "race" ? document.getElementById("connect") : null;
      return {game: game?.title, onConnect: target && !target.disabled && !target.hidden && !zone?.device ? () => target.click() : null};
    });
    link.classList.add("play-link");
    const test = tools.querySelector("[data-play-test]");
    if (test) test.after(link); else tools.append(link);
  }
})();
