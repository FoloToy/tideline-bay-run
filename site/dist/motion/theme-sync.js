// Keeps the Motion games on the site's light/dark theme (#692).
// Inside the zone iframe it mirrors the parent page's html[data-theme]; opened on
// its own it reads the site's saved choice (localStorage "passport:theme").
// Loaded synchronously in <head> so the first paint already uses the right theme.
(function () {
  var html = document.documentElement;
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
  var parentHtml = null;
  try { if (parent !== window && parent.document) parentHtml = parent.document.documentElement; } catch (e) { parentHtml = null; }

  function saved() {
    var value = "";
    try { value = localStorage.getItem("passport:theme") || ""; } catch (e) { value = ""; }
    if (value === "light" || value === "dark") return value;
    return media && media.matches ? "light" : "dark";
  }

  function resolve() {
    // A game whose lobby is a night scene (<html data-night>) stays dark in either site theme.
    if (html.hasAttribute("data-night")) return "dark";
    var fromParent = parentHtml && parentHtml.getAttribute("data-theme");
    return fromParent === "light" || fromParent === "dark" ? fromParent : saved();
  }

  function apply() {
    var theme = resolve();
    if (html.getAttribute("data-theme") !== theme) html.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#f6f7f5" : "#0c0c0d");
  }

  // The phone apps write data-theme themselves and add a phone stylesheet made for the older lobbies (every rule starts with
  // html.ap-mobile-app). A night scene takes its theme back; a game that lays out its own phone screens (<html data-own-layout>)
  // trades that class for html.in-app and styles the app's extras itself.
  function hold() {
    if (html.hasAttribute("data-own-layout") && html.classList.contains("ap-mobile-app")) html.classList.replace("ap-mobile-app", "in-app");
    if (html.hasAttribute("data-night") && html.getAttribute("data-theme") !== "dark") apply();
  }

  hold();
  apply();
  if (window.MutationObserver && (html.hasAttribute("data-night") || html.hasAttribute("data-own-layout"))) {
    new MutationObserver(hold).observe(html, { attributes: true, attributeFilter: ["data-theme", "class"] });
  }
  if (parentHtml && window.MutationObserver) {
    new MutationObserver(apply).observe(parentHtml, { attributes: true, attributeFilter: ["data-theme"] });
  }
  window.addEventListener("storage", function (event) { if (event.key === "passport:theme") apply(); });
  if (media) {
    if (media.addEventListener) media.addEventListener("change", apply);
    else if (media.addListener) media.addListener(apply);
  }
  document.addEventListener("DOMContentLoaded", apply);
})();
