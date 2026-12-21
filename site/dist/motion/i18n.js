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
    "驾驶练习与调校": "Driving School",
    "第一次发车": "Your first race",
    "动作示范": "Demo",
    "手柄动作示范": "Controller demo",
    "选择动作": "Choose a pose",
    "握法": "Grip",
    "左转": "Left",
    "右转": "Right",
    "刹车": "Brake",
    "中位": "Center",
    "目标姿势": "Target pose",
    "从中位开始": "Start centered",
    "倾斜": "Tilt",
    "稳住": "Hold",
    "回正": "Center",
    "回到中位": "Return to center",
    "重播": "Replay",
    "看目标姿势": "Show target",
    "看中位": "Show center",
    "继续播放": "Resume",
    "键盘用方向键开车，空格使用道具。": "Use the arrow keys to drive and Space to use an item.",
    "跳过引导，直接比赛": "Skip to race",
    "开始姿势校准": "Calibrate your grip",
    "单车练习": "Solo practice",
    "新手教学（约 1 分钟）": "Tutorial (1 min)",
    "连接手柄并校准": "Connect and calibrate",
    "键盘 / 触屏单车练习": "Practice with keyboard or touch",
    "调整灵敏度": "Adjust sensitivity",
    "重新校准姿势": "Recalibrate",
    "竖起手柄": "Hold the wheel upright",
    "屏幕朝自己，USB-C 在上，三颗键在下。": "Face the screen toward you, USB-C at the top and all three buttons at the bottom.",
    "左手那侧压低": "Tilt left",
    "左手压低，右手稍抬。保持住。": "Lower your left hand and lift your right slightly. Hold still.",
    "右手那侧压低": "Tilt right",
    "右手压低，左手稍抬。保持住。": "Lower your right hand and lift your left slightly. Hold still.",
    "前压上边加速": "Tilt forward to accelerate",
    "两手同高，把 USB-C 上边往前压。": "Keep both hands level and tilt the USB-C edge away from you.",
    "回拉上边刹车": "Pull back to brake",
    "把 USB-C 上边往自己收，回正后巡航。": "Tilt the USB-C edge toward you. Return to center to cruise.",
    "竖握放平": "Hold it flat",
    "1.4 单轴手柄请竖握，屏幕朝上，挂绳孔朝赛道，三键在右边。": "With a 1.4 controller, keep the screen up, strap hole forward and buttons on your right.",
    "压低左侧": "Tilt left",
    "轻轻压低左侧长边，稳住，记录舒服的左转幅度。": "Lower the left edge to a comfortable angle and hold.",
    "压低右侧": "Tilt right",
    "回到水平，再轻轻压低右侧的三键长边。": "Return to level, then lower the side with the buttons.",
    "手柄实测": "Live angles",
    "等待手柄数据": "Waiting for input",
    "正在接收手柄的姿势…": "Reading your grip…",
    "记录当前姿势": "Save pose",
    "返回引导": "Back to guide",
    "等待有效手柄数据": "Waiting for input",
    "姿势稳定，即将自动记录…": "Hold still. Saving automatically…",
    "校准完成": "Calibration complete",
    "手柄仍在移动，稳住后再记录。": "Hold still to save this pose.",
    "保持这个姿势约 0.6 秒。": "Hold for about 0.6 seconds.",
    "等待新的手柄数据。": "Waiting for input.",
    "等待手柄恢复有效的体感数据。": "Waiting for motion data.",
    "请从自然握姿转动约 10° 以上，达到舒适幅度后稳住。": "Tilt at least 10° from center and hold at a comfortable angle.",
    "先回到中位，再把右手那侧压低，左手那侧抬高。": "Return to center, then lower your right hand and raise your left.",
    "两手保持同高，转动手腕，让顶部 USB-C 边向赛道前压或向自己回拉。": "Keep both hands level. Tilt the USB-C edge away from you or pull it toward you.",
    "先回到中位，再把顶部 USB-C 边向自己回拉。": "Return to center, then pull the USB-C edge toward you.",
    "选择空位加入，左右选车，中键确认。按准备前横握拿稳半秒，三键朝下，每席单独回正。": "Join a seat. Pick a car with left/right, then confirm with the middle key. Before Ready, hold each wheel steady for half a second, keys down.",
    "已按握姿回正 · 中键开始比赛": "Centered · Press the middle key to start",
    "翻转手柄，三键朝下": "Turn the controller so the buttons face down",
    "保持方向": "Hold steady",
    "手柄识别 · 像握球拍一样竖握，向前挥拍，观察次数和速度。": "On-device detection · Hold upright like a racket and swing forward. Check the count and speed.",
    "轻挥模式 · 竖握手柄，停稳后轻挥，观察次数和速度。": "Light swings · Hold upright and still, then swing gently. Check the count and speed.",
    "中键确认，左 / 右键切换选项。": "Middle to confirm, left / right to select.",
    "试用轻挥模式": "Try Light Swings",
    "切回手柄识别": "Use On-device Detection",
    "横握拿稳半秒，自动回正": "Hold the wheel steady for half a second to center",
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
    "仅支持带陀螺仪的 AI PASSPORT Motion 版（标准版 P-10 不支持）。每只手柄连接时拿稳半秒。换游戏不用重新配对，P1 按上/中键切换、下键进入。": "Motion Edition only. Hold each pad still for half a second. Stay paired across games. P1 uses UP and MID to browse, BOT to play.",
    "手柄位置": "Controller slots",
    "选择位置": "Choose a slot",
    "「连接手柄」": "\"Connect Gamepad\"",
    "在列表里选择": "Select",
    "【Passport-XXXX】": "\"Passport-XXXX\"",
    "手柄首页没有「体感手柄」？": "No \"Gamepad\" tile?",
    "恢复默认固件": "Restore default firmware",
    "，重启后再连接。": " and connect after restart.",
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
    "竖握 · 手势施法": "Upright · Gesture cast",
    "Motion 版 · 默认固件「体感手柄」": "Motion Edition · Default \"Gamepad\"",
    "灯塔海岸三圈赛。压低一侧转向，前压加速、回拉刹车，车库里先练习再开赛。": "3-lap coastal race. Tilt to steer, lean forward for throttle, pull back to brake.",
    "先做挥拍练习：正手、反手、轻挥吊球、加速快挥。比赛先得 7 分获胜。": "Practice forehand, backhand, drop & smash swings. First to 7 points wins.",
    "学习五行手势，挑战电脑，或用两支魔杖在同一台电脑上对决。": "Learn five spells, challenge the computer or duel with two wands on the same screen.",
    "开始游戏": "Play Now",
    "开始比赛": "Start Race",
    "练习模式": "Practice",
    "玩法说明": "How to Play",
    "新手教学": "Tutorial",
    "测试手柄": "Test Gamepad",
    "连接手柄，检查倾角、按键和小屏。": "Pair your controller to test tilt, buttons and the display.",
    "配对手柄": "Pair controller",
    "取消连接": "Cancel pairing",
    "已取消配对": "Pairing cancelled",
    "左右倾斜": "Steering",
    "等待数据": "Waiting for data",
    "左倾待测": "Tilt left",
    "右倾待测": "Tilt right",
    "✓ 已左倾": "✓ Left",
    "✓ 已右倾": "✓ Right",
    "方向回正": "Recenter",
    "上边前压 / 回拉": "Tilt forward / back",
    "实体按键": "Buttons",
    "逐个按下再松开": "Press and release each",
    "左键 · 道具": "Left · Item",
    "中键 · 右转": "Middle · →",
    "右键 · 左转": "Right · ←",
    "上键 · 左转": "Top · ←",
    "下键 · 道具": "Bottom · Item",
    "按住": "Held",
    "待按": "Press",
    "手柄小屏": "Pad display",
    "发送测试码": "Send test code",
    "点击发送，在手柄小屏核对四位数字。": "Send a code and check the four digits on your controller.",
    "单轴手柄 · 自动巡航": "Auto cruise",
    "回正 · 巡航": "Level · Cruise",
    "正在接收": "Receiving",
    "等待输入帧": "Waiting for input",
    "体感未就绪": "Hold still",
    "校准手柄方向": "Calibrate steering",
    "小屏画面倒了？翻转方向": "Flip pad display",
    "返回暂停菜单": "Back to pause menu",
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
    "没有「体感手柄」？恢复默认固件": "No \"Gamepad\" tile? Restore default firmware",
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
    "恢复默认固件 · 关闭": "Setup Guide · Close",
    "关闭": "Close",
    "去连接手柄": "Connect Pad",
    "当前浏览器不能连接蓝牙手柄，请用电脑 Chrome / Edge 打开。游戏也可以先用键盘或触屏试玩。": "Web Bluetooth requires Chrome or Edge on desktop. You can still preview with keyboard or touch.",
    "手柄已断开。在设备首页进入「体感手柄」后重新连接": "Gamepad disconnected. Open \"Gamepad\" on your Motion unit to reconnect.",
    "连接失败，请确认设备停在「体感手柄」页": "Connection failed — open \"Gamepad\" on your Motion unit first.",
    "连接失败，请重试": "Connection failed — please retry.",
    "听潮 · 深蓝之约 · AI PASSPORT 体感游戏": "Tide Call: Deep Blue · AI PASSPORT Motion Arcade",
    "听潮 · 深蓝之约": "Tide Call: Deep Blue",
    "钓鱼": "Fishing",
    "海钓": "Sea Fishing",
    "1–2 台手柄": "1–2 Pads",
    "持竿 · 扬竿摇轮": "Rod grip · Lift & reel",
    "向前或侧向甩竿，等咬钩提示亮起再扬竿。单柄自动收线，双柄用 P2 摇轮。": "Cast forward or sideways. Raise the rod on the bite cue. Auto-reel with one controller, or turn P2 to reel.",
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
    "手柄固件较旧，请升级到最新的 AI PASSPORT 默认固件，方法见下方「恢复默认固件」。": "Controller firmware is outdated. Follow Restore default firmware below.",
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
    "请在电脑 Chrome / Edge 打开此文件；iPad 请用随包的球场启动器。": "Open in desktop Chrome or Edge; iPad Safari uses the companion launcher.",
    "车手": "Driver",
    "练习与调校": "School & Tune",
    "对手节奏": "AI Pace",
    "贴身竞速": "Pack",
    "休闲赛": "Relaxed",
    "标准赛": "Sport",
    "键盘 / 触屏可直接出发": "Ready with keyboard or touch",
    "车型收藏": "Car Collection",
    "本地手柄": "Local Gamepads",
    "0 / 4 手柄": "0 / 4 Pads",
    "连接第 1 只手柄": "Connect Pad 1",
    "模型署名": "Credits",
    "操作指南": "Controls",
    "手柄开机，在首页进入「体感手柄」，打开电脑蓝牙。": "Power on your AI Passport Motion and open \"Gamepad\" on the home screen.",
    "点击配对，选择手柄屏幕上的名称；若系统提示，请确认配对。": "Tap Pair, choose the matching Passport-XXXX name, and confirm Bluetooth pairing.",
    "将手柄平放。就绪后可测试挥拍，或跳过测试直接准备。": "Lay the pad flat for 1 second to calibrate, then test your swing or jump right in.",
    "配对 P1": "Pair P1",
    "配对 P2": "Pair P2",
    "配对 P3": "Pair P3",
    "配对 P4": "Pair P4",
    "羽毛球 · 单打 / 双打": "Badminton · Singles / Doubles · Motion Only",
    "第一次上场": "First Match Guide",
    "配对自己的手柄": "Pair Your Motion Gamepad",
    "手柄开机并进入首页的「体感手柄」，在桌面 Chrome / Edge 的球场里按「配对 P1」，核对屏幕名称。可依次添加 P2、P3、P4。三人双打时由电脑补位，P1 / P3 一队，P2 / P4 一队。iPad Safari 使用随包的「iPad球场.command」通过 Mac 连接手柄。": "Requires AI Passport Motion Edition. Open \"Gamepad\" on the home screen, tap Pair P1, and match Passport-XXXX. Add P2, P3, or P4 anytime (3-player matches add an AI partner).",
    "先做挥拍练习": "Try the Swing Drill First",
    "配对后选「挥拍练习」：正手、反手、轻挥吊球、加速快挥各挥两次，右侧小球场会按真实比赛的规则飞出落点和球速。": "After pairing, try Swing Drill: practice forehand, backhand, soft drop, and fast smash twice each to see how swing speed shapes each shot.",
    "接球时轻挥或快挥": "Time Your Swings",
    "人物自动跑位。看自己画面的来球，在「现在挥拍」时击球。轻挥吊近网，快挥把球压深；在合适高度迎球还能扣杀。左右挥控制落点。": "Your player moves automatically. Watch the incoming shuttle and swing when \"Swing Now\" appears—soft swing drops near the net, fast swing drives deep or smashes.",
    "盯住自己的半屏": "Watch Your Side",
    "双人左右分屏。三、四人按左上 P1、右上 P2、左下 P3、右下 P4 排列，三人时右下留黑。先得七分获胜，网页和手柄同步显示比分。": "2P splits left/right; 3–4P fills quadrants. First to 7 points wins, with live scores synced right back to your Motion badge."
  };

  function translateText(s) {
    if (!isEn || !s) return s;
    const trimmed = s.trim();
    if (!trimmed) return s;
    if (DICT[trimmed]) return s.replace(trimmed, DICT[trimmed]);
    if (!/[\u4e00-\u9fff]/.test(trimmed)) return s;
    const demo = trimmed.match(/^(握法|左转|右转|加速|刹车) · (中位|目标姿势|从中位开始|倾斜|稳住|回正|回到中位)$/);
    if (demo) return [DICT[demo[1]], DICT[demo[2]]].join(" · ");
    let out = trimmed
      .replace(/^手柄校准\s*(\d+ \/ \d+)$/, "Calibration $1")
      .replace(/^左右 ([-+]?\d+°)(?:\s+前后 ([-+]?\d+°))?$/, (_,x,y)=>"Roll "+x+(y?" · Pitch "+y:""))
      .replace(/^(\d+P) · 前压加速，回拉刹车。$/, "$1 · Tilt forward to accelerate, pull back to brake.")
      .replace(/^(\d+P) · 单轴转向，自动巡航。$/, "$1 · Tilt to steer. Speed is automatic.")
      .replace(/^前压 · 加速 (\d+°)$/, "Gas · $1")
      .replace(/^回拉 · 刹车 (\d+°)$/, "Brake · $1")
      .replace(/^已松开 · (\d+) 次$/, "Released ×$1")
      .replace(/^请核对小屏是否显示 (\d{4})$/, "Check your display for $1")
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
      .replace(/恢复默认固件/g, "Restore default firmware")
      .replace(/挥拍练习/g, "Swing Drill")
      .replace(/开始比赛/g, "Start Match")
      .replace(/上拍\s*/g, "Last: ")
      .replace(/挥拍\s*/g, "Swing: ")
      .replace(/第\s*(\d+)\s*名/g, "Rank #$1")
      .replace(/第\s*(\d+)\s*位/g, "#$1")
      .replace(/用微信小程序或\s*App\s*连上设备/g, "Connect via the AI PASSPORT App");
    return out === trimmed ? s : s.replace(trimmed, out);
  }

  // Pad LCD lines (18 UTF-8 bytes each). Games write Chinese; the .com edition pushes
  // English. These are the strings the firmware's passport_pad_zh.c maps back to Chinese,
  // so an overseas pad set to Chinese still shows Chinese.
  const LCD_EN = {
    "左右选 确认": "L/R PICK  MID OK", "左右选 保存": "L/R PICK  MID SAVE",
    "挥拍练习": "SWING DRILL", "跳过练习": "SKIP STEP", "完成练习": "DONE DRILL", "练习完成": "PRACTICE DONE",
    "测试挥拍": "TEST SWING", "完成测试": "DONE TEST", "开始比赛": "START MATCH", "下一手柄": "NEXT PAD",
    "返回主页": "HOME", "配对手柄": "PAIR PAD", "继续比赛": "RESUME", "重新开始": "RESTART", "再来一局": "PLAY AGAIN",
    "请在网页选择": "SELECT ON WEB", "请在网页操作": "SELECT ON WEB", "现在挥拍": "SWING NOW", "等待上场": "STANDBY",
    "触网失误": "NET FAULT", "球出界": "SHUTTLE OUT", "界内得分": "LANDED IN", "击球下网": "HIT NET", "羽球触网": "HIT NET",
    "队友发球": "TEAMMATE SERVES", "队友接球": "TEAMMATE RECEIVES", "轻挥发球": "LIGHT SERVE", "等待对手发球": "FOE SERVES",
    "对手接球": "FOE RECEIVES", "准备接球": "GET READY", "准备就绪": "READY", "平放手柄": "LAY PAD FLAT",
    "等待比赛": "WAIT FOR MATCH", "iPad 球场": "IPAD COURT", "等待网页": "WAITING FOR WEB",
    "正手挥拍": "FOREHAND", "反手挥拍": "BACKHAND", "轻挥吊球": "LIGHT DROP", "加速快挥": "FAST SWING",
    "海湾车库": "BAY RUN / GARAGE", "车库": "GARAGE", "车型": "CAR", "车漆": "PAINT", "配件": "KIT", "发车": "START",
    "准备": "READY", "取消准备": "CANCEL READY", "练习": "PRACTICE", "选择": "SELECT", "返回": "BACK",
    "上次手柄": "LAST PAD", "电脑配对": "PAIR ON COMPUTER", "已连接": "CONNECTED", "已暂停": "PAUSED", "已完成": "DONE",
    "保持居中": "HOLD CENTER", "请保持静止": "HOLD STILL", "请逐个按三键": "TRY ALL 3 KEYS", "请稍候": "PLEASE WAIT",
    "测试输入": "TEST INPUT", "核对网页显示": "MATCH ON WEB", "倾斜或按键": "TILT / PRESS KEYS", "倾斜控制方向": "TILT TO DRIVE",
    "拾取道具箱": "FIND ITEM BOX", "三键朝下横握": "KEYS DOWN USB-C UP", "查看网页": "CHECK ON WEB", "做得好": "NICE!",
    "新手教学": "TUTORIAL", "握好手柄": "HOLD PAD", "向左转": "STEER LEFT", "向右转": "STEER RIGHT", "回拉刹车": "PULL TO BRAKE",
    "前压加速": "ACCELERATE", "使用道具": "USE ITEM", "屏幕朝自己": "SCREEN TO YOU", "左手压低": "LEFT HAND DOWN",
    "右手压低": "RIGHT HAND DOWN", "上边回拉": "PULL TOP BACK", "上边前压": "PUSH TOP FORWARD", "按最左键": "PRESS LEFT KEY",
    "按下键用道具": "PRESS BOTTOM KEY", "屏幕朝上": "SCREEN FACE UP", "返回准备": "BACK TO READY", "三键朝下": "KEYS DOWN",
    "左侧压低": "LEFT EDGE DOWN", "右侧压低": "RIGHT EDGE DOWN", "左手压低左转": "LEFT HAND DOWN", "左侧压低左转": "LEFT EDGE DOWN",
    "向左转向": "STEER LEFT", "右手压低右转": "RIGHT HAND DOWN", "右侧压低右转": "RIGHT EDGE DOWN", "向右转向": "STEER RIGHT",
    "上边前压加速": "PUSH TOP FORWARD", "上边回拉刹车": "PULL TOP BACK", "最左键用道具": "LEFT KEY = ITEM",
    "撞问号补给箱": "DRIVE THRU ? BOX", "跑完3圈获胜": "3 LAPS, BE FIRST",
    "中键设置": "MID: SETUP", "中键完成": "MID: DONE", "中键进入": "MID: ENTER", "中键发车": "MID: START",
    "中键确认": "MID: CONFIRM", "中键选车": "MID: SELECT CAR", "中键继续": "MID: RESUME",
    "教学": "TUTORIAL", "回库": "GARAGE", "再跑": "RACE AGAIN", "报告": "REPORT", "调校": "TUNING", "声音": "SOUND",
    "手柄": "CONTROLLER", "结束": "END PRACTICE", "继续": "RESUME", "确认": "SELECT",
    "潮汐 GT": "TIDE GT", "极光 V8": "AURORA V8", "珊瑚敞篷": "CORAL SPYDER", "雷霆 RS": "THUNDER RS", "蔚蓝 EV": "AZURE EV",
    "法国蓝": "COBALT BLUE", "竞速红": "RACING RED", "赛道黄": "TRACK YELLOW", "钛银": "TITANIUM", "青绿": "LAGOON TEAL",
    "珍珠白": "PEARL WHITE", "珊瑚橙": "CORAL ORANGE", "兰花紫": "ORCHID PURPLE",
    "原厂套件": "STOCK KIT", "竞速尾翼": "RACE WING", "拉力灯架": "RALLY LIGHTS"
  };
  // After a seat tag such as "P1 " or "2P ".
  const LCD_SEAT_EN = {
    "海湾车库": "/ GARAGE", "车库": "/ GARAGE", "体感手柄": "/ CONTROLLER", "冲线": "/ FINISH", "暂停": "/ PAUSE",
    "准备发车": "/ START GRID", "自由练习": "/ PRACTICE", "练习完成": "PRACTICE DONE", "手柄校准": "/ CALIBRATION",
    "按键检测": "/ KEY TEST", "等待中": "/ WAIT", "手柄测试": "/ PAD TEST", "已配对": "PAIRED", "已就绪": "READY",
    "挥拍测试": "SWING TEST", "挥拍练习": "SWING DRILL", "潮汐羽球": "BADMINTON", "你赢了": "YOU WIN", "你输了": "YOU LOSE",
    "你得分": "POINT!", "对手得分": "FOE SCORES"
  };
  const LCD_ITEMS = { "加速": "BOOST", "护盾": "SHIELD", "龟壳": "SHELL", "油渍": "OIL", "无敌": "STAR" };
  const LCD_WIDGET_EN = {
    "转向": "STEER", "油门": "GAS", "时速": "KM/H", "道具|右|左": "ITEM|R >|< L", "三键朝下": "KEYS DOWN!",
    "上|确认|下": "PREV|OK|NEXT", "-|保存|-": "-|SAVE|-"
  };
  // A few action labels are still English in the game code; the .cn edition shows them in Chinese.
  const LCD_ZH = {
    "ADD PLAYER": "添加玩家", "BACK": "返回", "CANCEL": "取消", "CAR": "车型", "CONTINUE": "继续", "DISCONNECT": "断开",
    "PAD TEST": "手柄测试", "PAIR": "配对", "SKIP": "跳过", "STOP RETRY": "停止重试", "TEST KEYS": "按键检测",
    "HOLD ENTER": "按住回车", "HOLD LEFT": "按住左箭头", "HOLD RIGHT": "按住右箭头", "HOLD DOWN": "按住下箭头",
    "HOLD UP": "按住上箭头", "PRESS SPACE": "按空格键"
  };
  const CJK = /[\u3000-\u9fff\uff00-\uffef]/;

  function lcdEn(line) {
    const s = String(line == null ? "" : line).trim();
    if (!s || !CJK.test(s)) return line == null ? "" : String(line);
    if (LCD_EN[s]) return LCD_EN[s];
    let m;
    if ((m = s.match(/^(P\d|\dP) (.+)$/))) {
      const rest = m[2];
      if (LCD_SEAT_EN[rest]) return m[1] + " " + LCD_SEAT_EN[rest];
      let r;
      if ((r = rest.match(/^(\d+)\/(\d+)圈 第(\d+)名$/))) return `${m[1]} LAP ${r[1]}/${r[2]} POS ${r[3]}/6`;
      if ((r = rest.match(/^添加(\d+)P$/))) return `${m[1]} / ADD ${r[1]}P`;
      return m[1] + " " + lcdEn(rest);
    }
    if ((m = s.match(/^(\d+) 公里\/时$/))) return `${m[1]} KM/H`;
    if ((m = s.match(/^(\d+) 秒$/))) return `${m[1]} SEC`;
    if ((m = s.match(/^第 (\d+) \/ (\d+) 名$/))) return `POS ${m[1]} / ${m[2]}`;
    if ((m = s.match(/^挥拍 (\d+)$/))) return `HITS ${m[1]}`;
    if ((m = s.match(/^配对 (P\d+)$/))) return `PAIR ${m[1]}`;
    if ((m = s.match(/^检测 (P\d+|\dP)$/))) return `KEY TEST ${m[1]}`;
    if ((m = s.match(/^添加(\d+)P$/))) return `ADD ${m[1]}P`;
    if ((m = s.match(/^练习 (\d+\/\d+)$/))) return `PRACTICE ${m[1]}`;
    if ((m = s.match(/^教学 (\d+\/\d+)$/))) return `TUTORIAL ${m[1]}`;
    if ((m = s.match(/^道具：(.+)$/))) return `ITEM: ${LCD_ITEMS[m[1]] || m[1]}`;
    if ((m = s.match(/^车库 · (.+)$/))) return `GARAGE / ${LCD_EN[m[1]] || m[1]}`;
    if ((m = s.match(/^(?:中键 |中:)(.+)$/))) return `MID: ${lcdEn(m[1])}`;
    if ((m = s.match(/^(\d+\/\d+) (.+)$/))) return `${m[1]} ${LCD_EN[m[2]] || m[2]}`;
    if ((m = s.match(/^(.+) (\d+\/\d+)$/)) && LCD_EN[m[1]]) return `${LCD_EN[m[1]]} ${m[2]}`;
    if (/^[好\-\s]+$/.test(s)) return s.replace(/好/g, "OK");
    return s;
  }

  function lcdZh(line) {
    const s = String(line == null ? "" : line);
    if (LCD_ZH[s]) return LCD_ZH[s];
    const m = s.match(/^中键 ([A-Z ]+)$/);
    if (m && LCD_ZH[m[1]]) return "中键 " + LCD_ZH[m[1]];
    return s;
  }

  const lcd = lines => (lines || []).map(isEn ? lcdEn : lcdZh);
  const lcdLabel = label => (isEn ? LCD_WIDGET_EN[label] || label : label);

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
      const url = new URL(location.href);
      if (url.searchParams.has("lang")) {
        url.searchParams.set("lang", next);
        location.replace(url.href);
      } else location.reload();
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

  window.MotionI18n = { lang, isEn, t: (zh, en) => (isEn ? en : zh), applyNode, lcd, lcdLabel, lcdEn };
})();
