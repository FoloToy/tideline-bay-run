(function (root) {
  "use strict";

  const HOUSES = [
    {
      id: "aurelion",
      name: "金狮院 · Aurelion",
      short: "AURELION",
      crest: "Ⅰ",
      motto: "炽烈勇气与破晓之誓",
      color: "#E86A4A",
      hex: 0xe86a4a,
      glow: "rgba(232, 106, 74, 0.55)",
      patronus: { name: "赤金雄狮", form: "lion", desc: "炽烈的狮吼化作金色冲击波横扫黑暗" }
    },
    {
      id: "corvus",
      name: "星鸦院 · Corvus",
      short: "CORVUS",
      crest: "Ⅱ",
      motto: "星象洞见与秘银之智",
      color: "#69C9FF",
      hex: 0x69c9ff,
      glow: "rgba(105, 201, 255, 0.55)",
      patronus: { name: "银翼渡鸦", form: "raven", desc: "星辉羽翼振起凛冽寒光，洞穿一切虚妄" }
    },
    {
      id: "serpens",
      name: "秘蛇院 · Serpens",
      short: "SERPENS",
      crest: "Ⅲ",
      motto: "深邃城府与翡翠决断",
      color: "#57D99A",
      hex: 0x57d99a,
      glow: "rgba(87, 217, 154, 0.55)",
      patronus: { name: "翡翠游隼", form: "falcon", desc: "灵动如风的银绿流影在战局中精准穿梭" }
    },
    {
      id: "meles",
      name: "橡獾院 · Meles",
      short: "MELES",
      crest: "Ⅳ",
      motto: "大地韧性与琥珀守护",
      color: "#F2C55C",
      hex: 0xf2c55c,
      glow: "rgba(242, 197, 92, 0.55)",
      patronus: { name: "星林牡鹿", form: "stag", desc: "温润却不可动摇的银白鹿角驱散阴霾" }
    }
  ];

  const WAND_WOODS = [
    { name: "冬青木 Holly", trait: "危急时刻愈发澄明，天生契合守护与破暗魔咒", tone: "#C87D55" },
    { name: "黑胡桃木 Black Walnut", trait: "直觉敏锐而果决，出手凌厉，最厌犹豫不决", tone: "#5C3D2E" },
    { name: "接骨木 Elder", trait: "神秘而高傲的古老木质，极善驾驭变化与终极秘术", tone: "#8B7D6B" },
    { name: "紫杉木 Yew", trait: "生灭交织的非凡力量，在逆境对波中常爆发惊人潜能", tone: "#9E4638" },
    { name: "山楂木 Hawthorn", trait: "矛盾却坚韧，愈是复杂精妙的变形与攻防转换愈见锋芒", tone: "#B5936B" },
    { name: "英国橡木 English Oak", trait: "忠实沉稳，与实用魔咒及大范围控场有着深厚共鸣", tone: "#7C5634" }
  ];

  const WAND_CORES = [
    { name: "凤凰尾羽 Phoenix Feather", trait: "稀有且志向高远，擅长光明、复原与跨属性的惊艳发挥", aura: "#FF9F4A" },
    { name: "龙心弦 Dragon Heartstring", trait: "魔力澎湃炽烈，攻击咒语威力冠绝决斗场，成长极快", aura: "#FF574D" },
    { name: "独角兽尾毛 Unicorn Hair", trait: "极其稳定而纯粹，手势精度极高，很少施法失控", aura: "#88E2FF" },
    { name: "雷鸟尾羽 Thunderbird Tail", trait: "能感应风暴与先机，在反应格挡与闪电缴械中格外敏捷", aura: "#A68BFF" }
  ];

  const WAND_LENGTHS = ["10¾ 英寸 · 灵巧", "11¼ 英寸 · 柔韧", "12 英寸 · 匀称", "12¾ 英寸 · 刚硬", "13½ 英寸 · 威严"];

  const PERSONALITY_TITLES = [
    "破晓行者 · 冷静精准",
    "星象守望者 · 灵动敏锐",
    "决斗炽焰 · 果敢凌厉",
    "古籍炼金师 · 奇思妙手",
    "银雾护卫 · 重情重义"
  ];

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function generateWand(seedText, forcedIndex) {
    const h = forcedIndex != null ? (forcedIndex * 2654435761) >>> 0 : hashString(seedText || String(Math.random()));
    const wood = WAND_WOODS[h % WAND_WOODS.length];
    const core = WAND_CORES[(h >>> 4) % WAND_CORES.length];
    const length = WAND_LENGTHS[(h >>> 8) % WAND_LENGTHS.length];
    const title = PERSONALITY_TITLES[(h >>> 12) % PERSONALITY_TITLES.length];
    const stats = {
      power: 72 + ((h >>> 3) % 24),
      precision: 74 + ((h >>> 7) % 24),
      affinity: 76 + ((h >>> 11) % 22)
    };
    return {
      seed: h,
      wood,
      core,
      length,
      title,
      stats,
      summary: `这柄「${wood.name.split(" ")[0]} · ${core.name.split(" ")[0]}」选择了你。${wood.trait}；${core.trait}。`
    };
  }

  const SPELLS = [
    {
      id: "lumos",
      name: "荧光闪烁",
      latin: "Lumos!",
      tts: "Lumos!",
      gestureName: "↑ 向上直挑",
      gestureHint: "从下往上干脆挑起魔杖",
      category: "照明 · 破雾",
      color: "#FFE89E",
      glow: "#FFD166",
      manaCost: 0,
      manaGain: 22,
      damage: 8,
      speed: 1.35,
      universalSpot: {
        title: "暗夜镜廊",
        prop: "熄灭的浮空枝形吊灯与蒙尘魔镜",
        successText: "百支 beeswax 蜡烛齐明，暗夜魔镜浮现出隐藏的古老箴言！"
      },
      duelDesc: "驱散对手施放的黑雾视野并恢复 22 点魔力，起手极快。"
    },
    {
      id: "leviosa",
      name: "漂浮咒",
      latin: "Wingardium Leviosa!",
      tts: "Win-gar-di-um Le-vi-O-sa!",
      gestureName: "✓ 一挥一抖",
      gestureHint: "先向右下方轻沉一挥，再陡然向上挑起",
      category: "实用 · 控物",
      color: "#8BE9FF",
      glow: "#4CC9F0",
      manaCost: 15,
      manaGain: 0,
      damage: 20,
      speed: 0.95,
      universalSpot: {
        title: "魔药橱窗",
        prop: "白鹅羽毛、重铜坩埚与古籍",
        successText: "记住是一挥一抖！羽毛与黄铜坩埚伴着星尘稳稳悬浮在半空！"
      },
      duelDesc: "念动意念抛掷沉重魔法石柱砸向对手，击中可震断敌方护盾节奏。"
    },
    {
      id: "alohomora",
      name: "阿拉霍洞开",
      latin: "Alohomora!",
      tts: "Alo-ho-mo-ra!",
      gestureName: "┌ 钥匙折角",
      gestureHint: "先向上抬起，到顶点再干脆向右横拉（直角 90°）",
      category: "开锁 · 破禁",
      color: "#F3C669",
      glow: "#E09F3E",
      manaCost: 12,
      manaGain: 18,
      damage: 14,
      speed: 1.05,
      universalSpot: {
        title: "对角巷秘箱",
        prop: "缠满铜锁的霍格沃茨古木箱",
        successText: "黄铜锁扣咔哒弹开！金加隆光芒四溢，一只魔法巧克力蛙跳了出来！"
      },
      duelDesc: "撬开对手的防御结界并窃取 18 点魔力，破防兼续航。"
    },
    {
      id: "verto",
      name: "变形咒",
      latin: "Vera Verto!",
      tts: "Ve-ra Ver-to!",
      gestureName: "△ 炼金三角",
      gestureHint: "画出闭合三角形（左下→顶峰→右下→回左下）",
      category: "变形 · 奇趣",
      color: "#C49BFF",
      glow: "#9D4EDD",
      manaCost: 22,
      manaGain: 0,
      damage: 16,
      speed: 1.0,
      universalSpot: {
        title: "变形术讲台",
        prop: "天鹅绒垫上的银质高脚杯",
        successText: "银杯闪烁紫光，瞬间变成了一只眨着大眼睛的雪鸮与小青蛙！"
      },
      duelDesc: "把对手的魔杖短暂变成嘎嘎叫的小鸭子，打断施法并封印 1.2 秒！"
    },
    {
      id: "protego",
      name: "盔甲护身",
      latin: "Protego!",
      tts: "Pro-TE-go!",
      gestureName: "∩ 穹顶拱门",
      gestureHint: "从左向右画出一道圆润的拱桥弧线",
      category: "防御 · 弹反",
      color: "#69D2FF",
      glow: "#3A86FF",
      manaCost: 10,
      manaGain: 8,
      damage: 0,
      speed: 1.0,
      universalSpot: {
        title: "有求必应盾阵",
        prop: "高速飞来的游走球靶机",
        successText: "六边形秘银护盾轰然展开，将飞驰的游走球稳稳弹飞！"
      },
      duelDesc: "展开 1.4 秒护盾；若在敌方咒语命中前 0.45 秒精准格挡，将触发完美弹反！"
    },
    {
      id: "stupefy",
      name: "昏昏倒地",
      latin: "Stupefy!",
      tts: "STU-pe-fy!",
      gestureName: "→ 锐利右刺",
      gestureHint: "从左向右果断平挥横劈",
      category: "快攻 · 冲击",
      color: "#FF6B6B",
      glow: "#E63946",
      manaCost: 16,
      manaGain: 0,
      damage: 22,
      speed: 1.45,
      universalSpot: {
        title: "水晶靶廊",
        prop: "悬浮的绯红试炼晶石",
        successText: "猩红冲击波直贯晶石，炸出漫天璀璨碎星！"
      },
      duelDesc: "弹道最快的标准攻击咒语，适合抓破绽抢攻与触发双咒对波。"
    },
    {
      id: "expelliarmus",
      name: "除你武器",
      latin: "Expelliarmus!",
      tts: "Ex-pel-li-AR-mus!",
      gestureName: "⚡ Z 字闪电",
      gestureHint: "向右横拉 → 斜左下劈 → 再向右横拉，三笔成 Z",
      category: "破盾 · 缴械",
      color: "#FF8243",
      glow: "#FF4D2E",
      manaCost: 26,
      manaGain: 0,
      damage: 24,
      speed: 1.18,
      universalSpot: {
        title: "决斗木人桩",
        prop: "手持训练魔杖的黑橡木人偶",
        successText: "赤红闪电击中靶心，木人偶的魔杖旋转着飞向半空！"
      },
      duelDesc: "直接击碎盔甲护身，命中后令对手缴械 1.6 秒无法挥杖！"
    },
    {
      id: "patronum",
      name: "呼神护卫",
      latin: "Expecto Patronum!",
      tts: "Ex-PEC-to Pa-TRO-num!",
      gestureName: "○ 圆满光环",
      gestureHint: "稳稳画出一个完整闭合的光圈",
      category: "终极 · 守护神",
      color: "#D9F7FF",
      glow: "#7CE7FF",
      manaCost: 65,
      manaGain: 0,
      damage: 38,
      speed: 1.1,
      universalSpot: {
        title: "黑湖迷雾窗",
        prop: "窗外逼近的冰寒摄魂怪阴影",
        successText: "银白雾潮轰然爆发，你的守护神跃空而出，驱散黑湖长夜！"
      },
      duelDesc: "终极奥义（需 65 魔力）：召唤守护神贯穿全场，无视普通盾并回复 22 点生命！"
    }
  ];

  const AI_RIVALS = [
    {
      id: "dummy",
      name: "练功人偶 · 巴纳比",
      title: "一年级木桩助教",
      houseId: "meles",
      hp: 90,
      thinkMin: 2300,
      thinkMax: 3200,
      shieldChance: 0.2,
      spells: ["lumos", "stupefy", "leviosa", "protego"],
      quote: "「慢慢来，一年级新生，先学会对准木人桩吧。」"
    },
    {
      id: "sebastian",
      name: "级长 · 赛巴斯蒂安",
      title: "秘蛇院决斗冠军",
      houseId: "serpens",
      hp: 115,
      thinkMin: 1650,
      thinkMax: 2400,
      shieldChance: 0.42,
      spells: ["stupefy", "protego", "expelliarmus", "alohomora", "verto"],
      quote: "「你的起手太明显了，让我看看你的盔甲护身撑得住几秒。」"
    },
    {
      id: "moriarty",
      name: "黑魔防教授 · 格雷夫斯",
      title: "学院秘术首席",
      houseId: "corvus",
      hp: 140,
      thinkMin: 1250,
      thinkMax: 1900,
      shieldChance: 0.55,
      spells: ["stupefy", "protego", "expelliarmus", "verto", "leviosa", "patronum"],
      quote: "「真正的决斗，是在光芒相撞的那三秒里拼出信念。」"
    }
  ];

  root.MagicCatalog = Object.freeze({
    HOUSES,
    WAND_WOODS,
    WAND_CORES,
    SPELLS,
    AI_RIVALS,
    byId: id => SPELLS.find(s => s.id === id) || null,
    houseById: id => HOUSES.find(h => h.id === id) || HOUSES[0],
    generateWand
  });
})(typeof window !== "undefined" ? window : globalThis);
