# Folo 魔法学院 · Motion 2.3.0

游戏 ID 为 `magic`。仓库里的[独立页](../../site/dist/magic/)可以本地运行。官网在隔离的游戏窗口中加载审核通过的版本，通过 Motion v2 接口提供手柄、存档、菜单和外置教学视频。合并源码不会更新线上游戏。

![学院来信](../../art/magic/letter.webp)

## 第一局

1. 第一次进入时，信使送来入学信。点蜡封或按确认键拆信。中途退出可以重读，回到大厅也可点「入学信」。
2. 选择「学习魔法」试杖、分院、练习五种手势。候选魔杖从玩家自己的种子抽取，刷新后保持原来的顺序和认主结果。选择「直接决斗」可先借一支魔杖，学习进度保持不变。
3. 竖握手柄，按住上键画一笔，松开施法。先向右扫出流星击，再向上挑出星盾术。短按中键回正。鼠标或手指也可以按住画一笔，在电脑决斗中可用数字键 1 至 5 试招。
4. 结算页可重赛、换对手、返回大厅，或邀请另一位玩家。两人能在同一块屏幕上点选咒语，也可分别接入 P1 和 P2。双方本局款式不同，重赛沿用同一对魔杖。若旧存档恰好同款，临时借杖不会覆盖 P2 的存档。

[英文大厅](../../art/magic/lobby-en.webp) · [手机试杖](../../art/magic/trial-en.webp) · [手机结算](../../art/magic/result-phone.webp) · [实机预告](../../art/magic/magic-trailer.mp4)

## 构建与验证

本地试玩用 `python3 tools/serve-arcade.py`，打开 [中文](http://127.0.0.1:8788/magic/?lang=zh) 或 [English](http://127.0.0.1:8788/magic/?lang=en)。本地角色试装仅接受自包含 GLB，不在官网包里提供。单文件预览可用 `python3 tools/magic_preview.py /tmp/academy.html` 生成。

这是已有的官方游戏。新投稿项目的 `community/<id>` 模板和此处的运行时输入不同。重建官网包需从发布归档取得原版 **2.2.2** 的 `magic.zip`。打包器先核对完整 SHA-256，仅复用其官方运行时和清单字段，玩法、美术、声音、封面与媒体取自当前仓库。不要把新包覆盖在旧包所在目录。

```sh
# Python 3.9+，FFmpeg 含 libmp3lame 和 libwebp，unzip，Node 22，Playwright 及 Chrome
# 按 tools/lab/README.md 设置 CHROME_BIN 和 NODE_PATH
python3 tools/pack-magic.py /path/to/2.2.2/magic.zip /tmp/academy-230
node --test tests/magic-meshes.cjs tests/magic-wand.cjs
node tests/magic-package-browser.cjs /tmp/academy-230/magic.zip
node tests/magic-story-browser.cjs
node tools/lab/academy-keys.cjs
node tools/lab/mentor.cjs
sh tools/lab/regress.sh magic shared
```

旧包 SHA-256 为 `1a281e9be21c529c11d46810f504c83a91811680aca5c78ba1db8b98f7476e20`。同一环境内重建两次应得到相同 ZIP。更换编码器版本可能改变输出字节。请记录编码器版本，并以实际上传件为准。

- 游戏窗口的来源是 opaque origin。入口内联脚本、样式和首屏资源，避免依赖被同源资源策略拦截的二次请求。两个教学视频由宿主按需提供。发布包无需玩家登录，也不请求固件、账号或设备链接。
- `magic-package-browser.cjs` 直接从 ZIP 加载，禁用真实网络，模拟延后送达的存档。它覆盖中文鼠标、英文触屏、直接决斗、返回准备区与刷新。宿主关闭时只做清理，游戏主动退出时只向宿主发送一次请求。`magic-story-browser.cjs` 另测拆信、试杖、回访、键盘实战、两个模拟手柄、切换与掉线恢复。
- 模型使用按属性差分和 Deflate。`meshes.js` 通过 `DecompressionStream` 还原原始字节。需要支持 WebGL 和此接口的现代浏览器。重新导出模型时，运行 `python3 tools/magic_mesh.py <Blender 导出目录> site/dist/magic`，再运行模型测试核对全部四组缓冲区的校验值。

## 交给官网审核

用有权更新该官方游戏的管理员账号选择现有作品。按以下对应关系填写。首屏估算约 11.1 MiB，高于建议的 4 MiB。入口文件小于官方 16 MiB 单文件上限，超过普通投稿的 8 MiB 限额。真机和慢网仍需在发布前复核。

| 表单 | 构建产物 | 内容 |
| --- | --- | --- |
| 游戏包 | `magic.zip` | 含双语清单与实机无字封面 |
| 中文教学 | `media/magic-lesson-zh.mp4` | 1280 × 720，17.2 秒 |
| English tutorial | `media/magic-lesson-en.mp4` | 1280 × 720，17.2 秒 |
| 预告 | `media/magic-trailer.mp4` | 1920 × 1080，8 秒，双语共用 |

前三段握法示范与大厅保持同步，分别从 0、2.6、5.6 秒开始。游戏内另有两个实机练习章节，分别从 8.6 和 12.8 秒开始。`node tools/lab/academy-lessons.cjs /tmp/academy-films` 可重录两支教学片。`node tools/lab/academy-reel.cjs /tmp/academy-reel` 输出预告的 240 帧和封面原图。两者均需在复看画面后再替换仓库素材。

角色和信使为本项目的 Blender 导出，角色面部及表情改编自 [MakeHuman Community 的 CC0 数据](https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data)。手柄影片前半段复用仓库的中英文动作演示。游戏沿用 Three.js 和原有音频，独立页 GLTFLoader 保留 MIT 许可。测试中的手柄为模拟输入，真机验收按[体感游戏验收表](../../kit/ACCEPTANCE.md)另行记录。

![决斗结算](../../art/magic/result.webp)
