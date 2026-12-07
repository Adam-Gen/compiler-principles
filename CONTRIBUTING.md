# 贡献指南 / Contributing Guide

欢迎提交题目勘误、解析补充与界面交互改进。

## 目录与数据原则

- `data/knowledge.json`、`data/questions.json` 与 `data/exams.json` 是唯一可编辑的数据源。
- `data/bundle.js` 是构建产物，请勿直接手工编辑。
- 请勿在仓库根目录外移动 `index.html`、`app.js`、`styles.css`、`markdown.js`、`assets/` 与 `data/bundle.js`，以免破坏 GitHub Pages 直接发布与本地离线双击打开。
- 请勿上传未经授权的商业教材扫描件、个人隐私信息或与课程复习无关的大体积二进制文件。

## 修改题库或考点流程

1. 编辑对应的 JSON 源文件：
   - 知识点：`data/knowledge.json`
   - 题库：`data/questions.json`
   - 套卷占位：`data/exams.json`（已移除 4 套模拟卷，保持 `exams: []`）
2. 重新校验并生成 `data/bundle.js`：
   ```bash
   python scripts/validate_and_bundle.py
   ```
3. 运行只读校验与前端冒烟测试，确认 JSON 结构、图片引用、100% 考点关联、bundle 同步、JS 语法、KaTeX 公式与考纲规则全部通过：
   ```bash
   python scripts/validate_and_bundle.py --check
   node scripts/test_web.mjs
   ```
4. 在本地浏览器中验证修改效果：
   ```bash
   python -m http.server 8000
   ```
   随后访问 `http://127.0.0.1:8000/`。

## 关键字段约束

- 章节 ID 固定为 `ch01` 至 `ch09`，每道题必须通过 `keyPointIds` 关联 1 至 3 个同章节且不重复的考点 ID。
- 题型 `type` 仅允许：`单选题`、`多选题`、`判断题`、`填空题`、`简答题`、`计算与构造题`。
- 难度 `difficulty` 为整数 `1`（基础）、`2`（中等）或 `3`（拔高）。
- 多选题 `answer` 必须为升序去重的大写字母（例如 `AC`）；判断题 `options` 固定为 `["正确", "错误"]`。
- 若新增图片，须放入 `assets/images/` 并以 `images/<filename>.png` 形式引用，避免遗留未引用的孤立图片。

## 仅反馈勘误

如果不方便直接修改 JSON，请使用 [题目或考点勘误模板](.github/ISSUE_TEMPLATE/question-errata.yml) 提交 Issue，并注明题目或考点 ID。
