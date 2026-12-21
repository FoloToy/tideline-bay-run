/* 钓鱼页的英文层：.com 默认英文时，翻译主界面、按钮和阶段提示（长段说明暂保留中文）。
   与 motion/i18n.js 的公共词典分开，钓鱼的文案只放在这里。 */
(() => {
  "use strict";
  if (!window.MotionI18n?.isEn) return;
  const DICT = {
    "更多设置": "Settings", "连接诊断": "Connection log", "检查手柄": "Check pad",
    "P1 · 鱼竿": "P1 · Rod", "P2 · 转轮": "P2 · Reel", "＋ 连接 P2 转轮": "+ Connect P2 reel",
    "只用 P1": "Use P1 only", "取消校准": "Cancel", "体感手柄": "Gamepad",
    "扬竿配合收线": "Lift and reel together", "扬竿": "Strike", "收线": "Reel",
    "收线，也可以滚动鼠标滚轮。": "Hold to reel or scroll the mouse wheel.",
    "长按蓄力，松开抛竿。": "Hold to charge and release to cast.",
    "泄力越松，越容易出线。调得太紧，鱼线容易断。": "Loose drag lets the fish run. Too much drag may break the line.",
    "泄力越松，越容易出线。调得太紧，鱼线容易断。遛鱼时也可随时调档。": "Loose drag lets the fish run. Tight drag risks a break. Adjust gears live while fighting.",
    "左右压竿顶鱼。": "Lean left/right to counter runs.",
    "实时调泄力。": "Adjust drag live.",
    "张力过高时，松一档泄力": "Lower drag when tension runs high",
    "轻快试探": "Light Fighter", "跃水洗鳃": "Leaper", "爆发钻礁": "Reef Diver", "贴底重物": "Bottom Hugger", "高速长冲": "Speed Runner",
    "钻礁！高扬竿锁头 ↑": "Reef dive! Lift high ↑", "洗鳃！压低竿尖 ↓": "Head shake! Tip down ↓",
    "贴底！抬竿泵起 ↑": "Bottom lock! Pump up ↑", "← 向左压竿顶住": "← Lean rod left", "向右压竿顶住 →": "Lean rod right →",
    "张力爆红 · 松泄力！": "Critical tension · Lower drag!", "泵竿成功！快收线": "Good pump! Wind fast",
    "甜蜜张力 · 高效耗体": "Sweet spot · Draining fast", "稳住节奏收线": "Steady retrieve",
    "03 / 扬竿": "03 / Strike", "立即扬竿": "Strike now",
    "听潮 · 深蓝之约 / 装备台": "Tide Call / Tackle",
    "右手控竿，左手摇轮。把操作留给双手，把目光留给海。连接与校准在下方完成，游玩时可点「参数」查看详细状态。": "Rod in your right hand, reel in your left. Pair and calibrate below. Tap Stats while fishing for live readings.",
    "手柄首页进入「体感手柄」（屏幕显示 Passport-XXXX），点下方连接并在蓝牙列表选择它；在专区里，鱼竿直接用专区已连接的手柄。连上后平放约一秒，等显示「体感就绪」，再记录握竿姿势。": "Open Gamepad on your pad and select its Passport-XXXX name when pairing. The arcade uses your connected pad as the rod. Lay it flat for a second and wait for motion to be ready.",
    "单卡体感：一台手柄当鱼竿。扬起手柄前端扬竿；": "Lift the front of the pad to raise the rod. ",
    "按住上键": "Hold the top button",
    "收线（约每秒 1.4 圈）；": " to reel at 1.4 turns per second. ",
    "按住中键": "Hold the middle button",
    "蓄力、松开抛竿。再加一台手柄可切到「双卡体感」，左手画圈摇轮。": " to charge, then release to cast. With two pads, circle your left wrist to reel.",
    "① 点击后离开鼠标，按平时拿竿的姿势向前平握；两秒后自动记起点。② 再点击，抬高手柄前端约45～70°，拿稳两秒记终点。不要只在水平方向转手腕。": "Tap ① and hold the pad level for two seconds. Tap ②, lift the tip 45–70° and hold for two seconds. Keep the tip pointing forwards.",
    "摇轮动作：手腕锥形画圈。只转手腕，让手柄前端同方向画锥形圆圈两三圈，会自动学习。手动校准时先点①，再画圈，看到「已识别」后停下点②；过早确认也可以继续画圈重试。": "Rotate your wrist to trace two or three small circles in one direction. For manual calibration, tap ① and circle until recognised. Stop and tap ②. Keep circling if you need to try again.",
    "就绪后点「去海边」，或按住鱼竿手柄中键蓄力、松开抛竿，约1.8秒满力。下键留给手柄本身（长按退出体感手柄），游戏不用。记录起点后需再完成终点；手柄断连或数据中断会暂停游戏。旧握姿会保留到新的两点记录成功。": "Tap To the Sea or hold the middle button for up to 1.8 seconds, then release to cast. Holding the bottom button exits Gamepad. A lost signal pauses play. Your grip stays saved until both new poses are recorded.",
    "等待手柄实时数据及静止校准。": "Waiting for motion data. Lay the pad flat.",
    "等待连接转轮手柄。": "Waiting for the reel pad.",
    "等待实时数据。": "Waiting for motion data.",
    "点击①，然后正常平握，倒计时两秒后自动记录。": "Tap ① and hold the pad level for two seconds.",
    "手柄在线，正在校零：请平放一秒且不要按键。": "Connected. Lay the pad flat for one second with all buttons released.",
    "已连接，尚未收到实时数据；可点「重新连接转轮」。": "Connected but no data yet. Tap Reconnect Reel to retry.",
    "已识别摇轮，可停下后点②确认。": "Reel recognised. Stop and tap ②.",
    "正在采集：只转手腕，让手柄前端同向画圆两三圈；过早确认可继续画圈再试。": "Recording. Draw two or three circles in the same direction with the pad tip.",
    "自然画圆两三圈会自动学习；也可点①手动采集。": "Circle two or three times to calibrate automatically, or tap ① to start manually.",
    "鱼竿校准完成，可以开始钓鱼。": "Rod calibrated. Ready to fish.",
    "起点已记录。点击②后把手柄前端扬高，倒计时结束时拿稳。": "Start recorded. Tap ②, lift the tip and hold it still.",
    "现在只转手腕，让手柄前端连续画圆两三圈，快慢可自然变化。": "Rotate your wrist to trace two or three circles at your own pace.",
    "摇轮校准完成，已识别收线方向。反向或停止时不会收线。": "Reel calibrated. Turn in the same direction to retrieve line.",
    "铁板": "Metal jig", "沉水米诺": "Sinking minnow", "沉水铅笔": "Sinking pencil", "水面铅笔": "Surface pencil", "波爬": "Popper",
    "短促扬竿，收回余线；抽、收、停，让铁板下沉飘落。": "Lift sharply, reel in the slack and pause to let the jig flutter down.",
    "匀速收线，穿插一两下短抽与停顿，模拟受伤的小鱼。": "Reel steadily with an occasional twitch and pause to mimic an injured fish.",
    "轻抽、停顿、再收线；也可以倒数下沉后慢收。": "Twitch, pause and reel. Try counting down as it sinks, then reel slowly.",
    "保持收回余线，以连续小幅短抽带出左右“狗步”。": "Keep the line taut and twitch in short bursts to make the lure dart from side to side.",
    "短促拉动，让杯口打水花，再稍作停顿后重复。": "Give a quick tug to splash the surface, pause briefly and repeat.",
    "观察漂相，等有效吃口再扬竿打口；试饵、停顿和离开也会出现。": "Watch the float. Wait for a firm bite before lifting the rod. Fish may nibble or turn away.",
    "空格": "Space", "按住扬竿，松开落竿。": "Hold to lift. Release to lower.",
    "按住模拟每秒摇轮 1.4 圈；也可在海面滚动鼠标滚轮。": "Hold to reel at 1.4 turns per second or use the mouse wheel.",
    "长按蓄力，松开抛竿；": "Hold to charge and release to cast.", "暂停。": "Pause.",
    "这是玩法模拟，不能用于确认真实手柄已连接。": "Keyboard mode works without a connected pad.",
    "松泄力会更容易出线；拧得太紧会增大断线风险。吃口每次随机，提前打口、错过窗口或一直举竿都不能自动中鱼。": "Loose drag lets more line out. Tight drag risks a break. Time each strike to the bite.",
    "声音从电脑当前选择的扬声器或耳机播放。": "Uses your current speakers or headphones.",
    "先用键鼠感受扬竿和收线的配合。": "Practise lifting and reeling with a keyboard and mouse.",
    "一台手柄当鱼竿：记录两个姿势，按住上键收线，中键蓄力抛竿。": "Record both rod poses. Hold the top button to reel or the middle button to charge a cast.",
    "连接两台手柄：鱼竿记录两个姿势，转轮自然画锥形圈会自动适应。": "Pair both pads. Record two rod poses, then turn the reel in small circles.",
    "钓点": "Spots", "图鉴": "Field Guide", "装备": "Tackle", "参数": "Stats", "收起参数": "Hide Stats", "全屏 ↗": "Fullscreen ↗",
    "声音 · 开": "Sound · On", "声音 · 关": "Sound · Off", "声音 · 点击开启": "Sound · Tap to enable",
    "← 体感游戏专区": "← Motion Arcade", "手柄已连接": "Pad Connected", "2 只手柄已就绪": "2 Pads Ready", "正在连接…": "Connecting…", "正在重连…": "Reconnecting…",
    "海岛礁岸": "Island Reef", "港湾防波堤": "Harbour Breakwater", "外海船钓": "Offshore Boat",
    "近岸涌浪 · 碎礁清水": "Inshore swell · clear reef water", "碎礁、清水与近岸涌浪": "Broken reef, clear water, inshore swell",
    "灯塔、泊船与港湾缓流": "Lighthouse, moored boats, gentle harbour current", "离岸甲板与开阔深水": "Open deck over deep water",
    "本局鱼获": "Today's Catch", "暂无鱼获": "No catch yet", "0 尾": "0 fish",
    "晨光正好，等你抛竿": "Fine morning light — cast away", "双手协作": "Two Hands", "有效收线": "Retrieve",
    "键鼠试玩": "Keyboard", "单卡体感": "One Pad", "双卡体感": "Two Pads",
    "按住空格扬竿": "Hold Space to lift", "按住 R 模拟摇轮": "Hold R to reel", "按住手柄上键收线": "Hold pad TOP key to reel",
    "体感在线 · 已校准": "Motion live · calibrated", "体感在线 · 待动作校准": "Motion live · needs calibration", "等待体感数据": "Waiting for motion data",
    "体感在线 · 已适应握姿": "Motion live · grip learned", "体感在线 · 摇轮自动适应": "Motion live · learning reel",
    "抛竿": "Cast", "暂歇": "Rest", "鱼线张力": "Line tension", "张力过高时，松些泄力": "Ease off when tension runs high",
    "m · 余线": "m · line out", "鱼儿体力": "Fish stamina", "泄力待命": "Drag ready", "线轮受控": "Reel in control",
    "潮声未歇。": "The tide keeps calling.", "继续钓鱼": "Keep Fishing", "准备好，继续这一程。": "Ready when you are.", "准备好后继续。": "Continue when ready.",
    "赴一场深蓝之约。": "A date with the deep blue.", "去海边 ↗": "To the Sea ↗", "长按抛竿 ↗": "Hold to Cast ↗", "再赴一程 ↗": "Cast Again ↗",
    "钓法": "Method", "阿波浮漂": "Float", "路亚": "Lure", "路亚饵": "Lure", "收线方式": "Retrieve", "泄力阈值": "Drag", "声音音量": "Volume",
    "自由摇轮 · 无需同时扬竿": "Free reel · no lift needed", "扬竿配合 · 旧方案": "Lift & reel · classic",
    "试听浪声": "Test Waves", "试听卸力": "Test Drag",
    "01 / 右手 · 鱼竿": "01 / Right hand · Rod", "02 / 左手 · 转轮": "02 / Left hand · Reel",
    "连接鱼竿手柄": "Connect Rod Pad", "连接转轮手柄": "Connect Reel Pad", "重新连接鱼竿": "Reconnect Rod", "重新连接转轮": "Reconnect Reel", "未连接": "Not connected",
    "① 两秒后记录起点": "① Record start in 2 s", "② 两秒后记录终点": "② Record lift in 2 s",
    "① 开始动作校准": "① Start reel calibration", "② 完成动作，确认": "② Done, confirm",
    "鱼竿已就绪": "Rod ready", "海鱼图鉴": "Sea Fish Guide", "海中来客": "Visitors from the Sea", "随机海鱼": "Random Fish", "当前：随机": "Now: random",
    "选择钓点": "Choose a Spot", "切换会收回当前钓组，保留本次鱼获。": "Switching reels in your rig; your catch is kept.",
    "01 / 抛竿": "01 / Cast", "02 / 控饵": "02 / Work the lure", "02 / 观漂": "02 / Watch the float", "04 / 收线": "04 / Reel in", "05 / 鱼获": "05 / Catch", "再来一竿": "Once More",
    "风正好，出发吧。": "The wind is right. Let's go.", "饵入深蓝": "Into the blue", "鱼线正在舒展开来。": "The line is unspooling.",
    "收、抽、停，赋予假饵生命": "Reel, twitch, pause — bring the lure to life", "静候鱼讯": "Waiting for a bite",
    "点漂、送漂、走漂、黑漂，试饵未必入口。": "Dips, lifts, runs and sinks — not every nibble is a take.",
    "稳住鱼竿，摇轮收线": "Steady rod, reel in", "保持节奏；鱼儿冲刺、张力过高时松一松。": "Keep the rhythm; ease off when the fish runs or tension spikes.",
    "遛鱼中 · 稳住节奏": "Fighting · keep the rhythm", "这一尾，值得记住。": "One to remember.", "继续抛竿，去遇见下一尾鱼。": "Cast again for the next one.",
    "深蓝赠礼": "A gift from the deep", "再赴下一程": "On to the next", "与它暂别": "It got away", "潮来潮往": "Tides come and go",
    "洗鳃！稍降竿尖，缓冲甩头": "Head shake! Drop the rod tip", "正在冲刺出线，稳住别硬拔": "It's running — hold, don't horse it", "控竿摇轮，趁回气收线": "Reel while it rests",
    "放低竿尖": "Rod tip down", "缓一缓，线已绷紧": "Ease off, line is tight", "顺势放线": "Let it run", "慢收，稳住": "Slow and steady",
    "鱼只试探了几下，没有真咬": "The fish only nibbled.",
    "换个落点再抛一竿。": "Try casting to a different spot.",
    "扬竿早了，鱼还在试探": "Too early. The fish was testing the bait.",
    "横移又回浮时先等，持续走线或下沉再扬竿。": "Wait for a steady run or a dip that holds.",
    "扬竿晚了，鱼已经吐饵": "Too late. The fish let go.",
    "压低竿尖，漂持续下沉或走线就扬竿。": "Keep the tip low, then lift on a sustained dip or run.",
    "黑漂时机对了，鱼钩没挂牢": "Good timing. The hook slipped.",
    "下次保持这个节奏，再试一竿。": "Keep that timing on the next cast.",
    "鱼钻进礁缝，磨断了线": "The reef cut the line.",
    "看到钻礁提示，立刻高扬竿锁头。": "Lift high as soon as the fish dives for cover.",
    "出线时高举硬收，鱼线断了": "Forcing the reel against a run snapped the line.",
    "先停轮稳住竿，等出线减慢再收。": "Hold steady and wait for the run to ease.",
    "连续猛抽，鱼线断了": "Repeated jerks snapped the line.",
    "平稳抬竿，落竿时收余线。": "Lift smoothly and reel as you lower the rod.",
    "抽竿太猛，鱼线断了": "A hard jerk snapped the line.",
    "放慢抬竿动作，让竿身缓冲。": "Lift smoothly and let the rod flex.",
    "顶着出线猛收，鱼线断了": "Reeling against the run broke the line.",
    "停轮稳住竿，等鱼回气再收。": "Pause and reel when the run eases.",
    "张力太高，鱼线断了": "Too much tension snapped the line.",
    "张力变红时先停轮，松一档泄力。": "Stop reeling and lower the drag one step when tension turns red.",
    "鱼线松了，鱼脱钩了": "The line went slack.",
    "落竿时轻收，保持线绷紧。": "Reel gently as you lower the rod.",
    "鱼跃出水面时甩掉了钩": "The fish shook the hook mid-jump.",
    "鱼起跳就压低竿尖，落水后再稳稳收线。": "Lower the tip during a jump and reel after splashdown.",
    "这趟回收没有中鱼": "No strike on this retrieve.",
    "换个落点，试试改变收线节奏。": "Cast to a new spot and vary the retrieve.",
    "卸力录音与许可": "Reel recording and license",
    "截取 20.55–22.45 秒，做循环衔接、均衡、响度调整和变速播放。仅限非商业用途。": "Excerpt from 20.55 to 22.45 seconds, crossfaded, equalized, normalized and played at variable speed. Noncommercial use only.",
    "随潮寻鱼": "Searching the tide", "海钓装备就绪": "Tackle ready", "点击「抛竿」，开始今天的第一尾鱼。": "Press Cast for your first fish today."
  };
  const PATTERNS = [
    [/^还有(\d+)秒：抬高手柄前端，保持扬竿姿势$/, "Keep the tip raised for $1 s"],
    [/^还有(\d+)秒：正常平握，保持起点姿势$/, "Hold level for $1 s"],
    [/^起点已记录 · 当前相差(\d+)°。点击②后扬起，需至少20°。$/, "Start saved. Angle $1°. Tap ② and lift at least 20°."],
    [/^鱼竿已就绪 · 行程(\d+)°。重校失败时保留原握姿。$/, "Rod ready · $1° travel. Your previous grip stays saved until recalibration succeeds."],
    [/^转轮已就绪 · ([\d.]+)圈\/秒，停手或反向不收线。$/, "Reel ready · $1 turns/s. Stop or reverse to pause."],
    [/^(.+) · 体感就绪$/, "$1 · Motion ready"],
    [/^(.+) · 已连接，请平放一秒$/, "$1 · Connected. Lay flat for one second."],
    [/^(.+) · 已连接，等待数据$/, "$1 · Connected. Waiting for data."],
    [/^(.+) · 固件过旧，请升级默认固件$/, "$1 · Update the default firmware."],
    [/^(.+) 已连接为鱼竿。已沿用上次的握姿。$/, "$1 connected as the rod. Previous grip restored."],
    [/^(.+) 已连接为鱼竿。请平放手柄一秒，然后完成鱼竿校准。$/, "$1 connected. Lay it flat for a second, then calibrate the rod."],
    [/^(.+) 已连接为转轮。请平放手柄一秒，然后完成转轮校准。$/, "$1 connected. Lay it flat for a second, then calibrate the reel."],
    [/^两秒后自动记录平握起点。.*$/, "Hold the pad level. Recording in two seconds."],
    [/^两秒后自动记录扬竿终点。.*$/, "Hold the tip raised. Recording in two seconds."],
    [/^蓄力 (\d+)% · 松开抛竿$/, "Charging $1% · release to cast"],
    [/^(\d+) 尾$/, "$1 fish"],
    [/^([\d.]+) 圈\/s$/, "$1 turns/s"],
    [/^累计出线 ([\d.]+) m \/ 冲刺 (\d+) 次$/, "Line out $1 m / $2 runs"],
    [/^泄力出线 ([\d.]+) m\/s$/, "Drag paying out $1 m/s"],
    [/^泄力出线 ([\d.]+) m\/s · 稳住$/, "Drag $1 m/s · Hold"],
    [/^(\d+)档 · (\d+)N$/, "G$1 · $2N"],
    [/^实时拉力$/, "Live pull"]
  ];
  function translate(text) {
    const trimmed = text.trim();
    if (!trimmed || !/[\u4e00-\u9fff]/.test(trimmed)) return text;
    // The shared vocabulary may already have translated part of a sentence.
    const key = trimmed.replaceAll("Gamepad", "体感手柄").replaceAll("Pad Ready", "手柄已连接");
    if (DICT[key]) return text.replace(trimmed, DICT[key]);
    for (const [pattern, out] of PATTERNS) if (pattern.test(trimmed)) return text.replace(trimmed, trimmed.replace(pattern, out));
    return text;
  }
  function apply(node) {
    if (node.nodeType === 3) { const next = translate(node.nodeValue); if (next !== node.nodeValue) node.nodeValue = next; return; }
    if (node.nodeType !== 1 || node.tagName === "SCRIPT" || node.tagName === "STYLE") return;
    for (const child of node.childNodes) apply(child);
  }
  document.title = "Tide Call: Deep Blue · AI PASSPORT Motion Arcade";
  apply(document.body);
  new MutationObserver(records => {
    for (const r of records) {
      if (r.type === "characterData") apply(r.target);
      else for (const n of r.addedNodes) apply(n);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
