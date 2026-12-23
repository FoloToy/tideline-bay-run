/* 体感游戏注册表：专区大厅、专区顶栏的游戏切换和每个游戏页头的切换都读这一份。
   上新游戏只在这里加一项。url 相对 motion/ 目录；page 是游戏页相对站点根的路径，
   游戏页用它判断自己是哪一个、以及怎样链到别的游戏。 */
window.MotionGames = (() => {
  "use strict";
  const list = [
    {id: "race", released: 2026112800, updatedAt: 20261223193348, title: "海湾竞速", short: "竞速", page: "index.html", art: "coast.jpg",
     tags: ["仅支持 Motion 版", "驾驶", "1–4 人"], grip: "横握 · 倾斜转向", pad: "仅支持 Motion 版 · 默认固件「体感手柄」",
     desc: "灯塔海岸三圈赛。压低一侧转向，前压加速、回拉刹车，车库里先练习再开赛。"},
    {id: "badminton", released: 2026120500, updatedAt: 20261213224342, title: "潮汐羽球", short: "羽球", page: "badminton/index.html", art: "badminton/assets/keyart.webp",
     tags: ["仅支持 Motion 版", "挥拍", "1–4 人"], grip: "竖握 · 挥动击球", pad: "仅支持 Motion 版 · 默认固件「体感手柄」",
     desc: "先做挥拍练习：正手、反手、轻挥吊球、加速快挥。比赛先得 7 分获胜。"},
    {id: "fishing", released: 2026121116, updatedAt: 20261221190500, title: "听潮 · 深蓝之约", short: "钓鱼", page: "fishing/index.html", art: "fishing/cover.jpg",
     tags: ["仅支持 Motion 版", "海钓", "1–2 台手柄"], grip: "持竿 · 扬竿摇轮", pad: "仅支持 Motion 版 · 默认固件「体感手柄」",
     desc: "向前或侧向甩竿，跟提示扬竿，钓上第一尾后也可以自己读漂。单柄自动收线，双柄用 P2 摇轮。"},
    {id: "magic", released: 2026121123, updatedAt: 20261217170000, title: "Folo 魔法学院", short: "魔法", page: "magic/index.html", art: "magic/cover.png",
     tags: ["仅支持 Motion 版", "魔法", "1–2 人"], grip: "竖握 · 手势施法", pad: "仅支持 Motion 版 · 默认固件「体感手柄」",
     desc: "先校准并认领魔杖，学完五行手势后挑战电脑，或用两支魔杖在同一台电脑上对决。"}
  ].sort((first, second) => second.updatedAt - first.updatedAt);
  let started = false;
  function recordPlay() {
    const id = document.body.dataset.game;
    if (started || !byId(id) || !/^https?:$/.test(location.protocol)) return;
    started = true;
    fetch("/motion-games/started/" + id, {
      headers: { "X-Motion-Start": "1" }, cache: "no-store", credentials: "omit",
      mode: "same-origin", referrerPolicy: "no-referrer", keepalive: true
    }).catch(() => {});
  }
  const byId = id => list.find(game => game.id === id) || null;
  /* 从某个页面（相对站点根的深度 depth）链到游戏或专区。 */
  const up = depth => "../".repeat(depth);
  const href = (id, depth = 0) => up(depth) + byId(id).page;
  const zone = (depth = 0) => up(depth) + "motion/";
  return Object.freeze({list: Object.freeze(list), byId, href, zone, recordPlay});
})();
