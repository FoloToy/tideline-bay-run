# 海湾竞速 · Tideline Bay Run

海湾竞速是一款六车同场的网页体感赛车游戏。可以用 AI Passport 的陀螺仪转向、前压加速、回拉刹车，也支持键盘和触屏。当前体感专区使用 AI PASSPORT Motion 版默认固件的「体感手柄」。旧版赛车、羽球离线包的固件另见下文。

## 开发与投稿体感游戏

从 [AI Agent 体感游戏开发指南](kit/README.md) 开始，运行横握示例、接入已连接手柄、校准与练习、生成 ZIP，按 [通用验收表](kit/ACCEPTANCE.md) 自测后提交 [游戏 PR](.github/PULL_REQUEST_TEMPLATE/motion-game.md)。

要把已有的游戏打磨到成品，先读 [打磨手册](docs/motion/polish-playbook.md)，再用 [画面与性能实验工具](tools/lab/README.md) 录制、对比和测帧率。

## 试玩和开发

在[下载页](https://github.com/FoloToy/tideline-bay-run/releases)获取离线试玩包，解压后用桌面 Chrome 或 Edge 打开 `Bay-Run.html`（赛车）或 `Tideline-Club.html`（羽球）。两款游戏都可在本机运行，手柄也在本机配对。用 iPad 玩羽球时，先在同一局域网的 Mac 运行包内的 `iPad球场.command`，再到 iPad 球场选择一至四人。

克隆后可以直接启动本地静态服务器。不要换成 `python3 -m http.server`，它的连接队列太短，一次加载几十个脚本时会丢请求，页面看起来像坏了。

```sh
git clone https://github.com/FoloToy/tideline-bay-run.git
cd tideline-bay-run
python3 tools/serve-arcade.py --port 8000
```

四款游戏均可点「观看教学视频」。视频使用默认固件和真实设备的参考模型演示连接与动作，按需加载。大厅按 `updatedAt`（北京时间，年月日时分秒）从新到旧排列，游玩数相同时按同样规则排序。更新某款游戏的玩法时，同步维护 `motion/games.js` 中的时间及官网的游戏目录。

教学素材的制作脚本在 `tools/`。用 Blender 4.5 的 bpy 运行 `lesson-model.py <官网 assets 目录> <制作目录>/frames`，以设备参考 STL 和正面实拍纹理生成手柄、手套及动作序列。用 `lesson-lines.json` 和魔法学院的中英文导师音色准备 `sound/` 音轨，再运行 `python3 tools/build-lessons.py <制作目录>` 生成中英文影片和动作图集。配音密钥和原始设备模型不随网页分发。

大厅可按任意顺序连接 P1–P4，选择和每只手柄屏幕匹配的 Passport 名称。P1 选择游戏。「管理手柄」可以逐只添加、断开或全部断开。魔法和钓鱼使用前两只手柄，P3、P4 保持待用。已有「体感手柄」时不需要恢复固件。如果首页没有该入口，在专区打开「恢复默认固件」，扫描自己设备背面的二维码，按专属页面的步骤恢复。不要公开含设备密钥的链接。完整恢复会覆盖现有内容。

手柄连接后保持静止约半秒。默认固件支持六轴时，每只手柄单独检测重力和转速的稳定性，取静止转速的中位数消除漂移。校准随专区蓝牙连接保留，换游戏不清除，断开后重新测量。移动、无效帧和成批到达的瞬时数据不会当作静止，收不到六轴的设备继续用固件支持的输入模式。握姿与动作方向由各游戏单独学习。

- 海湾竞速里，每位玩家先三键朝下，自然横握约半秒。车库和倒计时会按各自握姿回正，比赛中持续转向或踩住油门不会改变中点。
- 潮汐羽球里，P1 在首页用侧键切换人数。其他玩家可以用中键检查自己的手柄。分屏亮起「现在挥拍」时就可以接球。
- 听潮里，P1 扬竿，单柄会自动收线。双柄模式用左手侧握 P2 连续画圈，准备页会从动作示范切到实时预览。停手后保留这次的圈数。
- 魔法学院支持两支魔杖独立施法。选手可以分别校正方向，P2 无需先完成入学。

### Folo 魔法学院

运行 `python3 tools/serve-arcade.py`，打开[本机魔法学院](http://127.0.0.1:8788/magic/)。首次来访会收到信使送来的入学信。点蜡封拆信，选「学习魔法」试杖、分院和练习五行咒语，或选「直接决斗」挑战阿木。跳过教程不会把课程记为已学。回访从大厅开始，随时可以重读入学信。

本仓库的独立页与官网的 Motion 游戏包共用玩法和画面。独立页可用本机存档和原有同源入学服务联调。官网包通过宿主接入存档、手柄、暂停和教学视频。重建游戏包、验证和媒体规格见[魔法学院维护说明](docs/motion/magic.md)。

竖握手柄。按住上键画一笔，松开施法。短按中键回正，下键确认。独立大厅里也可以点上键确认，长按上键学习魔法，长按中键打开菜单。大屏菜单与按键指引由专区接管。没有手柄时可用鼠标或手指画咒，电脑决斗还可用数字键 1 到 5 试招。

在大厅的魔杖设置中可以分别校准 P1 和 P2。竖握，短按下键或点「记录中心」，拿稳约一秒。松开按键，向右倾斜、回正，跟随提示检查方向，再按下键继续。如果第一下倾斜偏斜较大，按提示向左轻倾再回正。

魔杖铺有十二款魔杖。首次到访时，每名新玩家随机获得一组互不重复的候选魔杖。第一支喷出火星，第二支冒烟，第三支认主。先决斗再选杖、刷新、重温选杖和再来一局都会保留原来的契印。旧记录沿用原有的认主方式，款式和稀有度不影响战力。

决斗结束后可以再来一局、返回大厅或邀请第二名玩家。选择「双人 PK」后可直接同屏试玩，也可依次连接两只手柄。对局中双方的魔杖外形不同。若两名老玩家恰好同款，P2 本系列会借用另一款，原档案不变。运行 `node --test tests/magic-wand.cjs` 验证款式分布、认主和模型。

实战握姿和校准握姿不同时，可以在对应玩家的「检查方向」中点「实战右扫校正」。换用对战时的握法，按住上键向右画一横，松开，确认后按 OK。两人各自记录施法方向，菜单指针保持原来的倾斜轴。用已知动作核对识别出的咒语，不能把出招数视为正确数。

支持六轴数据的手柄在按住上键时用陀螺仪记录相对轨迹，每一笔从图案起点开始。手柄只提供双轴倾角时，竖握、用杖尖向左右倾斜。真实手势判定与引导图位置无关，画完松开才结算。手柄暂时丢失上键状态时，游戏会短暂保留未画完的轨迹。

电脑决斗和双人同屏默认使用「连击对决」，也可以切到「经典回合」。每招按住上键画一笔，松开就能接下一笔。电脑等玩家先出招，两支魔杖各自记录轨迹。连击对决每人 30 点生命，命中后 2.2 秒内再命中可以续连。试试 Z → 下压 → 右扫，普通命中伤 2 点，相生命中加 1 点，重复同招基础伤害降到 1 点。每第三击换招再加 1 点。双方同招对撞会抵消，上挑能挡一次攻击，持续 1.35 秒或到自己再次出招。挨到三连击后，1.25 秒内单独回击命中能断连。实战结算显示成功识别手势的次数，无法自动判断施法者原来想出哪一招。

连击逻辑在 `site/dist/magic/combat.js`，独立于渲染和经典回合。每人最多预存两招，命中停顿期间继续采集。经典回合亮招时可以提前画好下一招，对拼期间挥动魔杖仍用于推光环。运行 `node --test tests/magic-combat.cjs tests/motion-input.cjs` 和 `node site/dist/magic/test-gestures.mjs` 可复查输入、连招与经典规则。

决斗音频在「声音」里分开控制。默认背景音乐音量为 29%，解说开口时自动降低伴奏。电脑对局用「你 / 对手」，同屏用「一号 / 二号」。同招同时施放合报，快速连招省去重复的称呼。为避免延迟堆积，最多保留三句待播解说，超过 2.45 秒的旧报招不再播放。暂停清空待播语音，结束时停止音乐。

配乐 `moonlit-dais.mp3` 由 `python3 tools/build-magic-score.py` 用 NumPy 和 FFmpeg 生成，128 BPM、32 小节。解说脚本收在 `tools/magic-voices.json` 的 `arena-*` 条目里，沿用火山引擎中文小何与英式英语导师，预生成的 MP3 随游戏加载。浏览器只播放静态音频。可以用 `node --test tests/magic-audio.cjs` 检查排队、合报与本地音频完整性。

在本机 localhost、127.0.0.1 或魔法学院独立页的 `?debug=1` 下，连手柄后可在大厅打开「测方向」或「测手势」。方向测试默认只读。先点「试用」复测，确认后点「保存到本机」才覆盖这台手柄的校准。手势测试分成采样、验收和 Z 与圆专项，点击已测完的单招可重新测五笔。记录仅放在当前标签页的 sessionStorage，回放与新动作分开统计，未识别和错招都记为失败。

在桌面 Chrome 或 Edge 打开[本地车库](http://localhost:8000/)。点「开始比赛」进入四席准备区，每位车手在自己的空位添加手柄，左右选车型、车漆与装饰，中键确认。车手可独立练习或准备，全员准备后按中键或点击「开始比赛」发车。键盘 / 触屏可加入第一席。两人左右分屏，三至四人用四宫格。每位玩家有独立视角、道具和小屏。

车库里的「练习模式」和每席的练习按钮都提供握姿、左转、右转、刹车、加速及道具动画。完成后回到本席准备。羽球首页可直接选择一至四人和查看组队关系，预挥时立即出拍，羽球进入有效击球范围时才结算碰球。专区使用默认固件，首页缺少「体感手柄」时打开 [恢复默认固件](https://ai-passport.folotoy.cn/guides/restore-factory-firmware/)。

用桌面 Chrome 或 Edge 打开 `site/dist/index.html`。便携试玩包中的两个 HTML 可离线运行。车库、车型卡和赛道共用同一套三维资产。选择车漆或配件后，网页重新渲染该车型的缩略图。所有性能按游戏平衡设定。

- `site/dist/cars.js` 定义车型、车漆与配件，调用 models/ 中相应的几何和材质。
- 车库顶栏的「连接手柄」用于蓝牙配对，「测试手柄」可单独验证持续倾角、三键按下与松开，以及小屏测试码。
- `site/dist/circuit.js` 建立海湾赛道及按距离、横向偏移采样的位置和朝向。
- `site/dist/race-model.js` 处理自动加速、路肩减速、碰撞、AI、道具、圈数与名次。
- `site/dist/race-view.js` 渲染车库和追尾视角，`race.js` 连接网页、手柄和游戏状态。
- `site/dist/badminton/` 保留羽球的配对、人机、分屏和局域网中继逻辑。羽球首页和「已准备」菜单有「挥拍练习」：正手、反手、轻挥吊球、加速快挥各两次，小球场按比赛规则显示落点和球速（`badminton/drill.js`）。
- `site/dist/motion/` 是体感游戏专区：专区页保留 P1 至 P4 的蓝牙连接和通知通道，游戏在同源 iframe 里按席位借用。切换时只释放本游戏的控制权，专区顶栏的「管理手柄」可断开指定席位或全部席位。未进游戏时手柄上键 / 中键切换、下键进入；「返回专区」或浏览器后退会释放认领、保留连接。本地打开 [http://localhost:8000/motion/](http://localhost:8000/motion/)（iframe 共享连接需要 http 源，不能用 file://）。所有体感游戏共用 AI PASSPORT 默认固件里的「体感手柄」，恢复说明在 `motion/pad-setup.js`。专区和各游戏都可打开，直接访问 `/motion/#setup` 也可以查看。专区页头页脚沿用官网样式：`motion/site-chrome.css` 由官网 CSS 生成（只取页头、页脚和基础规则，勿手改），生成后字体改用专区自带的 `motion/fonts/`（Inter、Archivo Black、IBM Plex Mono，OFL），中文回退 PingFang SC / 微软雅黑，单独托管也不会请求 `/assets/fonts/` 而 404；进游戏后只保留专区顶栏。
- `firmware/` 为 ESP-IDF 5.5.3 完整工程，通过 dependencies.lock 锁定依赖。

在本目录执行以下命令生成便携页面、验证两种比赛与体感数据。浏览器回归使用 Playwright，可用 CHROME_BIN 指定 Chrome 可执行文件。iPad球场.command 应与生成的 Tideline-Club.html 同目录。

```sh
python3 build_offline.py
node tests/race-physics.cjs
node tests/local-multiplayer-physics.cjs
node tests/race-party-browser.cjs playtest/Bay-Run.html
node tests/starting-grid-browser.cjs playtest/Bay-Run.html
node tests/seat-practice-browser.cjs
node tests/race-split-browser.cjs
node tests/race-audio.cjs
node tests/rival-visibility.cjs
node tests/garage-pad-browser.cjs playtest/Bay-Run.html
node tests/tuning-test.cjs
node tests/handling-test.cjs
node tests/driving-school-browser.cjs playtest/Bay-Run.html
node court-tests/match.cjs
node court-tests/duel.cjs
node court-tests/doubles.cjs
node court-tests/lcd.cjs
node court-tests/swing-window.cjs
node court-tests/browser-swing.cjs playtest/Tideline-Club.html
node court-tests/browser-doubles.cjs playtest/Tideline-Club.html
node court-tests/balance.cjs
python3.10 evaluation/verify_onboard.py
node tests/race-browser.cjs playtest/Bay-Run.html
node tests/pad-reconnect-browser.cjs playtest/Bay-Run.html
node tests/tutorial-browser.cjs playtest/Bay-Run.html
node tests/pad-widgets-browser.cjs playtest/Bay-Run.html
node court-tests/browser-duel.cjs playtest/Tideline-Club.html
```

## 手柄协议

UUID 尾部为 `-46f9-4b71-b6df-0c6cde4117a0`。服务、输入通知、带响应输出写入分别以 `97c10001`、`97c10002`、`97c10003` 开头。GATT 使用加密连接。下表字节为十六进制。

|方向|消息|用途|
|---|---|---|
|网页到手柄|`01 01 slot`|羽球认领或能力探测。slot 为 1 或 2。|
|网页到手柄|`01 01 slot 01`|赛车认领。每 2.5 秒使用相同模式续约。|
|手柄到网页|`01 01 slot flags`|位 0 有 IMU，位 1 羽球校准完成，位 2 挥拍采集，位 3 支持赛车，位 4 当前赛车模式，位 5 支持双轴扩展，位 6 支持控件屏，位 7 支持六轴原始数据。|
|网页到手柄|`01 01 slot 02`|认领双轴赛车模式，仅在能力位 5 为真时发送。|
|手柄到网页|`05 roll_lo roll_hi pitch_lo pitch_hi keys valid`|25Hz 双轴有符号百分之一度、按键掩码及有效位。|
|网页到手柄|`01 01 slot 03`|静止校准、魔杖、鱼竿、转轮和羽球轻挥模式只向声明能力位 7 的手柄请求六轴。|
|手柄到网页|`06 ax ay az gx gy gz keys valid`|共 15 字节。六个分量依次为屏幕坐标系的三轴加速度（mg）、角速度（度/秒），均为小端有符号 int16。|
|手柄到网页|`04 lo hi keys valid`|赛车转向角，小端有符号百分之一度。keys 的低三位依次为实际的上、中、下键，对应 BSP_UP、BSP_DOWN、BSP_OK。valid 为零时按键仍有效。通常 25 Hz，另在按下时立即发帧。|
|手柄到网页|`02 lo hi aim`，`03 key`|羽球继续上报已识别的挥拍与点击。|
|网页到手柄|`10 rev text`，`11 rev text`，`12 rev text`|每行 18 个 UTF-8 字节，同一修订的完整三行一起上屏。|
|网页到手柄|`20 rev idx type src range label`|控件屏：定义第 idx 个控件（0–5）。type 1 文字、2 数字、3 居中条、4 进度条、5 三键说明（`左\|中\|右`）、6 握姿警告。src 0–7 读网页数值，`10`/`11` 读手柄本地横滚/俯仰角。label 最多 14 字节，建议 ASCII。|
|网页到手柄|`21 rev count rotation`|发布同一修订的前 count 个控件，rotation 0–3 对应 0/90/180/270°；count 为 0 时回到三行文字。|
|网页到手柄|`22 v0 v1 …`|最多 8 个小端 int16 数值，供 src 0–7 的控件实时显示。|

赛车在准备时按每只手柄最近的稳定握姿分别临时回正，保留车手档案中的方向和行程。按「准备」前横握拿稳半秒。倒拿提醒要求连续 260 毫秒的有效反向读数。羽球默认使用手柄端的挥拍事件，分屏和手柄同步提示接球时机。支持六轴的手柄可在个人测试面板试用轻挥模式，随时切回。

赛车先探测能力，再认领赛车。旧羽球页面继续发送三字节认领，手柄即选羽球模式。双轴赛车手柄竖起，屏幕朝玩家，三键在底边，USB-C 在上，挂绳孔在右。玩家左端或右端下沉对应左转或右转。USB-C 上边朝赛道前压加速，往玩家回拉刹车。车库中底边左、中、右键分别对应上一项、确认、下一项。引导会用五个实际姿势学习两轴方向、回中和舒适幅度。浏览器按本机车手、手柄和握法版本保存校准与首次引导状态。已校准时加载自然握姿和四向舒适幅度；双轴无校准时采用竖直中位，单轴采用首次有效输入为中心。旧单轴设备只校准三个姿势。断开、取消通知或续约过期会清除模式和远程屏幕。设备在本次开机中记住最近连接的游戏，并在断线后提示从相应网页重连。

## 听潮 · 深蓝之约（钓鱼）

入口是 `/fishing/`，专区注册在 `site/dist/motion/games.js`。P1 鱼竿和 P2 转轮优先使用六轴模式。`fishing/pad-rig.js` 继承 `badminton/pad.js` 的 PadLink，旧版设备回退到双轴模式，从相邻 `05` 帧的重力方向估算角速度。转轮支持左手和右手、手腕小圈和保持倾角绕圈，顺时针和逆时针均可收线，停手后停止计圈。

- 第一次连接 P1 时，右手侧握手柄，屏幕朝侧面、橙色按键朝自己。先让手柄长边水平指向前方，拇指按一下中键并松开。保持握法，用手腕抬起前端，再按一下中键。看到「P1 鱼竿已校准」后再放下。可以直接开始，或连接 P2，沿收线方向画圈校准转轮。正确的 P1 记录会沿用，单柄和双柄都能点「重新校准 P1」。转轮会保存上一次完整校准。同一设备以相同传感模式重连后，请先握稳 P2，恢复握姿时不累计圈数。单手柄自动收线。
- 准备区可先「跟练抛竿」，依次练抛竿、等口、扬竿和收线。竿尖放低，向前或侧方甩出，始终握紧手柄。也可按住中键蓄力、松开抛竿。咬钩提示亮起后抬竿，单柄自动收线，在鱼冲刺时放缓、张力过高时暂停。双柄转动 P2 收线。下键长按仍用于退出手柄模式。
- 浮漂模式首次成功挂鱼前，有效咬口持续至少 5 秒，之后至少 4 秒。一直举竿不会自动中鱼。钓上第一尾鱼后可在「更多设置」选择自主读漂，关闭主画面、倒计时、铃声和 P1 扬竿提示。手部皮肤可选钓鱼手套或原版果冻美甲。
- 若手柄断开或长时间没有姿态帧，当前一竿会暂停。「更多设置」里的「连接诊断」仅保留本页最近 40 条状态，记录收包间隔、写入失败和连接变化。
- 原始手套图位于 `art/fishing/`，由现有握姿素材生成。资源构建会校验透明度并转换为无损 WebP。

键鼠试玩保留原作操作。素材由 `tools/build_fishing_assets.py` 从原作仓库生成：

- 天空：8K JPEG。
- 贴图：WebP，数据贴图使用 4:4:4。
- 模型：16 位量化后 gzip，在浏览器端解压与反量化。
- 音频：原样保留。

每张贴图需满足 PSNR ≥ 40 dB、SSIM ≥ 0.985，报告见 `fishing/assets/quality.json`。`node tests/fishing-assets.cjs [原作仓库]` 用于核对 35 个模型。`node tests/fishing-pad.cjs` 用于核对双轴还原、摇轮转速和按键映射。素材来源与许可见 `fishing/assets/licenses/`。其中 `drag.mp3`（卸力声）为 CC BY-NC 4.0，仅限非商业用途，正式商用发布前需替换或另行授权。游戏使用 HandroMyburg 的 20.55–22.45 秒录音片段，试听和实战用同一循环，加载失败时回退到合成声。作者、来源和处理说明见「更多设置 → 卸力录音与许可」。

## 构建固件

在激活 ESP-IDF 5.5.3 的终端中，从 firmware 目录执行 `bash tools/validate.sh --all`。源码以压缩包交付时，可先在本地工程目录执行 `git init`，供上游仓库检查枚举文件。构建后执行 `python3 tools/archive_firmware.py verify build/firmware/<sha256>`，再在项目根目录执行 `python3 package_capture.py firmware/build/firmware/<sha256> release`。试玩包随附已验证的三段式升级包和操作说明。

## 视觉资源

潮汐 F07、极光 LP8、珊瑚 67、雷霆 RS 和蔚蓝 E9 五款赛车为本作原创参数化模型，未使用第三方车辆模型。`site/dist/models/car-kernel.js` 提供曲面与倒角，`car-parts.js` 提供轮胎、悬挂、头盔等通用件，每款车一个 `car-*.js`，配件在 `car-kits.js`，由 `original-cars.js` 在 Worker 里生成网格。首页与准备区的维修间在 `pit.js`。棚内反射使用 Poly Haven 的 Studio Small 09。车型说明及光照、赛道素材的作者、链接和许可见 site/dist/模型署名.txt，页面底部也可查看署名。默认车型卡存于 site/dist/showroom/，由同一车库程序渲染。灯塔海岸使用本地摄影纹理和原创三维场景。scenery/road.js 生成沥青、路缘、护栏、看台和发车门。terrain.js 负责地形和植被，landmarks.js 负责港镇、灯塔与石拱，atmosphere.js 负责天空、海面、远山及车漆的户外反射。foliage.js 负责树木与灌木，trackside.js 负责看台、广告牌和观众，storm.js 负责雨、湿路反光与水雾，race-lens.js 负责后期画面和画质阶梯，race-motion.js 负责底盘姿态与镜头。界面数字与车名使用 Barlow Condensed（SIL OFL 1.1，全文在 site/dist/fonts/OFL.txt）。site/dist/scenery/night/ 与 site/dist/coast.jpg 直接取自在游戏里渲染的赛段。Three.js 的许可证位于 site/dist/badminton/assets/。
