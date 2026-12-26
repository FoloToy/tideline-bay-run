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

  // The room API and older clients know four families. Each wood/core pairing
  // resolves to the same named model on both screens without exchanging a serial.
  const WAND_STYLES = [
    { id: "reed", name: { zh: "行旅杖", en: "Wayfarer" }, weight: 60 },
    { id: "thorn", name: { zh: "荆枝杖", en: "Briar" }, weight: 28 },
    { id: "crescent", name: { zh: "月弧杖", en: "Moonbow" }, weight: 10 },
    { id: "orbit", name: { zh: "双曜杖", en: "Orrery" }, weight: 2 }
  ];

  function design(form, id, zh, en, story, lore, sample) {
    return { form, id, name: { zh, en }, story: { zh: story, en: lore }, sample };
  }

  const DESIGNS = [
    design("reed", "wings", "霜羽", "Frostwing", "雪夜里，第一片羽毛落在守夜人的肩上。如今它的银翼仍会为人展开。",
      "The first feather settled on a watchkeeper one snowy night. Its silver wings still open to shelter others.", "protego"),
    design("reed", "compass", "北辰", "Northstar", "杖尖的四芒星曾为失路的船队指过一整夜的方向。",
      "Its four-point star once guided a lost fleet through a moonless night.", "terra"),
    design("reed", "lotus", "朝莲", "Dawnlotus", "莲瓣合拢时，里面藏着学院湖面上的第一缕晨光。",
      "Folded petals keep the first light that touched the academy lake.", "patronum"),
    design("reed", "lyre", "鸣弦", "Skyharp", "拨动金弦，能听见很久以前有人在塔楼里哼过的小调。",
      "Brush the golden strings to hear a tune once hummed in the bell tower.", "expelliarmus"),
    design("reed", "comet", "流萤", "Firefly", "一对长长的光尾，来自两只不肯熄灯的林间萤火虫。",
      "Two fireflies who refused to dim their lights left these long ribbons behind.", "stupefy"),
    design("reed", "spire", "冰棱", "Icetower", "三座冰塔在极夜里结成，最细的那一座还在生长。",
      "Three spires froze in the polar night. The smallest is still growing.", "protego"),
    design("thorn", "stag", "鹿鸣", "Hartcall", "白鹿每年春天留下一枝新角。只有最安静的巫师能听见林中的回声。",
      "Each spring the white stag leaves an antler behind. Stillness brings out its forest echo.", "terra"),
    design("thorn", "rose", "蔷薇", "Wildrose", "旧花园的最后一朵蔷薇，连同保护它的刺一起封在杖上。",
      "The last rose of the old garden lives here, together with the thorns that kept it safe.", "stupefy"),
    design("thorn", "serpent", "灵蛇", "Viper", "盘在杖身上的小蛇守着一颗光珠，一遇危险就会睁眼。",
      "A coiled serpent guards a pearl of light. Its eyes open at the first sign of danger.", "expelliarmus"),
    design("crescent", "moon", "弦月", "Moonrise", "银月托住了一颗坠落的星。每逢新月，星光就会透过杖尖。",
      "A silver crescent caught a falling star. Its light shines through at each new moon.", "protego"),
    design("crescent", "sun", "日冕", "Suncrest", "日食那天，山巅最后一圈阳光化作了杖首的金冠。",
      "On the day of the eclipse, the last rim of sunlight became a golden crown.", "patronum"),
    design("orbit", "orbit", "双曜", "Twin Suns", "两颗小星沿着相交的星环追逐。每次相逢，都有一粒星尘落下。",
      "Two tiny stars chase each other on crossing orbits. Each meeting sheds a grain of stardust.", "expelliarmus")
  ];

  const families = Object.fromEntries(WAND_STYLES.map(s => [s.id, DESIGNS.filter(d => d.form === s.id)]));
  // Offsets in opposite pairs keep all six Wayfarers in the draw even if
  // every lesson is skipped (three slow woods and the four original cores).
  const coreOffset = { stupefy: 0, protego: 2, expelliarmus: 3, patronum: 5, terra: 1 };
  function readWand({ form, wood, core }) {
    const style = WAND_STYLES.find(s => s.id === form) || WAND_STYLES[0];
    const index = Math.max(0, WOODS.findIndex(w => w.id === wood));
    const coreId = Object.hasOwn(CORES, core) ? core : "stupefy";
    const family = families[style.id];
    return { style, wood: WOODS[index], coreId, core: CORES[coreId],
      design: family[(index + coreOffset[coreId]) % family.length] };
  }

  function wandLook(wand) {
    return { form: wand.style.id, wood: wand.wood.id, core: wand.coreId };
  }

  const specimens = WAND_STYLES.flatMap(s => WOODS.flatMap(w =>
    Object.keys(CORES).map(core => readWand({ form: s.id, wood: w.id, core }))));

  function specimen(model) {
    return specimens.find(w => w.design === model && w.coreId === model.sample);
  }

  function trialPlan(wand) {
    // Two distinct misfits precede the bonded wand. Randomise their designs,
    // keeping the same line-up on resume and on a read-only replay.
    const pick = (items, key) => items[hashString(wand.seal + "/" + key) % items.length];
    const wands = [wand];
    for (let i = 1; i <= 2; i++) {
      const pool = specimens.filter(w => wands.every(other =>
        w.design.id !== other.design.id && w.wood.id !== other.wood.id && w.coreId !== other.coreId));
      const model = pick([...new Set(pool.map(w => w.design))], "model" + i);
      wands.push(pick(pool.filter(w => w.design === model), "sample" + i));
    }
    return { wands: [wands[1], wands[2], wand], winner: 2 };
  }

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
    // R2 is reserved for new local draws. Preserve serial, B- and migrated
    // bonds exactly, including the two imperfect wands on either side of a reload.
    const draw = legacySeed == null && /^R2-[A-F0-9]{12}$/.test(seedText);
    const any = (pool, key) => pool[hashString("academy/" + key + "/" + seedText) % pool.length];
    const coreId = CORES[profile.best] ? profile.best :
      draw ? any(Object.keys(CORES), "core") : originalCores[h % originalCores.length];
    const core = CORES[coreId];
    const quick = (profile.duration || 900) < 850;
    const pool = WOODS.filter(w => w.quick === quick);
    const wood = draw && !profile.duration ? any(WOODS, "wood") : pool[(h >>> 5) % pool.length];
    const size = profile.size || (draw ? any([13, 16, 19, 22, 26, 29], "length") : 20);
    const length = LENGTHS.find(l => size < l.max).text;
    const accuracy = Math.max(0, Math.min(1, profile.accuracy ?? 0.6));
    const flex = (draw && profile.accuracy == null ? any(FLEX, "flex") : FLEX.find(f => accuracy >= f.min)).text;
    const stats = {
      power: Math.round(70 + Math.min(1, size / 30) * 22 + (h % 6)),
      precision: Math.round(64 + accuracy * 32),
      affinity: Math.round(72 + ((h >>> 9) % 20))
    };
    const both = fn => ({ zh: fn("zh"), en: fn("en") });
    return {
      seed: h,
      seal: hashString("academy/bond/1/" + seedText + "/" + h).toString(16).padStart(8, "0").toUpperCase(),
      ...readWand({ form: styleForSN(seedText).id, wood: wood.id, core: coreId }),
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
    WAND_STYLES, DESIGNS, wandLook, readWand, trialPlan, specimen,
    byId: id => SPELLS.find(s => s.id === id) || null,
    houseById: id => HOUSES.find(h => h.id === id) || HOUSES[0],
    chooseWand
  });
})(typeof window !== "undefined" ? window : globalThis);
