# 海湾竞速 · Tideline Bay Run

海湾竞速是一款六车同场的网页体感赛车游戏。可以用 AI Passport 的陀螺仪转向、前压加速、回拉刹车，也支持键盘和触屏。游戏与[潮汐羽球](https://github.com/FoloToy/tideline-club)共用 QMI8658A 版 AI Passport 和 1.5.1-party.1 固件。

## 试玩和开发

在[下载页](https://github.com/FoloToy/tideline-bay-run/releases)获取离线试玩包，解压后用桌面 Chrome 或 Edge 打开 `Bay-Run.html`（赛车）或 `Tideline-Club.html`（羽球）。两款游戏都可在本机运行，手柄也在本机配对。用 iPad 玩羽球时，先在同一局域网的 Mac 运行包内的 `iPad球场.command`，再到 iPad 球场选择一至四人。

克隆后可以直接启动本地静态服务器。

```sh
git clone --branch feature/local-multiplayer https://github.com/FoloToy/tideline-bay-run.git
cd tideline-bay-run
python3 -m http.server 8000 --bind 127.0.0.1 --directory site/dist
```

魔法学院入口是 `/magic/`。魔咒学习、电脑决斗和双人同屏支持静态试玩。真实设备的一次性入学与跨屏好友房使用官网的同源 Go API。本地联调时，在官网仓库用独立开发数据库启动 `passport-api`（端口 8789，`AI_PASSPORT_ORIGIN=http://127.0.0.1:8788`），并为测试账号开放体感专区。然后在本仓库运行 `python3 tools/serve-arcade.py`，打开 [本机魔法学院](http://127.0.0.1:8788/magic/)。两位玩家各自进入「双人 PK」，一人开房，另一人输入房间码。两个独立浏览器会话可以在本机验证房间和重连。

在桌面 Chrome 或 Edge 打开[本地车库](http://localhost:8000/)。点「开始比赛」进入四席准备区，每位车手在自己的空位添加手柄，左右选车型、车漆与装饰，中键确认。车手可独立练习或准备，全员准备后按中键或点击「开始比赛」发车。键盘 / 触屏可加入第一席。两人左右分屏，三至四人用四宫格。每位玩家有独立视角、道具和小屏。

车库里的「练习模式」和每席的练习按钮都提供握姿、左转、右转、刹车、加速及道具动画。完成后回到本席准备。羽球首页可直接选择一至四人和查看组队关系，预挥时立即出拍，羽球进入有效击球范围时才结算碰球。固件和升级说明见[上手与刷机](上手与刷机.txt)。

用桌面 Chrome 或 Edge 打开 `site/dist/index.html`。便携试玩包中的两个 HTML 可离线运行。车库、车型卡和赛道共用同一套三维资产。选择车漆、配件或观察角度后，网页重新渲染该车型的缩略图。所有性能按游戏平衡设定。

- `site/dist/cars.js` 定义车型、车漆与配件，调用 models/ 中相应的几何和材质。
- 车库顶栏的「连接手柄」用于蓝牙配对，「测试手柄」可单独验证持续倾角、三键按下与松开，以及小屏测试码。
- `site/dist/circuit.js` 建立海湾赛道及按距离、横向偏移采样的位置和朝向。
- `site/dist/race-model.js` 处理自动加速、路肩减速、碰撞、AI、道具、圈数与名次。
- `site/dist/race-view.js` 渲染车库和追尾视角，`race.js` 连接网页、手柄和游戏状态。
- `site/dist/badminton/` 保留羽球的配对、人机、分屏和局域网中继逻辑。羽球首页和「已准备」菜单有「挥拍练习」：正手、反手、轻挥吊球、加速快挥各两次，小球场按比赛规则显示落点和球速（`badminton/drill.js`）。
- `site/dist/motion/` 是体感游戏专区：专区页持有唯一的手柄连接，游戏在同源 iframe 里借用，换游戏不用重新配对。未进游戏时手柄上键 / 中键切换、下键进入；「返回专区」或浏览器后退会释放认领、保留连接。本地打开 [http://localhost:8000/motion/](http://localhost:8000/motion/)（iframe 共享连接需要 http 源，不能用 file://）。所有体感游戏共用 AI PASSPORT 默认固件里的「体感手柄」，安装说明只有一份（`motion/pad-setup.js`）：专区每张游戏卡、赛车和羽球的配对面板都有「安装手柄固件」入口，`/motion/#setup` 也会直接打开。安装地址集中在该文件的 `LINKS` 里。专区页头页脚沿用官网样式：`motion/site-chrome.css` 由官网 CSS 生成（只取页头、页脚和基础规则，勿手改），生成后字体改用专区自带的 `motion/fonts/`（Inter、Archivo Black、IBM Plex Mono，OFL），中文回退 PingFang SC / 微软雅黑，单独托管也不会请求 `/assets/fonts/` 而 404；进游戏后只保留专区顶栏。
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
|手柄到网页|`01 01 slot flags`|位 0 有 IMU，位 1 羽球校准完成，位 2 挥拍采集，位 3 支持赛车，位 4 当前赛车模式，位 5 支持双轴扩展，位 6 支持控件屏。|
|网页到手柄|`01 01 slot 02`|认领双轴赛车模式，仅在能力位 5 为真时发送。|
|手柄到网页|`05 roll_lo roll_hi pitch_lo pitch_hi keys valid`|25Hz 双轴有符号百分之一度、按键掩码及有效位。|
|手柄到网页|`04 lo hi keys valid`|赛车转向角，小端有符号百分之一度。keys 的低三位依次为实际的上、中、下键，对应 BSP_UP、BSP_DOWN、BSP_OK。valid 为零时按键仍有效。通常 25 Hz，另在按下时立即发帧。|
|手柄到网页|`02 lo hi aim`，`03 key`|羽球继续上报已识别的挥拍与点击。|
|网页到手柄|`10 rev text`，`11 rev text`，`12 rev text`|每行 18 个 UTF-8 字节，同一修订的完整三行一起上屏。|
|网页到手柄|`20 rev idx type src range label`|控件屏：定义第 idx 个控件（0–5）。type 1 文字、2 数字、3 居中条、4 进度条、5 三键说明（`左\|中\|右`）、6 握姿警告。src 0–7 读网页数值，`10`/`11` 读手柄本地横滚/俯仰角。label 最多 14 字节，建议 ASCII。|
|网页到手柄|`21 rev count rotation`|发布同一修订的前 count 个控件，rotation 0–3 对应 0/90/180/270°；count 为 0 时回到三行文字。|
|网页到手柄|`22 v0 v1 …`|最多 8 个小端 int16 数值，供 src 0–7 的控件实时显示。|

赛车先探测能力，再认领赛车。旧羽球页面继续发送三字节认领，手柄即选羽球模式。双轴赛车手柄竖起，屏幕朝玩家，三键在底边，USB-C 在上，挂绳孔在右。玩家左端或右端下沉对应左转或右转。USB-C 上边朝赛道前压加速，往玩家回拉刹车。车库中底边左、中、右键分别对应上一项、确认、下一项。引导会用五个实际姿势学习两轴方向、回中和舒适幅度。浏览器按本机车手、手柄和握法版本保存校准与首次引导状态。已校准时加载自然握姿和四向舒适幅度；双轴无校准时采用竖直中位，单轴采用首次有效输入为中心。旧单轴设备只校准三个姿势。断开、取消通知或续约过期会清除模式和远程屏幕。设备在本次开机中记住最近连接的游戏，并在断线后提示从相应网页重连。

## 听潮 · 深蓝之约（钓鱼）

入口是 `/fishing/`，专区注册在 `site/dist/motion/games.js`。游戏使用默认固件的「体感手柄」，认领双轴模式（`01 01 slot 02`）。`fishing/pad-rig.js` 继承 `badminton/pad.js` 的 PadLink，把 `05` 帧的横滚和俯仰按 `drive_pose.h` 的精确逆变换还原成重力方向。由相邻两帧算出角速度，并按收包时间合成 seq/time，然后交给原作的鱼竿与转轮算法。蓝牙成批到达时，会按估计的包间隔摊开时间戳。

- 单卡体感：一台手柄当鱼竿。扬起前端扬竿，上键收线（每秒约 1.4 圈），中键蓄力并松开抛竿。
- 双卡体感：P1 是鱼竿，在专区里直接借用专区的连接。P2 是转轮，用手腕画锥形圈收线，系统会自动学习。
- 下键不用，留给固件长按退出。小屏显示三行状态，同时更新阶段、张力、余线和摇轮转速。

键鼠试玩保留原作操作。素材由 `tools/build_fishing_assets.py` 从原作仓库生成：

- 天空：8K JPEG。
- 贴图：WebP，数据贴图使用 4:4:4。
- 模型：16 位量化后 gzip，在浏览器端解压与反量化。
- 音频：原样保留。

每张贴图需满足 PSNR ≥ 40 dB、SSIM ≥ 0.985，报告见 `fishing/assets/quality.json`。`node tests/fishing-assets.cjs [原作仓库]` 用于核对 35 个模型。`node tests/fishing-pad.cjs` 用于核对双轴还原、摇轮转速和按键映射。素材来源与许可见 `fishing/assets/licenses/`。其中 `drag.mp3`（卸力声）为 CC BY-NC 4.0，仅限非商业用途，正式商用发布前需替换或另行授权；在官网（`*.folotoy.cn` / `*.folotoy.com`）上游戏不加载它，官网副本也不带这个文件。

## 构建固件

在激活 ESP-IDF 5.5.3 的终端中，从 firmware 目录执行 `bash tools/validate.sh --all`。源码以压缩包交付时，可先在本地工程目录执行 `git init`，供上游仓库检查枚举文件。构建后执行 `python3 tools/archive_firmware.py verify build/firmware/<sha256>`，再在项目根目录执行 `python3 package_capture.py firmware/build/firmware/<sha256> release`。试玩包随附已验证的三段式升级包和操作说明。

## 视觉资源

潮汐 GT、极光 V8、珊瑚敞篷、雷霆 RS 和蔚蓝 EV 五款车型为本作原创参数化模型（`site/dist/models/original-cars.js`），未使用第三方车辆模型。棚内反射使用 Poly Haven 的 Studio Small 09。车型说明及光照、赛道素材的作者、链接和许可见 site/dist/模型署名.txt，页面底部也可查看署名。默认车型卡存于 site/dist/thumbnails/，由同一车库程序渲染。灯塔海岸使用本地摄影纹理和原创三维场景。scenery/road.js 生成沥青、路缘、护栏、看台和发车门。terrain.js 负责地形和植被，landmarks.js 负责港镇、灯塔与石拱，atmosphere.js 负责天空、海面、远山及车漆的户外反射。site/dist/scenery/views/ 与 site/dist/coast.jpg 直接取自在游戏里渲染的赛段。Three.js 的许可证位于 site/dist/badminton/assets/。
