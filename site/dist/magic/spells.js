(function (root) {
  "use strict";

  // Every user-facing text is {zh, en}; the page picks one with MotionI18n.
  const HOUSES = [
    { id: "ember", name: { zh: "赤焰院", en: "Ember" }, colorName: { zh: "朱红", en: "Vermilion" }, motto: { zh: "勇气", en: "Courage" }, short: "EMBER", crest: "Ⅰ", color: "#E86A4A", hex: 0xe86a4a },
    { id: "tide", name: { zh: "沧澜院", en: "Tide" }, colorName: { zh: "湛蓝", en: "Sky blue" }, motto: { zh: "洞察", en: "Insight" }, short: "TIDE", crest: "Ⅱ", color: "#69C9FF", hex: 0x69c9ff },
    { id: "grove", name: { zh: "青林院", en: "Grove" }, colorName: { zh: "翠绿", en: "Jade green" }, motto: { zh: "成长", en: "Growth" }, short: "GROVE", crest: "Ⅲ", color: "#57D99A", hex: 0x57d99a },
    { id: "harvest", name: { zh: "金穗院", en: "Harvest" }, colorName: { zh: "金黄", en: "Gold" }, motto: { zh: "守护", en: "Guardian" }, short: "HARVEST", crest: "Ⅳ", color: "#F2C55C", hex: 0xf2c55c }
  ];

  // Spell IDs are also stored in existing wand profiles.
  const SPELLS = [
    {
      id: "stupefy",
      name: { zh: "流星击", en: "Starbolt" },
      latin: "Astra!",
      icon: "→",
      gesture: { zh: "向右一扫", en: "Sweep right" },
      hint: { zh: "杖尖从左往右，果断扫过去", en: "Flick the tip from left to right" },
      lcd: { zh: "流星击", en: "STARBOLT" },
      duel: { zh: "直线飞出的银色流星。能击穿「星盾术」，但会被「雷霆夺杖」熔断。", en: "A silver meteor that flies straight. It pierces Starshield, but Thunder Snatch melts it." },
      spot: {
        title: { zh: "水晶靶廊", en: "Crystal Range" },
        prop: { zh: "悬浮的绯红试炼晶石", en: "A floating crimson target crystal" },
        success: { zh: "银色流星直贯晶石，炸出漫天碎星！", en: "A silver meteor shatters the crystal into stars!" }
      }
    },
    {
      id: "protego",
      name: { zh: "星盾术", en: "Starshield" },
      latin: "Scutum!",
      icon: "↑",
      gesture: { zh: "向上一挑", en: "Lift up" },
      hint: { zh: "杖尖朝自己这边往上一挑，像举起盾牌", en: "Lift the tip up toward you, like raising a shield" },
      lcd: { zh: "星盾术", en: "STARSHIELD" },
      duel: { zh: "在身前撑起绿色星盾。挡住「雷霆夺杖」和「星辉光环」，把「镇岳印」反弹回去；只怕「流星击」。", en: "Raises a green star shield. It blocks Thunder Snatch and Star Halo and throws Earth Seal back. Only Starbolt breaks it." },
      spot: {
        title: { zh: "护盾演练场", en: "Shield Drill" },
        prop: { zh: "高速飞来的训练铁球", en: "An iron training ball flying at you" },
        success: { zh: "六边形护盾轰然展开，把铁球稳稳弹飞！", en: "A hexagonal shield flares and bats the ball away!" }
      }
    },
    {
      id: "expelliarmus",
      name: { zh: "雷霆夺杖", en: "Thunder Snatch" },
      latin: "Fulmen!",
      icon: "Z",
      gesture: { zh: "Z 字闪电", en: "Z bolt" },
      hint: { zh: "向右 → 斜向左下 → 再向右，一笔画成 Z", en: "Right → down-left → right, in one stroke" },
      lcd: { zh: "雷霆夺杖", en: "THUNDER SNATCH" },
      duel: { zh: "Z 字闪电，打飞对手的魔杖。能熔断「流星击」，但会被「星辉光环」浇灭。", en: "Zigzag lightning that knocks the wand away. It melts Starbolt, but Star Halo douses it." },
      spot: {
        title: { zh: "决斗木人桩", en: "Dueling Dummy" },
        prop: { zh: "手持训练魔杖的黑橡木人偶", en: "An oak dummy holding a practice wand" },
        success: { zh: "闪电击中靶心，木人偶的魔杖旋转着飞上半空！", en: "Bullseye! The dummy's wand spins into the air!" }
      }
    },
    {
      id: "terra", name: { zh: "镇岳印", en: "Earth Seal" }, latin: "Terra!", icon: "↓",
      gesture: { zh: "向下一点", en: "Strike down" },
      hint: { zh: "从高处向下划一笔，像给泥土盖章", en: "Draw straight down, as if stamping clay" },
      lcd: { zh: "镇岳印", en: "EARTH SEAL" },
      duel: { zh: "地面裂开，石柱从对手脚下冲起。能压碎「星辉光环」，但会被「星盾术」反弹。", en: "The ground splits and stone pillars burst up under your rival. It crushes Star Halo, but Starshield throws it back." },
      spot: {
        title: { zh: "砂岩庭", en: "Sandstone Court" }, prop: { zh: "地面下的岩印", en: "A seal buried in the ground" },
        success: { zh: "泥土松开，一圈砂岩应声升起。", en: "The ground stirs and a crown of sandstone rises." }
      }
    },
    {
      id: "patronum",
      name: { zh: "星辉光环", en: "Star Halo" },
      latin: "Lumen Orbis!",
      icon: "○",
      gesture: { zh: "画一个圈", en: "Draw a circle" },
      hint: { zh: "稳稳画一个完整的圆圈", en: "Draw one full, steady circle" },
      lcd: { zh: "星辉光环", en: "STAR HALO" },
      duel: { zh: "放出一圈旋转的星辉光环。能浇灭「雷霆夺杖」，但会被「镇岳印」压碎。", en: "Sends out a spinning ring of starlight. It douses Thunder Snatch, but Earth Seal crushes it." },
      spot: {
        title: { zh: "湖畔迷雾窗", en: "Misty Lake Window" },
        prop: { zh: "窗外逼近的冰寒阴影", en: "Icy shadows creeping past the window" },
        success: { zh: "星辉光环轰然展开，银光如潮，驱散长夜！", en: "A halo of starlight bursts out and drives the night away!" }
      }
    }
  ];

  for (const s of SPELLS) {
    const { bySpell, byId, next, SHIELD } = root.MagicElements;
    const e = bySpell[s.id];
    const name = id => SPELLS.find(x => x.id === byId[id].spell).name;
    const beats = name(next(e.id, 2)), fears = name(next(e.id, 3));
    s.element = e.id;
    s.color = e.color;
    s.effect = s.duel;
    s.matchup = e.id === SHIELD
      ? { zh: "反弹" + beats.zh + " · 挡其余 · 怕" + fears.zh, en: "Reflects " + beats.en + " · blocks the rest · fears " + fears.en }
      : { zh: "克" + beats.zh + " · 怕" + fears.zh, en: "Beats " + beats.en + " · fears " + fears.en };
  }

  const WOODS = [
    { id: "walnut", name: { zh: "黑胡桃木", en: "Black walnut" }, tone: "#5C3D2E", quick: true, trait: { zh: "直觉敏锐、出手果决，最讨厌犹豫", en: "sharp instincts, decisive, hates hesitation" } },
    { id: "holly", name: { zh: "冬青木", en: "Holly" }, tone: "#C87D55", quick: true, trait: { zh: "越是危急越清醒，天生擅长守护", en: "grows clearer in danger, a natural protector" } },
    { id: "hawthorn", name: { zh: "山楂木", en: "Hawthorn" }, tone: "#B5936B", quick: true, trait: { zh: "矛盾又坚韧，攻防转换最见锋芒", en: "contradictory yet tough, shines when switching attack and defence" } },
    { id: "oak", name: { zh: "橡木", en: "Oak" }, tone: "#7C5634", quick: false, trait: { zh: "忠实沉稳，一旦认主终生不变", en: "loyal and steady, once bonded never changes" } },
    { id: "yew", name: { zh: "紫杉木", en: "Yew" }, tone: "#9E4638", quick: false, trait: { zh: "逆境中常爆发惊人的力量", en: "often unleashes startling power when cornered" } },
    { id: "cherry", name: { zh: "樱桃木", en: "Cherry" }, tone: "#A0412D", quick: false, trait: { zh: "看似温和，实则藏着凌厉的锋芒", en: "gentle on the surface, keen beneath" } }
  ];

  // The core follows the spell the player cast best, so the wand really "reads" them.
  const CORES = {
    terra: { name: { zh: "琥珀", en: "Amber" }, aura: "#ecb66d", house: "harvest", reason: { zh: "落杖时的沉稳让这枚琥珀认出了你", en: "the amber recognised the steadiness of your downward stroke" } },
    stupefy: { name: { zh: "流星铁", en: "Meteor iron" }, aura: "#FF574D", house: "ember", reason: { zh: "你的「流星击」又狠又快——流星铁最喜欢敢先出手的人", en: "your Starbolt was fierce and fast — meteor iron loves those who strike first" } },
    protego: { name: { zh: "月光石", en: "Moonstone" }, aura: "#88E2FF", house: "harvest", reason: { zh: "你的「星盾术」稳如磐石——月光石只追随沉着的守护者", en: "your Starshield was rock steady — moonstone follows only calm protectors" } },
    expelliarmus: { name: { zh: "雷晶", en: "Storm crystal" }, aura: "#A68BFF", house: "tide", reason: { zh: "你的「雷霆夺杖」干净利落——雷晶偏爱反应敏捷的巫师", en: "your Thunder Snatch was clean and quick — storm crystal favours fast reflexes" } },
    patronum: { name: { zh: "星尘", en: "Stardust" }, aura: "#FF9F4A", house: "grove", reason: { zh: "你画出的光圈圆满完整——星尘只回应心志高远的人", en: "your circle was whole and bright — stardust answers only the ambitious" } }
  };

  const LENGTHS = [
    { max: 14, text: { zh: "10¾ 英寸", en: "10¾ inches" } },
    { max: 20, text: { zh: "11½ 英寸", en: "11½ inches" } },
    { max: 27, text: { zh: "12¼ 英寸", en: "12¼ inches" } },
    { max: Infinity, text: { zh: "13 英寸", en: "13 inches" } }
  ];

  const FLEX = [
    { min: 0.75, text: { zh: "坚韧笔直", en: "unyielding" } },
    { min: 0.55, text: { zh: "柔中带刚", en: "pliant" } },
    { min: 0, text: { zh: "相当柔韧", en: "quite supple" } }
  ];

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /* profile: {best, accuracy 0..1, duration ms, size deg} from the gesture lessons.
   * The same player and pad get the same wand; how they cast decides which. */
  const WAND_STYLES = [
    { id: "reed", name: { zh: "行旅杖", en: "Wayfarer" }, tier: { zh: "常见", en: "Common" }, detail: { zh: "细长直杖，握柄上有两道黄铜箍。", en: "A slender straight shaft with twin brass bands on the grip." }, weight: 60 },
    { id: "thorn", name: { zh: "荆枝杖", en: "Briar" }, tier: { zh: "少见", en: "Uncommon" }, detail: { zh: "弯曲的枝条长出三枚侧芽，树藤绕住握柄。", en: "Three buds branch from a crooked stem above a vine-wrapped grip." }, weight: 28 },
    { id: "crescent", name: { zh: "月弧杖", en: "Moonbow" }, tier: { zh: "稀有", en: "Rare" }, detail: { zh: "银色月牙托住悬空的杖芯，杖身带有清晰的棱面。", en: "A silver crescent cups a floating core above a faceted shaft." }, weight: 10 },
    { id: "orbit", name: { zh: "双曜杖", en: "Orrery" }, tier: { zh: "传说", en: "Legendary" }, detail: { zh: "双股螺旋在杖首分开，两道倾斜的星环环抱水晶。", en: "Twin spirals open into tilted orbital rings around an exposed crystal." }, weight: 2 }
  ];

  function styleForSN(sn) {
    let n = hashString("academy/wand-form/1/" + sn) % 100;
    for (const style of WAND_STYLES) {
      if (n < style.weight) return style;
      n -= style.weight;
    }
  }

  function chooseWand(profile = {}, seedText = "", legacySeed = null) {
    const h = legacySeed ?? hashString(`${seedText}|${profile.best || ""}`);
    const originalCores = ["stupefy", "protego", "expelliarmus", "patronum"];
    const coreId = CORES[profile.best] ? profile.best : originalCores[h % originalCores.length];
    const core = CORES[coreId];
    const quick = (profile.duration || 900) < 850;
    const pool = WOODS.filter(w => w.quick === quick);
    const wood = pool[(h >>> 5) % pool.length];
    const size = profile.size || 20;
    const length = LENGTHS.find(l => size < l.max).text;
    const accuracy = Math.max(0, Math.min(1, profile.accuracy ?? 0.6));
    const flex = FLEX.find(f => accuracy >= f.min).text;
    const stats = {
      power: Math.round(70 + Math.min(1, size / 30) * 22 + (h % 6)),
      precision: Math.round(64 + accuracy * 32),
      affinity: Math.round(72 + ((h >>> 9) % 20))
    };
    const both = fn => ({ zh: fn("zh"), en: fn("en") });
    return {
      seed: h,
      style: styleForSN(seedText),
      coreId,
      wood,
      core,
      length,
      flex,
      stats,
      house: HOUSES.find(x => x.id === core.house) || HOUSES[0],
      title: both(l => (l === "zh" ? `${wood.name.zh} · ${core.name.zh}` : `${wood.name.en} · ${core.name.en}`)),
      spec: both(l => (l === "zh" ? `${length.zh} · ${flex.zh}` : `${length.en} · ${flex.en}`)),
      summary: both(l => (l === "zh"
        ? `${wood.name.zh}，${wood.trait.zh}；${core.name.zh}杖芯。${core.reason.zh}。`
        : `${wood.name.en}: ${wood.trait.en}. ${core.name.en} core — ${core.reason.en}.`))
    };
  }

  const AI_RIVALS = [
    {
      id: "dummy",
      name: { zh: "练功人偶 · 阿木", en: "Timber the Dummy" },
      title: { zh: "一年级木桩助教", en: "First-year practice dummy" },
      houseId: "harvest"
    },
    {
      id: "sebastian",
      name: { zh: "级长 · 里昂", en: "Prefect Leon" },
      title: { zh: "青林院决斗冠军", en: "Grove dueling champion" },
      houseId: "grove"
    },
    {
      id: "graves",
      name: { zh: "秘术教授 · 维恩", en: "Professor Vane" },
      title: { zh: "学院秘术首席", en: "Head of Arcane Defence" },
      houseId: "tide"
    }
  ];

  root.MagicCatalog = Object.freeze({
    HOUSES,
    SPELLS,
    WOODS,
    CORES,
    AI_RIVALS,
    WAND_STYLES,
    byId: id => SPELLS.find(s => s.id === id) || null,
    houseById: id => HOUSES.find(h => h.id === id) || HOUSES[0],
    chooseWand
  });
})(typeof window !== "undefined" ? window : globalThis);
