# AI Passport Motion · Agent 入口

开发体感游戏前读 [kit/README.md](kit/README.md) 和 [kit/ACCEPTANCE.md](kit/ACCEPTANCE.md)。先确认玩法、人数、握法、动作和开发者主页，再用 `python3 kit/motion.py new <id>` 建项目。只改 `community/<id>/`，一次 PR 一款游戏。更改通用工具或协议请单独提 PR。保持现有游戏与默认固件兼容。

- 首局能看示范、试错、回正、独立校准、完成练习、开局、暂停、重玩和返回。中文和英文都验，窄屏也验。
- 复用大厅的手柄和生命周期。开发者署名由大厅和创作者页展示。提交包内不得索取登录、密钥、设备链接或开发者权限。
- 运行 `python3 kit/motion.py check <id>` 和 `python3 kit/motion.py submit <id>`。使用 [PR 模板](.github/PULL_REQUEST_TEMPLATE/motion-game.md) 交付命令、结果、SHA-256、截图、测试条件和缺口。未测真机必须明说。
- 不要把示例改名直接投稿。不要改共用测试来消掉失败。新输入模式需先补对应测试并标注当前覆盖范围。提交前核对素材权利、作者授权和公开内容。
- 维护者审阅源码、重建并核实归属后才考虑合并。合并与上架分开做。不要自动部署、刷机、覆盖游戏目录或请求生产账号。

For Motion game work, start with [the kit](kit/README.md). Use one folder and one PR per game. Keep the shared controller stack, submit reproducible tests, and distinguish synthetic input from physical trials. See the narrower instructions in `firmware/` for firmware work.
