# 更新日志 / Changelog

本文件记录仓库的主要功能演进与数据更新，日期与 Git 提交历史一致。

## 2026-12-05

### Added
- 纳入可编辑数据源 `data/knowledge.json`、`data/questions.json`、`data/exams.json`。
- 新增根目录校验与打包脚本 `scripts/validate_and_bundle.py`（支持 `--check` 只读模式）与 `scripts/package_offline.py`。
- 新增中英双语文档 `README.md`、`README.en.md`、`CONTRIBUTING.md`、`CHANGELOG.md` 与真实页面截图。
- 新增 `LICENSE`（MIT，适用于原创代码与脚本）与 `NOTICE`（课程图片与真题使用边界及 KaTeX 第三方声明）。
- 新增 `.gitignore`、`.gitattributes`、`.editorconfig`、`assets/favicon.svg` 与 Open Graph / Author 元信息。
- 新增 GitHub Actions 校验流水线 `.github/workflows/ci.yml` 与题目勘误 / Bug 反馈 Issue 模板。
- 随堂测支持按知识点保存作答进度并新增「重做本组」按钮。
- 图片灯箱支持滚轮缩放、拖拽平移、双击重置与按钮缩放（`f434a60`）。

### Changed
- 同步 2026-12-05 最新 `data/bundle.js`：补充 66 个知识点内容，修正 18 道题目题干、选项或解析（含 `q-ch02-004` 正规式选项与解析修正）。
- 客观题答错时同时展示「你的选择」与标准答案。
- 键盘快捷键增加修饰键与输入法组合状态判断，避免与浏览器快捷键冲突。
- 修正 `app.js` 空数据提示路径为 `data/bundle.js`，并更新 `index.html` 静态资源缓存参数。

## 2026-12-04

- 每道题目下方展示原始来源记录（`4b614f1`）。
- 拆分常规练习题库与 AI 客观题库，并独立保存断点续练记录（`10b2d6c`）。
- 为 11 道 LL(1) / SLR(1) / LR(1) 典型语法分析题新增题目级逐步推演组件 `question-trace`（`b382dee`）。
- 新增第 5 章例 5.17 语法分析全过程教学组件 `syntax-lesson`，支持 5 个环节切换与原幻灯片对照（`6904038`）。
- 首页表达式编译演示新增交互式语法推演并默认展开（`7f10ad9`、`9d64a48`）。

## 2026-12-01

- 初始部署纯静态离线编译原理复习站点，内置 9 章知识体系、题库、4 套真题模拟与 KaTeX 离线公式渲染（`4afd9b4`）。
- 引入首页表达式编译流水线演示与桌面端宽屏阅读布局（`0110225`、`4cbb149`、`58413c8`、`ddaee4b`）。
- 切换为紫色主题配色并启用语法树站点图标（`9254e3e`、`82c173e`）。
- 补充章节小结、考试重点专项练习与 18 道课件改编习题（`aa80a88`、`f218555`、`798670b`、`df288e2`）。
- 上线覆盖全书主题的 122 道 AI 客观题库（`50b1931`、`1e7f4d3`）。
