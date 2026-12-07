<div align="center">

<img src="assets/favicon.svg" alt="Compiler Principles Icon" width="64" height="64" />

# Compiler Principles · Interactive Study Guide

A zero-dependency, 100% offline static study web app for Chinese undergraduate Compiler Principles courses, featuring 9 chapters, 74 key points, 505 curated questions, exam-focus unit drills, 4 timed mock exams, and interactive parsing walkthroughs.

[简体中文](README.md) | **English**

[![Live Site](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-69439a?style=flat-square)](https://adam-gen.github.io/compiler-principles/)
[![Validate](https://github.com/Adam-Gen/compiler-principles/actions/workflows/ci.yml/badge.svg)](https://github.com/Adam-Gen/compiler-principles/actions/workflows/ci.yml)
[![License: MIT (Code)](https://img.shields.io/badge/License-MIT%20(Code)-5856d6?style=flat-square)](LICENSE)
[![Offline Ready](https://img.shields.io/badge/Offline-100%25%20Local-2e7d32?style=flat-square)](#quick-start)

[Open Live Site](https://adam-gen.github.io/compiler-principles/) · [Changelog](CHANGELOG.md) · [Report Errata](.github/ISSUE_TEMPLATE/question-errata.yml) · [Contributing](CONTRIBUTING.md)

</div>

> Note: The application UI, notes, and question bank are authored in Simplified Chinese to match the course syllabus.

## Screenshots

### Homepage & Live Expression Compiler Demo (Light Mode)

![Homepage and Expression Compiler Demo](docs/screenshots/home-light.png)

### Chapter 5 Example 5.17 Parsing Walkthrough (LL(1) Predictive Table)

![Chapter 5 Syntax Lesson](docs/screenshots/syntax-lesson.png)

### Practice Runner with Analysis & Self-Grading (Dark Mode)

![Practice Runner in Dark Mode](docs/screenshots/practice-dark.png)

## Key Features

- **Interactive Expression Compiler Demo**: Enter arithmetic or assignment expressions (or pick from 3 presets) to inspect all 5 pipeline stages: token stream, step-by-step recursive-descent trace, SVG AST, three-address IR, and target assembly instructions.
- **Worked Chapter 5 Parsing Walkthrough**: Custom `<syntax-lesson>` component guiding through Example 5.17 (`bac#`) across 5 methods—derivation & parse tree, recursive descent, LL(1) predictive parsing, SLR(1) shift-reduce, and precedence analysis—with auto-play and slide cross-references (slides 16–25).
- **Question-Specific Step-by-Step Traces**: Custom `<question-trace>` component covering 11 classic parsing problems (7 LL(1), 2 SLR(1), 2 LR(1)) with live input tape, symbol/state stacks, and table lookups.
- **Dual Question Pools & Exam-Focus Units**: 383 course & past-exam questions plus 122 AI-generated objective questions (505 total), plus 11 syllabus-aligned Exam-Focus drill units (498 in-scope questions with 7 excluded out-of-scope items). Both pools track independent resume records; inline per-key-point quizzes persist progress individually and support one-click reset.
- **Timed Mock Exams**: 4 full 120-minute, 100-point past exam papers (Exam A–D, 26 questions each) with a question navigator drawer, instant objective grading, and post-exam reports.
- **Fully Offline Math & Lightbox**: Bundles KaTeX v0.16.11 with an offline Unicode math fallback and makes zero external CDN calls. Every diagram and course slide supports wheel zoom, drag pan, and double-click reset.
- **Client-Side Persistence & Shortcuts**: Stores history, wrong-answer notebook, bookmarks, mastered topics, and personal notes in browser `localStorage` with JSON export/import backup, `Ctrl+K` global search, and light/dark themes.

## Dataset Summary

> Note: The homepage hero displays `383` for the main course & exam pool. The dedicated AI Bank tab adds `122` objective questions, totaling `505`. All 505 questions link to 1–3 unique key points within their chapter (100% linkage), and all 74 key points have linked practice questions.

### Chapter Coverage (9 Chapters / 74 Key Points / 505 Questions)

| ID | Chapter | Module | Key Points | Questions |
| :--- | :--- | :--- | ---: | ---: |
| `ch01` | Ch. 1 Introduction to Compilers | Fundamentals | 7 | 52 |
| `ch02` | Ch. 2 Formal Languages | Fundamentals | 9 | 98 |
| `ch03` | Ch. 3 Finite Automata | Fundamentals | 8 | 69 |
| `ch04` | Ch. 4 Lexical Analysis | Frontend | 8 | 21 |
| `ch05` | Ch. 5 Syntax Analysis | Frontend | 10 | 91 |
| `ch06` | Ch. 6 Symbol Tables & Syntax-Directed Translation | Frontend | 9 | 54 |
| `ch07` | Ch. 7 Intermediate Code Generation | Frontend | 7 | 51 |
| `ch08` | Ch. 8 Runtime Storage & Code Optimization | Backend | 9 | 48 |
| `ch09` | Ch. 9 Target Code Generation | Backend | 7 | 21 |

### Question Type Breakdown

| Type | Course / Exam Pool | AI Pool | Total |
| :--- | ---: | ---: | ---: |
| Single choice (`单选题`) | 170 | 4 | 174 |
| Multiple choice (`多选题`) | 17 | 61 | 78 |
| True / False (`判断题`) | 43 | 0 | 43 |
| Fill-in-the-blank (`填空题`) | 31 | 57 | 88 |
| Short answer (`简答题`) | 22 | 0 | 22 |
| Derivation & construction (`计算与构造题`) | 100 | 0 | 100 |
| **Total** | **383** | **122** | **505** |

- Difficulty tiers: 135 basic, 267 intermediate, 103 advanced.
- Course / exam pool composition: 238 chapter exercises, 104 past exam questions (26 each in A–D), 18 slide-adapted exercises, 12 review exercises, 11 exam-focus exercises.
- Visual assets: 168 PNG diagrams in `assets/images/` + 9 Chapter 5 slides in `assets/lesson/`.

## Quick Start

### 1. Use Online

Open the GitHub Pages deployment directly: https://adam-gen.github.io/compiler-principles/

### 2. Run Offline Locally

```bash
git clone https://github.com/Adam-Gen/compiler-principles.git
cd compiler-principles
```

Double-click `index.html` to open it straight from disk (`file://`), or serve it with any static HTTP server:

```bash
python -m http.server 8000
```

Then visit `http://127.0.0.1:8000/`.

### 3. Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + K` / `Cmd + K` | Toggle global search modal |
| `A`–`D` / `1`–`4` | Select option in practice mode |
| `←` / `→` or `Enter` | Previous / next question |
| `S` | Toggle bookmark on current question |
| `Esc` | Close modal, drawer, or image lightbox |

## Data Workflow & Offline Packaging

No `npm` or `pip` dependencies are required. The maintenance scripts use only the Python 3 standard library plus `node --check` for JavaScript syntax verification.

- After editing `data/knowledge.json`, `data/questions.json`, or `data/exams.json`, validate and rebuild `data/bundle.js`:
  ```bash
  python scripts/validate_and_bundle.py
  ```
- Run read-only integrity verification (also executed by GitHub Actions CI):
  ```bash
  python scripts/validate_and_bundle.py --check
  ```
- Build a byte-verified offline ZIP archive at `dist/compiler-principles-offline.zip`:
  ```bash
  python scripts/package_offline.py
  ```

See [CONTRIBUTING.md](CONTRIBUTING.md) for schema rules and errata submission guidelines.

## Repository Structure

```text
compiler-principles/
├── index.html                   # Static entry point served directly by GitHub Pages
├── styles.css                   # Light/dark theme tokens and responsive layout
├── app.js                       # App controller, practice engine, and compiler demo
├── markdown.js                  # Markdown, GFM tables, and offline KaTeX renderer
├── assets/
│   ├── favicon.svg              # Syntax-tree brand icon
│   ├── images/                  # 168 referenced diagram PNGs
│   ├── katex/                   # Vendored KaTeX v0.16.11 bundle + MIT license
│   └── lesson/                  # Ch. 5 walkthrough, 11 question traces, slides 16–25
├── data/
│   ├── knowledge.json           # Editable source: 9 chapters, 74 key points
│   ├── questions.json           # Editable source: 506 questions
│   ├── exams.json               # Editable source: 4 mock exam indexes
│   └── bundle.js                # Generated bundle (window.COMPILER_REVIEW_DATA)
├── scripts/
│   ├── validate_and_bundle.py   # Schema/asset validator and bundle builder
│   └── package_offline.py       # Offline ZIP packager with byte verification
├── docs/screenshots/            # Rendered screenshots used in documentation
├── .github/
│   ├── ISSUE_TEMPLATE/          # Errata and bug report forms
│   └── workflows/ci.yml         # Automated validation and packaging smoke test
├── CHANGELOG.md                 # Project history
├── CONTRIBUTING.md              # Contribution and data editing guide
├── LICENSE                      # MIT License (original code and scripts)
└── NOTICE                       # Content license boundary & third-party notices
```

## License & Copyright Notice

- **Original Code & Scripts**: Licensed under the [MIT License](LICENSE) (`index.html`, `styles.css`, `app.js`, `markdown.js`, `assets/favicon.svg`, `assets/lesson/*.js`, and `scripts/*.py`).
- **Course Materials & Exam Assets**: The 168 diagrams in `assets/images/`, the 10 slide captures (`assets/lesson/slide-16.png`–`slide-25.png`), and course-sourced question stems/papers are **excluded from the MIT License**. Rights remain with their respective original authors, instructors, and publishers. These materials are provided solely for personal educational study and non-commercial review.
- **Third-Party Software**: Bundles KaTeX v0.16.11 under the MIT License (`assets/katex/LICENSE`).

See [NOTICE](NOTICE) for full attribution and takedown instructions.
