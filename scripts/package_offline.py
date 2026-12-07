#!/usr/bin/env python3
"""Build a verified offline ZIP archive from the repository root static files."""

from __future__ import annotations

from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
DIST_DIR = ROOT / "dist"
ARCHIVE_NAME = "compiler-principles-offline.zip"
BUNDLE_FOLDER = "compiler-principles"
STATIC_FILES = (
    "index.html",
    "styles.css",
    "markdown.js",
    "app.js",
    "data/bundle.js",
    "LICENSE",
    "NOTICE",
)


def main() -> None:
    subprocess.run(
        [sys.executable, "-X", "utf8", str(ROOT / "scripts" / "validate_and_bundle.py"), "--check"],
        check=True,
    )

    pages = [ROOT / rel for rel in STATIC_FILES]
    assets = sorted(p for p in (ROOT / "assets").rglob("*") if p.is_file())
    files = {p.relative_to(ROOT): p.read_bytes() for p in pages + assets}

    instructions = (
        "编译原理复习手册 · 离线版\n\n"
        "完整解压后，双击 index.html 或 start.cmd 即可在浏览器中使用。\n"
        "全部知识点、题库、配图、语法推演幻灯片与 KaTeX 公式字体均已内置，无需联网。\n"
        "学习记录保存在当前浏览器 localStorage 中；更换设备或移动文件夹前，"
        "可在「记录 → 备份」页面导出 JSON 备份。\n"
    )
    files[Path("start.cmd")] = b'@echo off\r\nstart "" "%~dp0index.html"\r\n'
    files[Path("使用说明.txt")] = instructions.encode("utf-8-sig")

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    archive = DIST_DIR / ARCHIVE_NAME
    with TemporaryDirectory(dir=DIST_DIR) as staging:
        candidate = Path(staging) / ARCHIVE_NAME
        with ZipFile(candidate, "w", compression=ZIP_DEFLATED) as bundle:
            for relative, content in sorted(files.items()):
                bundle.writestr(f"{BUNDLE_FOLDER}/{relative.as_posix()}", content)
        with ZipFile(candidate) as bundle:
            for relative, content in files.items():
                entry = f"{BUNDLE_FOLDER}/{relative.as_posix()}"
                if bundle.read(entry) != content:
                    raise ValueError(f"ZIP verification failed: {entry}")
        candidate.replace(archive)

    size_mb = archive.stat().st_size / (1024 * 1024)
    print(f"Verified {len(files)} files in {archive} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
