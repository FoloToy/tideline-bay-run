/* Bilingual EN/ZH layer for AI PASSPORT Motion Arcade (.com defaults to EN, toggleable to ZH). */
(() => {
  "use strict";
  const KEY = "ap_motion_lang";
  const params = new URLSearchParams(location.search);
  const q = params.get("lang");
  if (q === "en" || q === "zh") {
    try { localStorage.setItem(KEY, q); } catch (e) {}
  }
  let lang = "en";
  try {
    const saved = localStorage.getItem(KEY);
    if (q === "en" || q === "zh") lang = q;
    else if (typeof window !== "undefined" && (window.__AP_LANG === "en" || window.__AP_LANG === "zh")) lang = window.__AP_LANG;
    else if (saved === "en" || saved === "zh") lang = saved;
    else lang = location.hostname.endsWith(".cn") ? "zh" : "en";
  } catch (e) {
    lang = location.hostname.endsWith(".cn") ? "zh" : "en";
  }

  const isEn = lang === "en";
  const DICT = {
    "体感游戏专区 · AI PASSPORT": "Motion Arcade · AI PASSPORT",
    "海湾竞速 · AI PASSPORT 体感游戏": "Bay Run · AI PASSPORT Motion Arcade",
    "潮汐羽球 · AI PASSPORT 体感游戏": "Tideline Badminton · AI PASSPORT Motion Arcade",
    "体感游戏专区": "Motion Arcade",
    "体感游戏": "Motion Arcade",
    "← 返回专区": "← Back to Arcade",
    "手柄未连接": "Gamepad idle",
    "连接手柄": "Connect Gamepad",
    "断开手柄": "Disconnect",
    "连接中…": "Connecting…",
    "手柄：上键 / 中键切换，下键进入": "Gamepad: UP/MID switch, BOT open",
    "点击卡片开始游戏": "Click a card to play",
    "换游戏不用重新配对。手柄上按上键、中键切换游戏，下键进入。": "Pair once for all games. Press UP/MID on your Passport to switch, BOT to launch.",
    "连一次手柄，": "Pair once,",
    "专区里的游戏都能直接玩": "play every game in the arcade",
    "设备首页进入": "Open",
    "「体感手柄」": "\"Gamepad\"",
    "点右上角": "Click top-right",
    "「连接手柄」": "\"Connect Gamepad\"",
    "在列表里选择": "Select",
    "【Passport-XXXX】": "\"Passport-XXXX\"",
    "手柄首页没有「体感手柄」？": "No \"Gamepad\" tile?",
    "安装手柄固件": "Install Gamepad Firmware",
    "，所有体感游戏共用，装一次就行。": " — shared across all Motion games.",
    "全部游戏": "All Games",
    "需电脑 Chrome / Edge 打开 · 手柄长按下键 3 秒退出手柄模式": "Use Chrome / Edge on desktop · Hold BOT 3s on device to exit Gamepad mode",
    "海湾竞速": "Bay Run",
    "竞速": "Race",
    "潮汐羽球": "Tideline Badminton",
    "羽球": "Badminton",
    "Folo 魔法学院": "Folo Academy of Magic",
    "魔法": "Magic",
    "驾驶": "Driving",
    "挥拍": "Racket",
    "1–4 人": "1–4 Players",
    "1–2 人": "1–2 Players",
    "横握 · 倾斜转向": "Horizontal · Tilt to steer",
    "竖握 · 挥动击球": "Vertical · Swing to hit",
    "执杖 · 手势施法": "Wand · Gesture cast",
    "Motion 版 · 默认固件「体感手柄」": "Motion Edition · Default \"Gamepad\"",
    "灯塔海岸三圈赛。压低一侧转向，前压加速、回拉刹车，车库里先练习再开赛。": "3-lap coastal race. Tilt to steer, lean forward for throttle, pull back to brake.",
    "先做挥拍练习：正手、反手、轻挥吊球、加速快挥。比赛先得 7 分获胜。": "Practice forehand, backhand, drop & smash swings. First to 7 points wins.",
    "先抽专属魔杖并学习单手执杖，再用经典咒语手势互动试炼与决斗 PK，支持语音念咒。": "Draw your bonded wand, master one-handed wand calibration, and cast classic spells in 3D trials & duels.",
    "开始游戏": "Play Now",
    "开始比赛": "Start Race",
    "练习模式": "Practice",
    "玩法说明": "How to Play",
    "新手教学": "Tutorial",
    "测试手柄": "Test Gamepad",
    "声音设置": "Audio",
    "发车车库": "Starting Garage",
    "前视": "Front",
    "侧视": "Side",
    "后视": "Rear",
    "赛道预览": "Track Preview",
    "灯塔海岸": "Lighthouse Coast",
    "3 圈": "3 Laps",
    "6 车同场": "6 Cars",
    "外观改装": "Customise",
    "车漆": "Paint",
    "配件": "Aero Kit",
    "海岸球场": "Tideline Court",
    "选择对战": "Match Mode",
    "先得 7 分获胜": "First to 7 wins",
    "1 人": "1P",
    "挑战电脑": "vs AI",
    "2 人": "2P",
    "双人单打": "2P Singles",
    "3 人": "3P",
    "电脑补位": "3P + AI",
    "4 人": "4P",
    "四人双打": "4P Doubles",
    "人机对战": "Solo vs AI",
    "P1 对阵电脑": "P1 vs AI",
    "单屏 · 1 只手柄": "Single screen · 1 Gamepad",
    "电脑难度": "AI Level",
    "入门": "Shore",
    "进阶": "Tide",
    "挑战": "Swell",
    "已就绪 0 / 1": "Ready 0 / 1",
    "挥拍练习": "Swing Drill",
    "首页": "Home",
    "玩法社区": "Plays",
    "城市活动": "Events",
    "个性定制": "Customize",
    "教程": "Guides",
    "官方动态": "Updates",
    "刷机工具": "Web Flasher",
    "加入社群": "Community",
    "立即购买": "Shop",
    "登录": "Sign in",
    "探索": "Explore",
    "创作": "Create",
    "支持": "Support",
    "创作者中心": "Creator Hub",
    "玩法开发": "Build a Play",
    "使用支持": "Getting Started",
    "桌面版下载": "Desktop App",
    "用户协议": "Terms",
    "隐私与安全": "Privacy",
    "发车": "LAUNCH",
    "教学": "DRILL",
    "准备": "READY",
    "车型": "CAR",
    "取消": "Cancel",
    "返回": "Back",
    "继续": "Continue",
    "完成": "Done",
    "确认": "Confirm",
    "重试": "Retry",
    "跳过": "Skip",
    "仅支持 Motion 版": "Motion Edition Only",
    "仅支持 Motion 版 · 默认固件「体感手柄」": "Motion Edition Only · Default \"Gamepad\"",
    "仅支持带陀螺仪的 AI PASSPORT Motion 版（标准版 P-10 不支持）。换游戏不用重新配对，手柄按上/中键切换、下键进入。": "Requires AI PASSPORT Motion Edition (with built-in gyroscope; not supported on Standard P-10). Pair once to switch games using UP/MID and BOT.",
    "手柄已连接": "Pad Ready",
    "正在连接": "Connecting...",
    "正在配对…": "Pairing…",
    "断开": "Disconnect",
    "待配对": "Waiting",
    "已准备": "Ready",
    "已就绪": "Ready",
    "手柄未就绪": "Pad not ready",
    "第一只手柄": "First pad",
    "第二只手柄": "Second pad",
    "第3只手柄": "Pad 3",
    "第4只手柄": "Pad 4",
    "测试挥拍": "Test Swing",
    "没有「体感手柄」？安装手柄固件": "No \"Gamepad\" tile? Setup Guide",
    "音效 开": "Sound On",
    "音效 关": "Sound Off",
    "准备发球": "Ready to serve",
    "海岸单打": "Coastal Singles",
    "双人对战": "2P Duel",
    "你": "You",
    "电脑": "CPU",
    "对手": "Opponent",
    "左路": "Left",
    "挥拍": "Swing",
    "右路": "Right",
    "现在挥拍": "Swing Now!",
    "轻挥发球": "Soft swing to serve",
    "轻挥手柄发球": "Swing gently to serve",
    "挥动手柄、按空格或点「挥拍」": "Swing pad, press Space, or tap Swing",
    "准备接球": "Get ready",
    "准备下一拍": "Prepare next shot",
    "等待对手发球": "Opponent serving...",
    "你得分": "Point to You!",
    "对手得分": "Point to Opponent",
    "出界": "Out!",
    "触网": "Net!",
    "羽球触网": "Shuttle hit net",
    "扣杀": "SMASH!",
    "高远球": "Clear!",
    "吊球": "Drop Shot",
    "队友发球": "Partner serve",
    "队友接球": "Partner shot",
    "对手接球": "Opponent return",
    "对手接球中": "Opponent returning",
    "来球飞向近场": "Coming to near court",
    "来球飞向远场": "Coming to far court",
    "比赛暂停": "Match Paused",
    "返回准备": "Resume",
    "返回球场首页": "Back to Lobby",
    "再来一局": "Play Again",
    "跳过测试，开始比赛": "Skip Test & Start",
    "完成测试": "Finish Test",
    "完成练习": "Finish Drill",
    "正手挥拍": "Forehand",
    "反手挥拍": "Backhand",
    "轻挥吊球": "Soft Drop",
    "加速快挥": "Fast Smash",
    "练习完成": "Drill Complete!",
    "安装手柄固件 · 关闭": "Setup Guide · Close",
    "关闭": "Close",
    "去连接手柄": "Connect Pad",
    "当前浏览器不能连接蓝牙手柄，请用电脑 Chrome / Edge 打开。游戏也可以先用键盘或触屏试玩。": "Web Bluetooth requires Chrome or Edge on desktop. You can still preview with keyboard or touch.",
    "手柄已断开。在设备首页进入「体感手柄」后重新连接": "Gamepad disconnected. Open \"Gamepad\" on your Motion unit to reconnect.",
    "连接失败，请确认设备停在「体感手柄」页": "Connection failed — open \"Gamepad\" on your Motion unit first.",
    "连接失败，请重试": "Connection failed — please retry.",
    "开始！": "GO!",
    "请把手柄平放": "Hold pad flat",
    "已暂停": "Paused",
    "重开一局": "Restart",
    "返回车库": "Back to Garage",
    "连接": "Connect",
    "圈数": "Lap",
    "名次": "Pos",
    "道具空槽": "No Item",
    "加速": "Gas",
    "减速": "Brake",
    "结束练习": "End Practice",
    "继续比赛": "Resume Match",
    "重新开局": "Restart Match",
    "返回专区": "Back to Arcade",
    "跳过这一步": "Skip",
    "知道了": "Got it",
    "打开网页刷机 →": "Open Web Flasher →",
    "已配对 · 体感就绪": "Paired · Motion Ready",
    "已配对 · 按键模式": "Paired · Button Mode",
    "已配对 · 请平放手柄": "Paired · Hold Pad Flat",
    "已连上，正在确认手柄模式…": "Connected, verifying Motion mode…",
    "正在配对；如系统弹窗，请点「配对」": "Pairing… Confirm the system Bluetooth prompt if shown.",
    "请在蓝牙列表中选择手柄": "Select your controller in the Bluetooth list",
    "尚未选择手柄。若列表里找不到它，请先断开与其他网页或电脑的连接。": "No controller selected. Disconnect from other pages or computers first if missing.",
    "写入手柄失败，请重新连接": "Failed to write to controller. Please reconnect.",
    "手柄响应超时，请重新连接": "Controller timed out. Please reconnect.",
    "手柄已断开，请重新连接": "Controller disconnected. Please reconnect.",
    "这只手柄已分配给另一位玩家，请选择另一只。": "This controller is already assigned to another player.",
    "连接超时，请确认手柄停在「体感手柄」页并重试": "Connection timed out — keep Passport on \"Gamepad\" and retry.",
    "采集中，请长按确认退出": "Sampling motion — hold OK to exit.",
    "（自动重连未成功）": "(Auto-reconnect failed)",
    "已返回专区": "Returned to Arcade",
    "未找到上次的手柄，请确认手柄停在「体感手柄」页，或点「配对手柄」重新选择": "Previous controller not found. Open \"Gamepad\" on Passport or pair again.",
    "挥拍时像握球拍一样竖握；选按钮时横握，左 / 右键选择，中键确认。": "Hold upright like a racket to swing; hold sideways (UP/DOWN select, MID OK) for menus.",
    "底边左右键选择，中键确认。": "Use UP/DOWN to select, MID to confirm.",
    "挥动手柄开始练习": "Swing your controller to start the drill",
    "人物会自动移动到来球附近": "Player moves toward incoming shuttle automatically",
    "留意对面的发球方向": "Watch your opponent's serve direction",
    "瞄准对方空当": "Aim for the open court",
    "挥拍落点": "Shot Placement",
    "挥早了 · 球还没到": "Too early — shuttle not in reach",
    "挥晚了 · 球已过身": "Too late — shuttle already passed",
    "已挥拍 · 等球入拍": "Swung — waiting for contact",
    "回球出界": "Return out!",
    "回球触网": "Return hit the net",
    "回球触网，落在本方": "Hit the net on your side",
    "平抽": "Drive",
    "前场": "front court",
    "后场": "back court",
    "界内": "In",
    "落地": "Landed",
    "吊球 · 落在网前": "Drop shot · lands near the net",
    "平抽 / 扣杀": "Drive / Smash",
    "太快了，放轻一点": "Too fast — swing gentler",
    "再用力一点": "Swing a little faster",
    "还是正手那一侧，换到身体另一侧挥": "That was still your forehand side — swing from the opposite side",
    "中等力度挥 2 次": "2 medium swings",
    "轻挥 2 次": "2 soft swings",
    "快挥 2 次": "2 fast swings",
    "朝正手的另一侧挥 2 次": "2 swings on your backhand side",
    "手心朝前，从持拍手这一侧向前上方挥出，像打高远球。": "Palm forward: swing up and forward on your racket side like a high clear.",
    "手背朝前，从身体另一侧向前挥出。球会飞向和正手相反的一路。": "Back of hand forward: swing forward across the opposite side.",
    "放慢手腕，轻轻一送，球会落在网前。": "Slow your wrist and push gently so the shuttle drops near the net.",
    "小臂带动手腕快速甩出：挥得越快，球速越快、落点越深；高点迎球就是扣杀。": "Snap your wrist fast for deeper speed; meet the shuttle high for a smash.",
    "无法启动 3D 球场": "Unable to start 3D court",
    "请使用支持 WebGL 的浏览器，并在浏览器设置中启用图形加速，然后重新打开游戏。": "Please enable WebGL / hardware acceleration in your browser and reload.",
    "P1 对阵 P2": "P1 vs P2",
    "P1、P3 对阵 P2、电脑": "P1 & P3 vs P2 & CPU",
    "P1、P3 对阵 P2、P4": "P1 & P3 vs P2 & P4",
    "P2 / 电脑": "P2 / CPU",
    "正在等待配对…": "Waiting for pairing…",
    "等待 Mac 配对": "Waiting for Mac pairing",
    "在 Mac 配对": "Pair on Mac",
    "为 iPad 配对手柄": "Pair Controllers for iPad",
    "电脑请用 Chrome / Edge 打开离线文件。iPad Safari 请在同网 Mac 双击「iPad球场.command」。": "Use Chrome or Edge on desktop; iPad Safari uses the companion Mac launcher.",
    "请在电脑 Chrome / Edge 打开此文件；iPad 请用随包的球场启动器。": "Open in desktop Chrome or Edge; iPad Safari uses the companion launcher."
  };

  function translateText(s) {
    if (!isEn || !s) return s;
    const trimmed = s.trim();
    if (!trimmed) return s;
    if (DICT[trimmed]) return s.replace(trimmed, DICT[trimmed]);
    if (!/[\u4e00-\u9fff]/.test(trimmed)) return s;
    let out = trimmed
      .replace(/^配对\s*P(\d+)$/, "Pair P$1")
      .replace(/^连接\s*P(\d+)$/, "Connect P$1")
      .replace(/^测试\s*P(\d+)$/, "Test P$1")
      .replace(/^第\s*(\d+)\s*只手柄$/, "Pad $1")
      .replace(/^跳过测试，连接下一只\s*P(\d+)$/, "Skip & Pair P$1")
      .replace(/^连接下一只手柄\s*P(\d+)$/, "Pair Next Pad P$1")
      .replace(/^(\d+)\s*只手柄已就绪$/, "$1 Pad(s) Ready")
      .replace(/^(\d+)\s*只就绪$/, "$1 Ready")
      .replace(/^(\d+)\s*\/\s*(\d+)\s*手柄$/, "$1 / $2 Pads")
      .replace(/^已准备\s*(\d+)\s*\/\s*(\d+)$/, "Ready $1 / $2")
      .replace(/^连接第\s*(\d+)\s*只手柄$/, "Connect Pad $1")
      .replace(/^正在连接\s*(.*)$/, "Connecting $1")
      .replace(/^手柄连接中断，正在自动重连（第\s*(\d+)\s*次）…$/, "Connection lost, reconnecting (#$1)…")
      .replace(/^正在重连（第\s*(\d+)\s*次）…$/, "Reconnecting (#$1)…")
      .replace(/^练习完成！最快一拍约\s*([\d.]+)\s*km\/h。可以开始比赛了。$/, "Drill complete! Fastest swing ~$1 km/h — ready for a match.")
      .replace(/^(.+?)\s*的回球落向本方场地$/, "$1's return landed on your court")
      .replace(/^(.+?)\s*准备接球$/, "$1 get ready")
      .replace(/^(.+?)\s*的手柄$/, "$1's Controller")
      .replace(/^给\s*P(\d+)\s*分配一只独立的.*$/, "Assign an individual AI Passport to P$1. Open Gamepad on the device and pick Passport-XXXX.")
      .replace(/^击中\s*·\s*(.+)$/, "Hit · $1")
      .replace(/^正手\s*·\s*(.+)$/, "Forehand · $1")
      .replace(/^反手\s*·\s*(.+)$/, "Backhand · $1")
      .replace(/^快挥\s*·\s*球速约\s*(.+)$/, "Fast swing · ~$1")
      .replace(/^再快一点（这拍约\s*(.+)$/, "Faster (this swing ~$1")
      .replace(/本回合\s*(\d+)\s*拍/g, "Rally: $1 shots")
      .replace(/回球落在对方\s*(前场|后场|场内)?/g, "Returned to opponent's court")
      .replace(/最长回合\s*(\d+)\s*拍\s*·\s*成功接球\s*(\d+)\s*次/g, "Longest rally $1 · $2 returns")
      .replace(/先到\s*7\s*分/g, "First to 7")
      .replace(/得分方发下一球/g, "Winner serves")
      .replace(/单屏/g, "Single Screen")
      .replace(/左右分屏/g, "Split Screen")
      .replace(/三人分屏，右下留空/g, "3P Split")
      .replace(/四人四分屏/g, "4P Quad Split")
      .replace(/双人对战/g, "2P Duel")
      .replace(/人机对战/g, "Solo vs AI")
      .replace(/三人双打/g, "3P Doubles")
      .replace(/四人双打/g, "4P Doubles")
      .replace(/潮汐羽球/g, "Tideline Badminton")
      .replace(/海湾竞速/g, "Bay Run")
      .replace(/体感手柄/g, "Gamepad")
      .replace(/手柄已连接/g, "Pad Ready")
      .replace(/连接手柄/g, "Connect Pad")
      .replace(/安装手柄固件/g, "Setup Guide")
      .replace(/挥拍练习/g, "Swing Drill")
      .replace(/开始比赛/g, "Start Match")
      .replace(/上拍\s*/g, "Last: ")
      .replace(/挥拍\s*/g, "Swing: ")
      .replace(/第\s*(\d+)\s*名/g, "Rank #$1")
      .replace(/第\s*(\d+)\s*位/g, "#$1")
      .replace(/用微信小程序或\s*App\s*连上设备/g, "Connect via the AI PASSPORT App");
    return out === trimmed ? s : s.replace(trimmed, out);
  }

  function applyNode(root) {
    if (!isEn || !root) return;
    if (root.nodeType === 3) {
      const next = translateText(root.nodeValue);
      if (next !== root.nodeValue) root.nodeValue = next;
      return;
    }
    if (root.nodeType !== 1) return;
    if (root.hasAttribute && root.hasAttribute("data-pad-lcd")) {
      const v = root.getAttribute("data-pad-lcd");
      if (DICT[v]) root.setAttribute("data-pad-lcd", DICT[v]);
    }
    if (root.tagName === "A" && root.href && root.href.includes("ai-passport.folotoy.cn") && !location.hostname.endsWith(".cn")) {
      root.href = root.href.replace("https://ai-passport.folotoy.cn", "https://ai-passport.folotoy.com");
    }
    if (root.tagName === "IMG" && root.src && root.src.includes("ai-passport.folotoy.cn") && !location.hostname.endsWith(".cn")) {
      root.src = root.src.replace("https://ai-passport.folotoy.cn", "https://ai-passport.folotoy.com");
    }
    for (const child of root.childNodes) applyNode(child);
  }

  function mountToggle() {
    const host = document.querySelector(".header-actions") || document.querySelector(".play-pad");
    if (!host || document.getElementById("ap-motion-lang-btn")) return;
    const btn = document.createElement("button");
    btn.id = "ap-motion-lang-btn";
    btn.type = "button";
    btn.textContent = isEn ? "中文" : "EN";
    btn.title = isEn ? "切换到中文" : "Switch to English";
    btn.style.cssText = "margin-left:8px;padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:inherit;font-size:12px;font-weight:600;cursor:pointer;";
    btn.onclick = () => {
      const next = isEn ? "zh" : "en";
      try { localStorage.setItem(KEY, next); } catch (e) {}
      location.reload();
    };
    host.appendChild(btn);
  }

  function init() {
    document.documentElement.lang = isEn ? "en" : "zh-CN";
    if (isEn) {
      document.title = translateText(document.title);
      if (!location.hostname.endsWith(".cn")) {
        document.querySelectorAll(".footer-beian, a[href*='beian.miit.gov.cn']").forEach(el => { el.style.display = "none"; });
      }
      applyNode(document.body);
      const obs = new MutationObserver(muts => {
        for (const m of muts) {
          for (const n of m.addedNodes) applyNode(n);
          if (m.type === "characterData") applyNode(m.target);
        }
      });
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    mountToggle();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.MotionI18n = { lang, isEn, t: (zh, en) => (isEn ? en : zh), applyNode };
})();
