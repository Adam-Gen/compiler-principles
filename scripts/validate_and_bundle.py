#!/usr/bin/env python3
"""Validate source JSON files, check assets, and build or verify data/bundle.js."""

from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import shutil
from string import ascii_uppercase
import subprocess
import sys
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
IMAGES = ROOT / "assets" / "images"
LESSON_DIR = ROOT / "assets" / "lesson"
BUNDLE_PREFIX = "window.COMPILER_REVIEW_DATA = "
BUNDLE_SUFFIX = ";\n"

CHAPTERS = {
    "ch01": ("第1章 编译程序基本概念", "编译基础"),
    "ch02": ("第2章 形式语言基础", "编译基础"),
    "ch03": ("第3章 自动机基础", "编译基础"),
    "ch04": ("第4章 词法分析", "编译前端"),
    "ch05": ("第5章 语法分析", "编译前端"),
    "ch06": ("第6章 符号表与语法制导翻译", "编译前端"),
    "ch07": ("第7章 中间代码生成", "编译前端"),
    "ch08": ("第8章 运行时存储与代码优化", "编译后端"),
    "ch09": ("第9章 目标代码生成", "编译后端"),
}
QUESTION_TYPES = ("单选题", "多选题", "判断题", "填空题", "简答题", "计算与构造题")
EXAM_IDS: set[str] = set()
LESSON_SLIDES = tuple(f"slide-{n}.png" for n in (16, 17, 18, 20, 21, 22, 23, 24, 25))
JS_FILES = (
    "app.js",
    "markdown.js",
    "assets/lesson/exam-paper-focus.js",
    "assets/lesson/study-guides.js",
    "assets/lesson/sdd-lab.js",
    "assets/lesson/first-follow-lab.js",
    "assets/lesson/lesson.js",
    "assets/lesson/question-trace.js",
    "data/bundle.js",
)


def require(condition: bool, location: str, message: str) -> None:
    if not condition:
        raise ValueError(f"{location}: {message}")


def unique_object(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result: dict[str, object] = {}
    for key, value in pairs:
        require(key not in result, "JSON", f"duplicate property {key!r}")
        result[key] = value
    return result


def reject_constant(value: str) -> None:
    raise ValueError(f"non-JSON constant {value}")


def read_json(path: Path) -> dict[str, object]:
    raw = path.read_bytes()
    require(not raw.startswith(b"\xef\xbb\xbf"), path.name, "unexpected UTF-8 BOM")
    try:
        parsed = json.loads(
            raw.decode("utf-8"),
            object_pairs_hook=unique_object,
            parse_constant=reject_constant,
        )
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise ValueError(f"{path.name}: {error}") from error
    require(isinstance(parsed, dict), path.name, "top-level value must be an object")
    return parsed


def is_text(value: object) -> bool:
    return isinstance(value, str) and bool(value.strip())


def check_fields(record: object, location: str, *, strings=(), lists=()) -> None:
    require(isinstance(record, dict), location, "expected an object")
    for field in strings:
        require(is_text(record.get(field)), location, f"{field} must be non-empty text")
    for field in lists:
        values = record.get(field)
        require(
            isinstance(values, list) and all(map(is_text, values)),
            location,
            f"{field} must be an array of non-empty strings",
        )


def index_records(document: dict[str, object], field: str) -> dict[str, dict[str, object]]:
    require(document.get("version") == "1.0", field, 'version must be "1.0"')
    values = document.get(field)
    require(isinstance(values, list), field, "expected an array")
    index: dict[str, dict[str, object]] = {}
    for position, record in enumerate(values):
        check_fields(record, f"{field}[{position}]", strings=("id",))
        identifier = record["id"]
        require(identifier not in index, field, f"duplicate ID {identifier}")
        index[identifier] = record
    return index


def image_refs(record: dict[str, object], available: set[str]):
    for ref in record["images"]:
        require(
            bool(re.fullmatch(r'images/[^/\\:<>|?*"\x00-\x1f]+\.png', ref, re.I)),
            record["id"],
            f"invalid PNG path {ref!r}",
        )
        filename = ref.split("/", 1)[1]
        require(filename in available, record["id"], f"missing PNG or case mismatch {ref!r}")
        yield filename


def validate_knowledge(knowledge: dict[str, object], available_images: set[str]):
    chapters = index_records(knowledge, "chapters")
    require(knowledge.get("course") == "编译原理", "knowledge", "unexpected course")
    require(chapters.keys() == CHAPTERS.keys(), "knowledge", "expected chapters ch01-ch09")
    points: dict[str, str] = {}
    references: set[str] = set()
    for chapter_id, chapter in chapters.items():
        check_fields(chapter, chapter_id, strings=("title", "module", "summary", "examWeight"))
        require(
            type(chapter.get("number")) is int and chapter["number"] == int(chapter_id[2:]),
            chapter_id,
            "invalid chapter number",
        )
        require(
            (chapter["title"], chapter["module"]) == CHAPTERS[chapter_id],
            chapter_id,
            "chapter title or module mismatch",
        )
        require(chapter["examWeight"] in ("高", "中", "低"), chapter_id, "invalid examWeight")
        chapter_points = chapter.get("keyPoints")
        require(
            isinstance(chapter_points, list) and bool(chapter_points),
            chapter_id,
            "keyPoints must be a non-empty array",
        )
        for offset, point in enumerate(chapter_points):
            check_fields(
                point,
                f"{chapter_id}.keyPoints[{offset}]",
                strings=("id", "title", "contentMarkdown", "recap"),
                lists=("tags", "algorithmSteps", "pitfalls", "examples", "images", "sources"),
            )
            point_id = point["id"]
            require(point_id not in points, chapter_id, f"duplicate keyPoint ID {point_id}")
            require(
                type(point.get("importance")) is int and point["importance"] in (1, 2, 3),
                point_id,
                "invalid importance",
            )
            points[point_id] = chapter_id
            references.update(image_refs(point, available_images))
    return chapters, points, references


def validate_options(question: dict[str, object]) -> None:
    kind = question["type"]
    options = question["options"]
    answer = question["answer"]
    qid = question["id"]
    if kind in ("单选题", "多选题"):
        require(2 <= len(options) <= len(ascii_uppercase), qid, "invalid choice count")
        letters = ascii_uppercase[: len(options)]
        for label, option in zip(letters, options):
            require(
                option.startswith(f"{label}. ") and bool(option[3:].strip()),
                qid,
                f"expected non-empty option {label}.",
            )
        pattern = r"[A-Z]" if kind == "单选题" else r"[A-Z]{2,}"
        require(
            bool(re.fullmatch(pattern, answer))
            and answer == "".join(sorted(set(answer)))
            and set(answer) <= set(letters),
            qid,
            f"invalid choice answer {answer!r}",
        )
    elif kind == "判断题":
        require(
            options == ["正确", "错误"] and answer in options,
            qid,
            "invalid true/false options or answer",
        )
    else:
        require(not options, qid, "options must be empty for this question type")


def validate_questions(
    document: dict[str, object],
    chapters: dict[str, dict[str, object]],
    available_images: set[str],
):
    questions = index_records(document, "questions")
    references: set[str] = set()
    for qid, question in questions.items():
        check_fields(
            question,
            qid,
            strings=("chapterId", "chapterTitle", "type", "source", "stem", "answer", "analysis"),
            lists=("tags", "options", "images", "keyPointIds"),
        )
        chapter = chapters.get(question["chapterId"])
        require(
            chapter is not None and question["chapterTitle"] == chapter["title"],
            qid,
            "invalid chapterId or chapterTitle",
        )
        require(question["type"] in QUESTION_TYPES, qid, "invalid question type")
        require(
            type(question.get("difficulty")) is int and question["difficulty"] in (1, 2, 3),
            qid,
            "invalid difficulty",
        )
        require(
            isinstance(question.get("examSet"), str) and question["examSet"] in EXAM_IDS | {""},
            qid,
            "invalid examSet",
        )
        if "acceptedAnswers" in question:
            blanks = question["acceptedAnswers"]
            require(
                question["type"] == "填空题"
                and isinstance(blanks, list)
                and len(blanks) == question["stem"].count("____") > 0
                and all(
                    isinstance(variants, list) and variants and all(map(is_text, variants))
                    for variants in blanks
                ),
                qid,
                "invalid acceptedAnswers variants for blanks",
            )
        validate_options(question)
        references.update(image_refs(question, available_images))
    return questions, references


def validate_exams(document: dict[str, object], questions: dict[str, dict[str, object]]):
    exams = index_records(document, "exams")
    require(exams.keys() == EXAM_IDS, "exams", "expected empty exams list")
    for exam_id, exam in exams.items():
        check_fields(exam, exam_id, strings=("title", "description", "source"), lists=("questionIds",))
        for field in ("durationMinutes", "totalScore"):
            require(
                type(exam.get(field)) is int and exam[field] > 0,
                exam_id,
                f"{field} must be a positive integer",
            )
        ids = exam["questionIds"]
        require(bool(ids) and len(set(ids)) == len(ids), exam_id, "empty or duplicate questionIds")
        expected = {qid for qid, q in questions.items() if q["examSet"] == exam_id}
        require(
            set(ids) == expected,
            exam_id,
            f"questionIds mismatch (extra: {sorted(set(ids) - expected)}, missing: {sorted(expected - set(ids))})",
        )
    return exams


def validate_links(questions: dict[str, dict[str, object]], points: dict[str, str]) -> set[str]:
    covered: set[str] = set()
    for qid, question in questions.items():
        linked = question["keyPointIds"]
        require(
            1 <= len(linked) <= 3
            and len(set(linked)) == len(linked)
            and all(points.get(pid) == question["chapterId"] for pid in linked),
            qid,
            "expected 1-3 unique keyPointIds from the same chapter",
        )
        covered.update(linked)
    uncovered = sorted(set(points) - covered)
    require(not uncovered, "links", f"key points without linked questions: {uncovered}")
    return covered


def validate_html_refs() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    for target in re.findall(r'(?:src|href)="([^"]+)"', html):
        if target.startswith(("http://", "https://", "data:", "#", "mailto:")):
            continue
        clean = target.split("?", 1)[0].split("#", 1)[0]
        if not clean:
            continue
        require((ROOT / clean).is_file(), "index.html", f"missing local asset {clean!r}")


def load_existing_bundle(path: Path) -> dict[str, object] | None:
    if not path.is_file():
        return None
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    require(
        text.startswith(BUNDLE_PREFIX) and text.endswith(BUNDLE_SUFFIX),
        "data/bundle.js",
        "unexpected bundle wrapper format",
    )
    payload = text[len(BUNDLE_PREFIX) : -len(BUNDLE_SUFFIX)]
    return json.loads(payload, parse_constant=reject_constant)


def json_text(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n"


def replace_file(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, suffix=path.suffix, delete=False) as handle:
        temporary = Path(handle.name)
        try:
            handle.write(content)
            handle.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def check_js_syntax(paths: tuple[str, ...]) -> None:
    node = shutil.which("node")
    require(node is not None, "node", "Node.js is required for syntax checking")
    for rel in paths:
        target = ROOT / rel
        require(target.is_file(), rel, "missing JavaScript file")
        subprocess.run([node, "--check", str(target)], check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="Validate source JSON, assets, JS syntax, and data/bundle.js parity without writing files.",
    )
    args = parser.parse_args()

    documents = {name: read_json(DATA / f"{name}.json") for name in ("knowledge", "questions", "exams")}
    available_images = {p.name for p in IMAGES.iterdir() if p.is_file()}
    chapters, points, kp_images = validate_knowledge(documents["knowledge"], available_images)
    questions, q_images = validate_questions(documents["questions"], chapters, available_images)
    exams = validate_exams(documents["exams"], questions)
    covered = validate_links(questions, points)

    referenced_images = kp_images | q_images
    unused_images = sorted(available_images - referenced_images)
    require(not unused_images, "assets/images", f"unreferenced PNGs: {unused_images[:10]}")

    for slide in LESSON_SLIDES:
        require((LESSON_DIR / slide).is_file(), "assets/lesson", f"missing slide {slide}")
    validate_html_refs()

    by_chapter = Counter(q["chapterId"] for q in questions.values())
    by_type = Counter(q["type"] for q in questions.values())
    stats = {
        "chapterCount": len(chapters),
        "keyPointCount": len(points),
        "keyPointsByChapter": {cid: len(chapters[cid]["keyPoints"]) for cid in CHAPTERS},
        "questionCount": len(questions),
        "questionsByChapter": {cid: by_chapter[cid] for cid in CHAPTERS},
        "questionsByType": {kind: by_type[kind] for kind in QUESTION_TYPES},
        "examCount": len(exams),
        "examSummaries": [
            {field: exam[field] for field in ("id", "title", "durationMinutes", "totalScore")}
            | {"questionCount": len(exam["questionIds"])}
            for exam in exams.values()
        ],
        "imageCount": len(referenced_images),
    }

    expected_payload = {**documents, "stats": stats}
    bundle_path = DATA / "bundle.js"
    existing = load_existing_bundle(bundle_path)
    in_sync = (
        existing is not None
        and {k: existing.get(k) for k in expected_payload} == expected_payload
        and is_text(existing.get("builtAt"))
    )

    if args.check:
        require(
            in_sync,
            "data/bundle.js",
            "out of sync with source JSON files; run `python scripts/validate_and_bundle.py`",
        )
    else:
        for name, document in documents.items():
            target = DATA / f"{name}.json"
            formatted = json_text(document).encode("utf-8")
            if target.read_bytes().replace(b"\r\n", b"\n") != formatted:
                replace_file(target, formatted)
        built_at = (
            existing["builtAt"]
            if in_sync and existing is not None
            else datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
        )
        bundle_body = json.dumps(
            {**expected_payload, "builtAt": built_at},
            ensure_ascii=False,
            separators=(",", ":"),
            allow_nan=False,
        )
        bundle_bytes = (BUNDLE_PREFIX + bundle_body + BUNDLE_SUFFIX).encode("utf-8")
        if not bundle_path.is_file() or bundle_path.read_bytes().replace(b"\r\n", b"\n") != bundle_bytes:
            replace_file(bundle_path, bundle_bytes)

    check_js_syntax(JS_FILES)

    ai_count = sum(1 for qid in questions if qid.startswith("q-ai-"))
    mode = "CHECK" if args.check else "BUILD"
    print(
        f"PASS [{mode}]: {len(chapters)} chapters, {len(points)} key points ({len(covered)} linked), "
        f"{len(questions)} questions ({len(questions) - ai_count} regular + {ai_count} AI), "
        f"{len(exams)} exams, {len(referenced_images)} diagrams, {len(LESSON_SLIDES)} lesson slides."
    )


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f"FAIL: {error}")
