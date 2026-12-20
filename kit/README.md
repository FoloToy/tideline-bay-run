# 用 AI Agent 开发 AI Passport 体感游戏

[快速开始](#快速开始) · [交互与校准](#交互与校准) · [自测表](ACCEPTANCE.md) · [投稿与上架](#投稿与上架) · [PR 模板](../.github/PULL_REQUEST_TEMPLATE/motion-game.md)

给 Agent 的第一条指令可以直接复制。把方括号换成你的创意。

> 请读仓库根目录 AGENTS.md、kit/README.md、kit/ACCEPTANCE.md。做一款原创体感游戏「[游戏名]」。玩家用 [握姿和动作] 完成 [目标]，支持 [人数]。请先写出第一分钟玩家看到、拿起、练习、失败重试和完成的每一步，再运行 new 建项目。复用专区手柄，完成中英文和键盘触屏试玩。把我提供的公开开发者主页放入投稿资料，缺失时留空并提示我。运行 check 和 submit，交付可复现的结果、截图、ZIP 摘要和 PR 草稿。真机未验就明确写未验，不要代我发布。

![横握练习，示例在开发用大厅的临时测试入口中运行](controller.jpg)

示例「倾斜点亮航标」用压低一侧、回到中心的动作控制小船。图中顶部是本地测试借用的赛车入口。示例未加入线上游戏列表。可复用的是连接、教学、输入、生命周期、打包与验证流程。不同运动的方向判定仍需单独实现。

## 快速开始

Python 3.9+ 可建项目和打包。完整自测另用 Node.js 22+、Playwright 和 Chromium。命令在仓库根目录执行。

```sh
git clone https://github.com/FoloToy/tideline-bay-run.git
cd tideline-bay-run
python3 kit/motion.py build demo
python3 -m zipfile -e release/beacon-pilot-1.0.0.zip release/preview
python3 -m http.server 8000 --bind 127.0.0.1 --directory release/preview
```

打开 [中文试玩](http://127.0.0.1:8000/?lang=zh) 或 [English demo](http://127.0.0.1:8000/?lang=en)。选「无手柄试玩」后会自动回正，按 ←、→ 完成练习，再点开始。真机用电脑 Chrome 或 Edge，打开 Motion 版默认固件里的「体感手柄」，按小屏名称选设备。双手横握、屏幕朝自己、橙键在下，松键拿稳半秒。跟着两边箭头练习，回正，按中键。依次点亮六个航标，中键可暂停。网页蓝牙使用 HTTPS 或本机回环地址。

新开终端，在同一仓库执行下列命令。已装 Chrome 可用 `CHROME_BIN` 指向可执行文件，省去下载 Chromium 的步骤。

```sh
npm install --prefix kit --no-save --no-package-lock playwright@1.56.1
node kit/node_modules/playwright/cli.js install chromium
python3 -m unittest discover -s kit/tests -v
python3 kit/motion.py check demo
git switch -c game/harbor-lights
python3 kit/motion.py new harbor-lights
python3 kit/motion.py check harbor-lights
```

`new` 拒绝同名覆盖。`build` 用仓库内的控制器代码生成 ZIP，原始目录缺少构建时注入的 `sdk/`，请用解压后的包预览。`check` 对本次构建的 ZIP 解压、测 JS、在 Chrome 验证并打印 SHA-256。命令非零退出时本次未通过，别把上次留下的 ZIP 当作本次产物。

## 开发边界

| 文件 | Agent 负责的部分 |
| --- | --- |
| `community/<id>/game/manifest.json` | 格式 v1，id 和目录同名，版本从 1.0.0 开始并递增，双语标题、简介、标签、开玩按钮、实际手柄数量和能力 |
| `game/index.html`、`game/game.css`、`game/cover.jpg` | 首屏讲明目标、握姿和第一步。换成真实游戏 16:9 封面，建议 300 KB 内。浅深色主题、手机竖屏、短横屏都可操作 |
| `game/round.js` | 纯规则。每席一份状态，动作有方向、门槛、回中和时序。练习与实战走同一条判定路径 |
| `game/game.js` | 动画、交互、失败反馈、重校、重试、重玩、清理。读取 `?lang=zh/en`，兼容宿主 `__AP_LANG` |
| `cases.json` | 你的通关动作和每一步的预期分数，跟真实规则对应。另补自己的边界测试和失败路线 |
| `submission.json` | 展示名、两站各自的公开主页、权利说明、变更、教学脚本和真机记录。只交审核，打包器不放进游戏 |

包根固定 `manifest.json`、`index.html`、封面和本地资源。用相对路径，资源名用 ASCII 字母、数字、点、短横线和下划线。工具限制单文件 16 MiB、ZIP 30 MiB、源文件总计 64 MiB。当前收包流程面向离线静态游戏，不自动接受远端代码、网络服务和自定义打包脚本。不要写跟踪器、读账号或设备标识、申请额外权限。不要放设备二维码、密钥、用户数据、录音原件和固件。

## 交互与校准

| 对照已上线玩法 | 直接参考 | 练习成功的依据 |
| --- | --- | --- |
| 海湾竞速 · 1–4 人 | [倾角变换与回正](../site/dist/drive-tuning.js) · [车库](../site/dist/race.js) | 橙键朝下，放松横握。左、右、前压、回拉分别验证。长时间转弯不会改写中点 |
| 潮汐羽球 · 1–4 人 | [挥拍练习](../site/dist/badminton/drill.js) · [输入](../site/dist/badminton/pad.js) | 屏幕提示击球窗口。先练正反手，再练轻挥和快挥。挥动与有效击球分开反馈 |
| 听潮 · 1–2 柄 | [钓鱼](../site/dist/fishing/) · [抬竿](../docs/motion/rod-lift.jpg) | P1 右手侧握，屏幕朝侧面、橙键朝自己。长边水平向前和抬起前端各按一次中键。单柄自动收线，双柄 P2 另练绕轮 |
| Folo 魔法学院 · 1–2 人 | [魔杖](../site/dist/magic/pad-wand.js) · [入学引导](../site/dist/magic/enrolment.js) | 竖握记中心、右倾、回正、试方向。两席分别定向，按住中键画、松开结算，错招不能算成功 |

每一步只要求一个动作。画面中同时保留正确握姿图、当前席位、动作方向、实时量和可操作的失败原因。例如「P2 屏幕朝自己，橙键在下」「先松开中键」「方向反了，回正再试」。需要侧握时给玩家视角和侧视图。示范、实测和试玩标明来源，练习不计分。允许看回放和重校，不能靠看完动画或等计时结束代替实测。留出身边空间并握稳设备，小幅动作即可完成。

1. **先接入。** 大厅 `window.PassportZone` 维护 P1–P4。上键和中键选游戏，下键进入。网页由同源 iframe 借用已连接手柄。不要顶替父窗口对象或打开第二次选择器。独立页只在用户点击时配对。与默认固件兼容即可，无需更换固件。
2. **静止零偏。** [MotionZero](../site/dist/motion/zero.js) 在实时蓝牙通道内取得六轴静止样本。至少 5 帧跨 460 ms，取转速中位数。移动、长按、帧突发不能构成静止。换游戏复用，重连重新测，P1 数据不可用于 P2。没收到六轴时按已协商的模式处理。
3. **学习游戏握姿。** [TiltPad](tilt.js) 是横握双轴适配器，复用 [PassportPad](../site/dist/badminton/pad.js) 和 [MotionPadAccess](../site/dist/motion/pad-access.js)。每个需要的席位构造一次 `new TiltPad(slot, onState, onFrame)`，编号 0–3，回调帧含 `{slot, at, pose, held, pressed}`。示例用 `DriveTuning.horizontalPose` 还原屏幕方向，用 `restingGrip` 测自然中点。无效姿态为 null。示例目标离中点 16°，回正带 ±5°，是此玩法的参数。改握姿要换动作图和识别器。不要拿横握判定去算挥拍或画咒。
4. **预演再开始。** [Round](template/game/round.js) 依次等待水平、左倾、回中、右倾、回中、确认。方向错要回中重试。短按取上升沿，持续按住不重复触发。信号过期暂停，恢复后主动继续。已确认握姿可按席位、当前连接和相同动作复用，换设备、换姿势、失联都要重新核对。纯键盘试玩不能写成真机校准成功。
5. **归还资源。** [MotionRuntime](../site/dist/motion/runtime.js) 对接支持 PassportGame v1 的宿主，统一管理 ready、pause、resume 和 exit。计时与绘制用 runtime，退出解除事件、音频、GPU 资源和本游戏控制权。大厅返回走 `PassportPad.leaveZone()` 和 `parent.PassportZone.home()`，勿断开共享 GATT。不要把静态 ZIP 通过等同于 iOS、Android、HarmonyOS 真机通过。

## 投稿与上架

- 建议分支 `game/<id>`，提交信息 `feat(game): add <id> <version>`。新作和更新都用一款游戏一个 PR，目标为本仓库 main。普通贡献者从 fork 提 PR。仅提交 `community/<id>/` 的源文件、案例和投稿资料，不提交生成的 SDK、ZIP、缓存和 node_modules。
- 按 [验收表](ACCEPTANCE.md) 填写 `submission.json`。主页链接形如 `https://ai-passport.folotoy.cn/creators/?id=<数字>`，国际站用 `.com`。没有的站点填空字符串，不推算另一站账号。维护者另行核实控制权，不能凭链接自动认领。用户未授权时不要公开其身份。
- 运行 `python3 kit/motion.py submit harbor-lights`。它只做本地预检和打包。把 [PR 模板](../.github/PULL_REQUEST_TEMPLATE/motion-game.md) 填完，贴测试结果和素材来源，用 PR 链接及完整提交 SHA 交接。真机未测可交审，状态保留 `not-tested`。PR 合并后仍需单独上架。
- 维护者从受信任版本运行工具，审阅投稿所有源文件、依赖和授权。隔离环境无登录态、无生产权限，复建 ZIP 并对比内容与摘要，复测实际手柄，确认地区与署名。游戏运行在同源环境，自动扫描无法替代代码审查。不得在已登录的官网直接加载未审脚本。
- 上架另行维护 [游戏注册表](../site/dist/motion/games.js)、双语标题和操作、真实封面、动作图、两种语言教学视频、更新时间与首局计数。同步专区目录和开发者账号映射，检查入口、详情、关注、固件列表、体感游戏列表和回退版本。局内不强加开发者浮层。未审核或内测内容不得进入公开目录。撤回时同步去掉目录、主页入口和资源引用。

**交接给审核 Agent**　请核对 PR URL、head SHA、游戏 id、版本、ZIP SHA-256 和开发者主页。先审来源、权限和素材，再在隔离环境重建复测。列出阻塞问题和真机缺口。合并、上架分别报告授权、提交、区域、公开链接和回滚点。
