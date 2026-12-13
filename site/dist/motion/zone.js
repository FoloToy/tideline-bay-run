/* AI Passport 体感游戏专区. The zone keeps all Bluetooth links. P1 navigates the lobby.
   Games open in a same-origin iframe and borrow it through window.PassportZone, so
   switching games never re-pairs. While no game claims the pad the device sends every
   key as a button: top / middle move between games, bottom opens one. Leaving a game
   releases its claim ([1,1,0]) and hands the keys back to the zone. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const access = window.MotionPadAccess;
  /* 游戏清单在 games.js，专区大厅、顶栏切换和游戏页头共用。 */
  const GAMES = window.MotionGames.list.map(game => ({...game, url: "../" + game.page, art: "../" + game.art}));
  const RETRY_MS = [700, 1500, 2500];
  const zone = {version: 1, device: null, seats:[]};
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

  let seatCount=0,primary={state:"idle",text:""};
  const roster=MotionSeats.mount({
    zone,root:$("seats"),dialog:$("seat-manager"),zh:!MotionI18n.isEn,frame:frameWindow,
    game:()=>current?.id,primaryDevice:()=>device,connectPrimary:connect,dropPrimary:disconnect,
    onChange(count,names){
      seatCount=count;
      const busy=primary.state==="connecting";
      const button=$("connect");
      button.disabled=busy;
      button.dataset.linked=String(!!count);
      button.textContent=busy?MotionI18n.t("连接中…","Connecting…"):count?
        MotionI18n.t("管理手柄 ","Pads ")+count+"/4":MotionI18n.t("连接手柄","Connect pad");
      $("chip").dataset.state=count && !busy ? "linked" : primary.state;
      $("chip-text").textContent=count && !busy && (count>1 || !zone.device) ?
        names+MotionI18n.t(" 已连接"," connected"):primary.text;
    }
  });
  function chip(state, text) {
    primary={state,text};
    zone.lastError = state === "error" || (state==="idle" && text!=="手柄未连接" && text!=="已断开手柄") ? text : "";
    document.body.classList.toggle("linked", state === "linked");
    roster.update(state,text);
    $("hint").textContent = state === "linked" ? "手柄：上键 / 中键切换，下键进入" : "点击卡片开始游戏";
  }

  let counts = null, popular = false;
  function sortGames(byPlays) {
    if (current) return;
    popular = byPlays;
    GAMES.sort((first, second) => (popular && counts && counts[second.id] - counts[first.id]) || second.updatedAt - first.updatedAt);
    $("newest").setAttribute("aria-pressed", String(!popular));
    $("most-played").setAttribute("aria-pressed", String(popular));
    $("ranking").hidden = !popular;
    $("ranking").textContent = counts ? MotionI18n.t("本站全部玩家的开玩次数", "All plays on this site")
      : MotionI18n.t("本站统计暂不可用，按最近更新显示", "Play counts unavailable. Showing recently updated games.");
    render();
  }
  function render() {
    cards.length = 0;
    for (const id of ["grid", "tabs", "game-picker"]) $(id).replaceChildren();
    for (const [i, game] of GAMES.entries()) {
      const card = document.createElement("button");
      card.type = "button"; card.className = "card"; card.dataset.game = game.id;
      card.innerHTML = "<div class='art'></div><div class='body'><h3></h3><div class='tags'></div><p></p><span class='go'>开始游戏</span></div>";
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
      for (const text of game.tags) {
        // The Motion edition requirement is shown once above the game list.
        if (text.includes("Motion")) continue;
        const tag = document.createElement("span");
        tag.textContent = text;
        tags.append(tag);
      }
      const grip = document.createElement("span"); grip.className = "grip"; grip.textContent = game.grip; tags.append(grip);
      card.onclick = () => open(i);
      card.onfocus = () => mark(i);
      const fw = PadSetup.link("恢复默认固件", () => guideOptions(game.title));
      fw.classList.add("fw");
      const tile = document.createElement("div"); tile.className = "tile"; tile.append(card, MotionLessons.button(game.id,document.createElement("button")), fw);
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
  const guideOptions = (game, onClose) => ({game, onClose, onConnect: seatCount ? () => roster.show() : connect});
  function guide() {
    PadSetup.open(guideOptions("", () => { if (location.hash === "#setup") history.replaceState(null, "", location.pathname + location.search); }));
  }
  const nudge = () => $("setup-note").classList.add("nudge");
  const gameFromHash = () => GAMES.findIndex(g => "#" + g.id === location.hash);

  /* 在游戏之间切换时替换当前记录，浏览器后退始终回到专区大厅。 */
  function open(i, push = true) {
    const game = GAMES[i];
    if (!game || game === current) return;
    const switching = Boolean(current);
    if (current) leaveGame();
    mark(i); current = game; roster.refresh();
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
    if (push) {
      const entry = switching && !history.state?.game ? null : {game: game.id};
      history[switching ? "replaceState" : "pushState"](entry, "", "#" + game.id);
    }
  }
  function leaveGame() {
    try { frameWindow()?.PassportPad?.leaveZone?.(); } catch (e) {}
  }
  function close(fromHistory = false) {
    if (!current) return;
    leaveGame();
    current = null; roster.refresh(); frame.remove(); frame = null;
    $("stage").hidden = true; $("hall").hidden = false; $("back").hidden = true; $("playing").hidden = true; $("tabs").hidden = true;
    document.body.classList.remove("is-playing");
    document.title = "体感游戏专区 · AI PASSPORT";
    if (!fromHistory && location.hash) history.replaceState(null, "", location.pathname + location.search);
    release();
    cards[focus].focus({preventScroll: true});
  }

  /* Keys from an unclaimed pad. A game that claims the pad gets them instead. */
  function padKey(key) {
    if (current || MotionLessons.open || document.querySelector("dialog[open]")) return;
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
    if (zone.device?.gatt.connected) return true;
    if (zone.seatBusy() || primary.state==="connecting") return false;
    if (!navigator.bluetooth || !window.isSecureContext) { chip("error", "请用电脑 Chrome / Edge 打开本页"); return; }
    let chosen;
    chip("connecting", "在列表中选择 Passport-XXXX");
    try { chosen = await access.choose(); }
    catch (e) { chip("idle", e.name === "NotFoundError" ? "未选择手柄" : "连接失败，请重试"); if (!current) nudge(); return; }
    if (access.taken(0, chosen.id)) { chip("idle", MotionI18n.t("这只手柄已分配给另一位玩家。", "This pad is already assigned.")); return false; }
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
      const channels = await access.open(chosen, () => gen === generation, (step, n) => {
        if (!retries) chip("connecting", access.describe(step) + (n ? " · " + (n+1) + "/3" : "") + "…");
      }, !retries);
      if (gen !== generation || !channels) return;
      if (input && input !== channels.input) input.removeEventListener("characteristicvaluechanged", packet);
      ({input,output} = channels);
      input.addEventListener("characteristicvaluechanged", packet);
      if (!current) {
        await MotionZero.prime(channels,0,()=>gen===generation && chosen.gatt.connected,()=>
          chip("connecting",MotionI18n.t("P1 · 静止校准，请拿稳半秒","P1 · Hold still for half a second to calibrate")));
        if (gen !== generation || !chosen.gatt.connected) return;
      }
      zone.channels = channels;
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
    if (current) { try {frameWindow()?.PassportPad?.leaveZone?.(0);} catch {} }
    forget(); everLinked = false;
    if (target && target.gatt.connected) target.gatt.disconnect();
    chip("idle", "已断开手柄");
  }

  $("connect").onclick = () => seatCount ? roster.show() : connect();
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
  $("newest").textContent = MotionI18n.t("最近更新", "Recently updated");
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
