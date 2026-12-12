/* AI Passport 体感游戏专区. The zone page holds the one Bluetooth link to the pad.
   Games open in a same-origin iframe and borrow it through window.PassportZone, so
   switching games never re-pairs. While no game claims the pad the device sends every
   key as a button: top / middle move between games, bottom opens one. Leaving a game
   releases its claim ([1,1,0]) and hands the keys back to the zone. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const uuid = n => "97c1000" + n + "-46f9-4b71-b6df-0c6cde4117a0";
  /* 游戏清单在 games.js，专区大厅、顶栏切换和游戏页头共用。 */
  const GAMES = window.MotionGames.list.map(game => ({...game, url: "../" + game.page, art: "../" + game.art}));
  const RETRY_MS = [700, 1500, 2500];
  const zone = {version: 1, device: null};
  /* 游戏页（play-shell.js）通过这两个入口切换游戏、回到大厅，手柄连接保持不变。 */
  zone.open = id => { const i = GAMES.findIndex(game => game.id === id); if (i >= 0) open(i); };
  zone.home = () => { if (current) $("back").onclick(); };
  zone.connect = connect;
  window.PassportZone = zone;
  let device = null, input = null, output = null, generation = 0, retries = 0, everLinked = false;
  let focus = 0, current = null;
  const cards = [];
  /* A fresh frame per game: its first load replaces the frame's initial page, so the
     only history entry is the zone's own #game, and Back always returns to the zone. */
  let frame = null;
  const frameWindow = () => { try { return frame && frame.contentWindow; } catch (e) { return null; } };

  function chip(state, text) {
    $("chip").dataset.state = state; $("chip-text").textContent = text;
    document.body.classList.toggle("linked", state === "linked");
    const button = $("connect");
    button.dataset.linked = String(state === "linked");
    button.textContent = state === "linked" ? "断开手柄" : state === "connecting" ? "连接中…" : "连接手柄";
    button.disabled = state === "connecting";
    $("hint").textContent = state === "linked" ? "手柄：上键 / 中键切换，下键进入" : "点击卡片开始游戏";
  }

  let counts = null, popular = false;
  function sortGames(byPlays) {
    if (current) return;
    popular = byPlays;
    GAMES.sort((first, second) => (popular && counts && counts[second.id] - counts[first.id]) || second.released - first.released);
    $("newest").setAttribute("aria-pressed", String(!popular));
    $("most-played").setAttribute("aria-pressed", String(popular));
    $("ranking").hidden = !popular;
    $("ranking").textContent = counts ? MotionI18n.t("本站全部玩家的开玩次数", "All plays on this site")
      : MotionI18n.t("本站统计暂不可用，按最新发布显示", "Play counts unavailable. Showing newest first.");
    render();
  }
  function render() {
    cards.length = 0;
    for (const id of ["grid", "tabs", "game-picker"]) $(id).replaceChildren();
    for (const [i, game] of GAMES.entries()) {
      const card = document.createElement("button");
      card.type = "button"; card.className = "card"; card.dataset.game = game.id;
      card.innerHTML = "<div class='art'></div><div class='body'><h3></h3><div class='tags'></div><p></p><span class='needs'><b>手柄：</b></span><span class='go'>开始游戏</span></div>";
      card.querySelector(".art").style.backgroundImage = "url('" + game.art + "')";
      card.querySelector("h3").textContent = game.title;
      if (popular && counts || game.id === window.MotionGames.list[0].id) {
        const badge = document.createElement("strong");
        badge.textContent = popular && counts ? counts[game.id].toLocaleString() + MotionI18n.t(" 次游玩", counts[game.id] === 1 ? " play" : " plays")
          : MotionI18n.t("最新", "NEW");
        card.querySelector(".art").append(badge);
      }
      card.querySelector("p").textContent = game.desc;
      const tags = card.querySelector(".tags");
      for (const text of game.tags) { const tag = document.createElement("span"); if (text.includes("Motion")) tag.className = "motion-only-pill"; tag.textContent = text; tags.append(tag); }
      const grip = document.createElement("span"); grip.className = "grip"; grip.textContent = game.grip; tags.append(grip);
      card.querySelector(".needs").append(game.pad);
      card.onclick = () => open(i);
      card.onfocus = () => mark(i);
      const fw = PadSetup.link("安装手柄固件", () => guideOptions(game.title));
      fw.classList.add("fw");
      const tile = document.createElement("div"); tile.className = "tile"; tile.append(card, fw);
      $("grid").append(tile); cards.push(card);
    }
    mark(0);
    const picker = $("game-picker");
    picker.setAttribute("aria-label", MotionI18n.t("切换游戏", "Switch game"));
    picker.onchange = () => zone.open(picker.value);
    for (const [i, game] of GAMES.entries()) {
      const tab = document.createElement("a");
      tab.href = "#" + game.id; tab.dataset.game = game.id; tab.textContent = game.title;
      tab.onclick = event => { event.preventDefault(); open(i); };
      $("tabs").append(tab);
      picker.add(new Option(game.short, game.id));
    }
  }
  function mark(i, scroll = false) {
    focus = (i + cards.length) % cards.length;
    cards.forEach((card, k) => card.setAttribute("aria-current", String(k === focus)));
    if (scroll) cards[focus].scrollIntoView({block: "nearest", behavior: "smooth"});
  }
  /* The firmware guide: same for every game. Connecting from it uses the click's gesture. */
  const guideOptions = (game, onClose) => ({game, onClose, onConnect: zone.device ? null : connect});
  function guide() {
    PadSetup.open(guideOptions("", () => { if (location.hash === "#setup") history.replaceState(null, "", location.pathname + location.search); }));
  }
  const nudge = () => $("setup-note").classList.add("nudge");
  const gameFromHash = () => GAMES.findIndex(g => "#" + g.id === location.hash);

  /* 在游戏之间切换时替换当前记录，浏览器后退始终回到专区大厅。 */
  function open(i, push = true) {
    const game = GAMES[i];
    if (!game || game === current) return;
    const switching = Boolean(current && history.state && history.state.game);
    if (current) leaveGame();
    mark(i); current = game;
    frame = document.createElement("iframe");
    frame.title = game.title; frame.allow = "bluetooth; fullscreen; autoplay"; frame.src = game.url;
    frame.addEventListener("load", () => frame && frame.focus());
    $("stage").replaceChildren(frame);
    $("hall").hidden = true; $("stage").hidden = false; $("back").hidden = false; $("tabs").hidden = false;
    document.body.classList.add("is-playing");
    $("playing").textContent = game.title; $("playing").hidden = false;
    $("game-picker").value = game.id;
    for (const tab of $("tabs").children) {
      if (tab.dataset.game === game.id) tab.setAttribute("aria-current", "page"); else tab.removeAttribute("aria-current");
    }
    document.title = game.title + " · 体感游戏专区";
    if (push) history[switching ? "replaceState" : "pushState"]({game: game.id}, "", "#" + game.id);
  }
  function leaveGame() {
    try { frameWindow()?.PassportPad?.leaveZone?.(); } catch (e) {}
  }
  function close(fromHistory = false) {
    if (!current) return;
    leaveGame();
    current = null; frame.remove(); frame = null;
    $("stage").hidden = true; $("hall").hidden = false; $("back").hidden = true; $("playing").hidden = true; $("tabs").hidden = true;
    document.body.classList.remove("is-playing");
    document.title = "体感游戏专区 · AI PASSPORT";
    if (!fromHistory && location.hash) history.replaceState(null, "", location.pathname + location.search);
    release();
    cards[focus].focus({preventScroll: true});
  }

  /* Keys from an unclaimed pad. A game that claims the pad gets them instead. */
  function padKey(key) {
    if (current) return;
    if (key === 2) { open(focus); return; }
    mark(focus + (key === 0 ? -1 : 1), true);
    cards[focus].focus({preventScroll: true});
  }
  function packet(event) {
    const v = event.target.value;
    if (!current && v.byteLength === 2 && v.getUint8(0) === 3 && v.getUint8(1) < 3) padKey(v.getUint8(1));
  }
  async function release() {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!output || !zone.device || !zone.device.gatt.connected) return;
      try { await output.writeValueWithResponse(Uint8Array.of(1, 1, 0)); return; }
      catch (e) { await new Promise(r => setTimeout(r, 150)); }
    }
  }

  async function connect() {
    if (!navigator.bluetooth || !window.isSecureContext) { chip("error", "请用电脑 Chrome / Edge 打开本页"); return; }
    let chosen;
    chip("connecting", "在列表中选择 Passport-XXXX");
    try { chosen = await navigator.bluetooth.requestDevice({filters: [{services: [uuid(1)]}]}); }
    catch (e) { chip("idle", e.name === "NotFoundError" ? "未选择手柄" : "连接失败，请重试"); if (!current) nudge(); return; }
    if (device && device !== chosen) forget();
    retries = 0; everLinked = false;
    await link(chosen);
    return zone.device === chosen;
  }
  async function link(chosen) {
    const gen = ++generation;
    device = chosen;
    device.addEventListener("gattserverdisconnected", lost);
    if (!retries) chip("connecting", "正在连接 " + (chosen.name || "手柄") + "…");
    try {
      const server = await chosen.gatt.connect();
      const service = await server.getPrimaryService(uuid(1));
      const inChar = await service.getCharacteristic(uuid(2));
      const outChar = await service.getCharacteristic(uuid(3));
      if (gen !== generation) return;
      if (input && input !== inChar) input.removeEventListener("characteristicvaluechanged", packet);
      input = inChar; output = outChar;
      input.addEventListener("characteristicvaluechanged", packet);
      await input.startNotifications();
      if (gen !== generation) return;
      zone.channels = { device: chosen, input, output };
      zone.device = chosen; retries = 0; everLinked = true;
      $("setup-note").classList.remove("nudge");
      chip("linked", (chosen.name || "手柄") + " 已连接");
      if (current) { try { frameWindow()?.PassportPad?.joinZone?.(); } catch (e) {} }
      else release();
    } catch (e) {
      if (gen === generation) lost();
    }
  }
  function lost() {
    zone.channels = null;
    zone.device = null;
    if (!device) return;
    if (everLinked && retries < RETRY_MS.length) {
      const n = ++retries, gen = ++generation, target = device;
      chip("connecting", "连接中断，正在重连（第 " + n + " 次）…");
      setTimeout(() => { if (gen === generation && device === target) link(target); }, RETRY_MS[n - 1]);
      return;
    }
    const message = everLinked ? "手柄已断开。在设备首页进入「体感手柄」后重新连接" : "连接失败，请确认设备停在「体感手柄」页";
    if (!everLinked) nudge();
    forget();
    chip(everLinked ? "idle" : "error", message);
  }
  function forget() {
    zone.channels = null;
    ++generation;
    if (device) device.removeEventListener("gattserverdisconnected", lost);
    if (input) input.removeEventListener("characteristicvaluechanged", packet);
    device = input = output = null; zone.device = null; retries = 0;
  }
  function disconnect() {
    const target = device;
    if (current) leaveGame();
    forget(); everLinked = false;
    if (target && target.gatt.connected) target.gatt.disconnect();
    chip("idle", "已断开手柄");
  }

  $("connect").onclick = () => (device && zone.device ? disconnect() : connect());
  $("back").onclick = () => (history.state && history.state.game ? history.back() : close());
  $("home").onclick = e => { if (current) { e.preventDefault(); $("back").onclick(); } };
  $("setup").onclick = e => { e.preventDefault(); guide(); };
  window.addEventListener("popstate", () => {
    if (location.hash === "#setup") { guide(); return; }
    const i = gameFromHash(); if (i >= 0) open(i, false); else close(true);
  });
  $("grid").addEventListener("keydown", e => {
    const step = {ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1}[e.key];
    if (!step) return;
    e.preventDefault(); mark(focus + step, true); cards[focus].focus();
  });
  if (!navigator.bluetooth || !window.isSecureContext)
    $("support").textContent = "当前浏览器不能连接蓝牙手柄，请用电脑 Chrome / Edge 打开。游戏也可以先用键盘或触屏试玩。";
  render();
  $("newest").textContent = MotionI18n.t("最新发布", "Newest");
  $("most-played").textContent = MotionI18n.t("玩的最多", "Most played");
  $("newest").onclick = () => sortGames(false);
  $("most-played").onclick = () => sortGames(true);
  if (/^https?:$/.test(location.protocol)) fetch("/motion-games/plays.json", { cache: "no-store", credentials: "omit" })
    .then(response => response.json()).then(data => {
      if (!GAMES.every(game => Number.isSafeInteger(data?.counts?.[game.id]) && data.counts[game.id] >= 0)) return;
      counts = data.counts;
      if (popular && !current) sortGames(true);
    }).catch(() => {});
  chip("idle", "手柄未连接");
  const first = gameFromHash();
  if (first >= 0) open(first, false);
  else if (location.hash === "#setup") guide();
})();
