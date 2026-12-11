/* 官网页头的两个小交互：滚动后切换成悬浮样式，手机端菜单开合。和官网 SiteChrome 的行为一致。 */
(() => {
  "use strict";
  const header = document.querySelector(".site-header");
  if (!header) return;
  const scrolled = () => header.classList.toggle("is-scrolled", window.scrollY > 24);
  window.addEventListener("scroll", scrolled, {passive: true});
  scrolled();
  const toggle = header.querySelector(".mobile-menu-toggle");
  const menu = document.getElementById("mobile-site-menu");
  const setMenu = open => {
    menu.classList.toggle("is-open", open);
    toggle.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-hidden", String(!open));
    menu.inert = !open;
    const icon = toggle.querySelector(".motion-icon");
    if (icon) icon.setAttribute("data-active", String(open));
  };
  if (toggle && menu) {
    toggle.addEventListener("click", () => setMenu(!menu.classList.contains("is-open")));
    document.addEventListener("keydown", e => { if (e.key === "Escape" && menu.classList.contains("is-open")) setMenu(false); });
  }
  for (const button of document.querySelectorAll("[data-href]"))
    button.addEventListener("click", () => { location.href = button.dataset.href; });
})();
