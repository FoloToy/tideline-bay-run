# 画面与性能实验工具

直接从磁盘打开已构建的游戏，不需要启动服务器，也不改游戏代码。海湾竞速、潮汐羽球和魔法学院的场景脚本已经写好，新游戏加一个文件就能用。

需要 Node、Playwright 和 Chrome。拼图和闪烁检测用 Python 的 Pillow 与 NumPy，直接出视频时需要 FFmpeg。

```sh
export CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# 录一段：每张画面固定前进 1/60 秒，画得多慢都不丢帧，随机数也固定，两次结果可以直接对比
node tools/lab/record.cjs site/dist badminton /tmp/shots '{"size":"desk","fps":5,"until":20}'
python3 tools/lab/sheet.py /tmp/sheet.jpg 5 480 /tmp/shots/f*.jpg

# 出一段 1080p60 视频（无声）
node tools/lab/record.cjs site/dist race /tmp/film '{"size":{"width":1920,"height":1080},"fps":60,"until":60,"video":"/tmp/race.mp4"}'

# 找闪烁：先录连续帧，再看热力图上发红的地方
node tools/lab/record.cjs site/dist magic /tmp/steady '{"fps":60,"until":3}'
python3 tools/lab/flicker.py /tmp/steady /tmp/heat.jpg

# 实时帧率，按阶段给出中位数、第 95 百分位和最长一帧
node tools/lab/pace.cjs site/dist race desk,phone
node tools/lab/pace.cjs site/dist race desk '{"cpu":4}'

# 两版同一时刻的单帧成本，轮流测。旧版可以用 git worktree 另取一份
node tools/lab/compare.cjs ../before/site/dist site/dist magic desk '{"at":"play","after":5}'

# 全套回归，不写组名就全部跑。每次写一个新的日志目录
sh tools/lab/regress.sh badminton shared

# 两版逐元素比对位置，改完样式后看有没有误伤
node tools/lab/boxes.cjs ../before/site/dist site/dist badminton/index.html desk,laptop,phone
```

常用选项：`size` 取 `desk`、`mac`、`laptop`、`wide`、`film`、`tablet`、`phone`、`land`，也可以直接写宽高。`lang` 切换中英文，`seed` 换一组随机数，`storage` 预先写入 localStorage。选项太长时放进文件，用 `@options.json` 传入。

## 加一款游戏

在 `scenes/` 新建一个文件，导出 `entry`（相对 `site/dist` 的页面）和 `play(lab)`：

- `lab.mark('play')` 给接下来的一段起名，帧率按这个名字分组。
- `lab.run(seconds, each)` 让时间前进。`each` 在每一步之前执行，适合放按键和点击，返回 `true` 提前结束。
- `lab.click(selector)` 点按钮，`lab.page` 是 Playwright 页面。
- `waitFor(lab, ready)`（在 `stage.cjs`）一边让时间前进一边等页面到位。手动时钟下，不要用 Playwright 自带的等待，页面里的计时器不会走。
- `options.before` 在页面脚本之前执行，适合装模拟手柄。羽球必须配对才能开赛，它的场景用的就是 `court-tests` 里那只模拟手柄。

按真人的节奏写操作：先看到再反应，偶尔失误。每帧都做对的机器人会漏掉碰撞和失败的画面。

## 注意

- 别的程序占着显卡时，`pace.cjs` 的结果只能参考。它会打印测试前后的显卡占用率（仅 Apple 芯片）。
- `compare.cjs` 有噪声。同一份代码自己对自己，机器忙时也会差 5%–12%。差距在一成以内当作没有差别，或者多跑几次。
- 录制和对比时，网页声音不跟随这个时钟。
- 竞速用键盘，魔法用鼠标，羽球用模拟蓝牙手柄。真实手柄、手机浏览器和手感要用真机验收。
- 动作本身也会在热力图上发红。人物和球发红是正常的，静止的边缘、水面和贴图发红才要查。
