<div align="center">

<img src="assets/favicon.svg" alt="编译原理站点图标" width="64" height="64" />

# 编译原理 · 交互式课程复习手册

零依赖、完全离线的《编译原理》纯静态复习与刷题系统，覆盖 9 章 74 个核心考点、505 道精选题库、考前重点专练、4 套真题模拟与交互式语法分析逐步推演。

**简体中文** | [English](README.en.md)

[![Live Site](https://img.shields.io/badge/GitHub%20Pages-在线访问-1d4e78?style=flat-square)](https://adam-gen.github.io/compiler-principles/)
[![Validate](https://github.com/Adam-Gen/compiler-principles/actions/workflows/ci.yml/badge.svg)](https://github.com/Adam-Gen/compiler-principles/actions/workflows/ci.yml)
[![License: MIT (Code)](https://img.shields.io/badge/License-MIT%20(Code)-355c7d?style=flat-square)](LICENSE)
[![Offline Ready](https://img.shields.io/badge/Offline-100%25%20本地运行-1b6b46?style=flat-square)](#快速开始)

[立即在线使用](https://adam-gen.github.io/compiler-principles/) · [查看更新日志](CHANGELOG.md) · [提交题目勘误](.github/ISSUE_TEMPLATE/question-errata.yml) · [贡献指南](CONTRIBUTING.md)

</div>

## 界面预览

### 首页与表达式编译演示（浅色主题）

![首页与表达式编译演示](docs/screenshots/home-light.png)

### 第 5 章例 5.17 语法分析全过程（LL(1) 预测分析推演）

![第5章语法分析全过程](docs/screenshots/syntax-lesson.png)

### 巩固练习与解析自评（深色护眼主题）

![巩固练习深色主题](docs/screenshots/practice-dark.png)

## 核心特性

- **交互式表达式编译演示**：首页内置 3 组预设表达式，支持实时输入赋值或四则运算语句，切换查看词法流、逐步语法推演、SVG 抽象语法树、三地址码与目标指令 5 个阶段。
- **语法分析全过程教学**：针对第 5 章例 5.17（`bac#`）内置 `syntax-lesson` 交互组件，按步骤演示推导与语法树、递归子程序、LL(1) 预测分析、SLR(1) 移进归约与优先分析法，支持自动播放并对照原课件第 16 至 25 页中的 9 张幻灯片（不含未引用的第 19 页）。
- **题目级逐步推演**：为 11 道典型语法分析大题（7 道 LL(1)、2 道 SLR(1)、2 道 LR(1)）提供交互式 `question-trace` 栈与输入带推演。
- **精简导航与双题库专练**：顶部统一为 5 个主标签（首页、学习、刷题、模拟考、记录）。「刷题」聚合 3 个子标签：默认进入按期末考纲划分的「考前重点」（11 个单元、498 道考纲内题目，自动排除 7 道不考题并提示 2 道局部跳过题）、「常规题库」（383 题）与「AI 题库」（122 题，共 505 题）；各题库独立维护断点续练，随堂测按知识点保存进度并支持一键重做本组。
- **真题限时模拟**：内置 4 套 120 分钟、100 分制期末真题套卷（试卷 A 至 D，每套 26 题），支持进行中套卷自动保存至 `localStorage`、实时已答计数、离开前提醒、题号导航抽屉、交卷评分与含配图及考点链接的答题报告。
- **全离线数学与图表**：内置 KaTeX v0.16.11 字体样式与离线 Unicode 符号回退，无任何外部 CDN 请求；所有题目配图与课件幻灯片支持灯箱滚轮缩放、拖拽平移与双击重置。
- **个人记录与快捷操作**：使用浏览器 `localStorage` 保存答题历史、错题本、收藏、已掌握考点与个人速记，在「记录」页面统一管理错题、收藏与 JSON 备份（支持按原题库 / AI 题库筛选与移出错题本）；`Ctrl+K` 全局检索覆盖常规题库与 AI 题库并按标题与标签优先排序；提供暖纸墨蓝浅色与炭灰深色主题切换。

## 内容统计

> 注：首页顶部统计展示总题库 505 题（常规题库 383 题 + AI 题库 122 题）；「刷题 → 考前重点」默认展示 498 道考纲内题目，其余 7 道不考题仍保留在完整题库中并可折叠查看。全部 505 题均已 100% 关联至同章节 1 至 3 个考点，74 个考点全部有题目覆盖。

### 章节覆盖（9 章 / 74 考点 / 505 题）

| 编号 | 章节 | 模块 | 考点数 | 总题数 |
| :--- | :--- | :--- | ---: | ---: |
| `ch01` | 第1章 编译程序基本概念 | 编译基础 | 7 | 52 |
| `ch02` | 第2章 形式语言基础 | 编译基础 | 9 | 98 |
| `ch03` | 第3章 自动机基础 | 编译基础 | 8 | 69 |
| `ch04` | 第4章 词法分析 | 编译前端 | 8 | 21 |
| `ch05` | 第5章 语法分析 | 编译前端 | 10 | 91 |
| `ch06` | 第6章 符号表与语法制导翻译 | 编译前端 | 9 | 54 |
| `ch07` | 第7章 中间代码生成 | 编译前端 | 7 | 51 |
| `ch08` | 第8章 运行时存储与代码优化 | 编译后端 | 9 | 48 |
| `ch09` | 第9章 目标代码生成 | 编译后端 | 7 | 21 |

### 题型与来源分布

| 题型 | 常规题库 | AI 题库 | 合计 |
| :--- | ---: | ---: | ---: |
| 单选题 | 170 | 4 | 174 |
| 多选题 | 17 | 61 | 78 |
| 判断题 | 43 | 0 | 43 |
| 填空题 | 31 | 57 | 88 |
| 简答题 | 22 | 0 | 22 |
| 计算与构造题 | 100 | 0 | 100 |
| **合计** | **383** | **122** | **505** |

- 难度分布：基础 135 题、中等 267 题、拔高 103 题。
- 常规题库构成：章节习题 238 题、真题套卷 104 题（A/B/C/D 各 26 题）、课件改编 18 题、章节复盘 12 题、考试重点专项 11 题。
- 图像资源：`assets/images/` 168 张题库与考点配图 + `assets/lesson/` 9 张例 5.17 幻灯片。

## 快速开始

### 1. 在线访问

直接打开 GitHub Pages 站点：https://adam-gen.github.io/compiler-principles/

### 2. 本地离线使用

```bash
git clone https://github.com/Adam-Gen/compiler-principles.git
cd compiler-principles
```

克隆后可直接双击 `index.html` 在浏览器中离线打开，也可启动任意静态服务器：

```bash
python -m http.server 8000
```

随后访问 `http://127.0.0.1:8000/`。

### 3. 快捷键一览

| 快捷键 | 作用 |
| :--- | :--- |
| `Ctrl + K` / `Cmd + K` | 打开或关闭全局搜索 |
| `A`–`H` / `1`–`8` | 练习模式中选择对应选项 |
| `T` / `F` | 判断题快捷选择「正确 / 错误」 |
| `←` / `→` 或 `Enter` | 切换上一题 / 下一题 |
| `S` | 收藏或取消收藏当前题目 |
| `Esc` | 关闭搜索框、抽屉面板或图片预览 |

## 数据维护与离线打包

项目无需安装任何 `npm` 或 `pip` 第三方依赖，仅使用 Python 3 标准库与 `node --check` 校验语法。

- 修改 `data/knowledge.json`、`data/questions.json` 或 `data/exams.json` 后，重新校验并构建 `data/bundle.js`：
  ```bash
  python scripts/validate_and_bundle.py
  ```
- 运行只读完整性检查与前端冒烟测试（GitHub Actions CI 默认执行这两条命令）：
  ```bash
  python scripts/validate_and_bundle.py --check
  node scripts/test_web.mjs
  ```
- 生成可分享的离线压缩包（输出至 `dist/compiler-principles-offline.zip`，附带 `start.cmd` 与使用说明并逐文件校验）：
  ```bash
  python scripts/package_offline.py
  ```

详细字段规范与提交流程见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 项目结构

```text
compiler-principles/
├── index.html                   # 静态站点入口（GitHub Pages 根目录直接发布）
├── styles.css                   # 浅色 / 深色主题与响应式样式
├── app.js                       # 核心交互控制器、练习引擎与表达式编译演示
├── markdown.js                  # Markdown / GFM 表格与 KaTeX 离线渲染器
├── assets/
│   ├── favicon.svg              # 语法树站点图标
│   ├── images/                  # 168 张题库与考点 PNG 配图
│   ├── katex/                   # KaTeX v0.16.11 离线资源与 MIT 协议
│   └── lesson/                  # 第 5 章例 5.17 教学组件、11 题逐步推演与幻灯片
├── data/
│   ├── knowledge.json           # 可编辑数据源：9 章 74 考点
│   ├── questions.json           # 可编辑数据源：505 道题目
│   ├── exams.json               # 可编辑数据源：4 套真题套卷索引
│   └── bundle.js                # 构建产物（window.COMPILER_REVIEW_DATA）
├── scripts/
│   ├── validate_and_bundle.py   # Schema 校验、图片引用核对与 bundle 构建
│   ├── test_web.mjs             # 前端渲染、KaTeX、考纲规则与对比度测试
│   └── package_offline.py       # 离线分享 ZIP 打包与校验脚本
├── docs/screenshots/            # README 展示截图
├── .github/
│   ├── ISSUE_TEMPLATE/          # 题目勘误与 Bug 反馈表单
│   └── workflows/ci.yml         # 自动校验与离线打包冒烟测试
├── CHANGELOG.md                 # 更新日志
├── CONTRIBUTING.md              # 贡献与勘误指南
├── LICENSE                      # MIT 协议（适用于原创代码与脚本）
└── NOTICE                       # 课程素材使用边界与第三方组件声明
```

## 开源协议与版权说明

- **原创代码与脚本**：采用 [MIT License](LICENSE) 开源（涵盖 `index.html`、`styles.css`、`app.js`、`markdown.js`、`assets/favicon.svg`、`assets/lesson/*.js`、`scripts/*.py` 与 `scripts/*.mjs`）。
- **课程课件与真题素材**：`assets/images/` 中的 168 张配图、`assets/lesson/slide-16.png` 至 `slide-25.png`（共 9 张，不含未引用的 `slide-19.png`）及源自课程课件与往年试卷的题干内容**不在 MIT 授权范围内**，版权归原作者、授课教师与出版机构所有，仅供个人学习与课程复习使用，请勿用于商业分发。
- **第三方组件**：内置 KaTeX v0.16.11（MIT License，见 `assets/katex/LICENSE`）。

完整声明请参阅 [NOTICE](NOTICE)。如涉及版权异议或删除请求，请提交 Issue。
