#!/usr/bin/env python3
"""Thin wrapper around a local OpenTalker/SadTalker checkout.

Expects:
  SADTALKER_ROOT  — path to the SadTalker repo (with checkpoints downloaded)
  --source_image  — portrait / face image path
  --driven_audio  — wav/mp3 path
  --result_dir    — output directory

Prints a single line JSON: {"video_path": "..."} on success.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source_image", required=True)
    parser.add_argument("--driven_audio", required=True)
    parser.add_argument("--result_dir", required=True)
    args = parser.parse_args()

    root = Path(os.environ.get("SADTALKER_ROOT", "")).expanduser()
    if not root.is_dir():
        print(
            json.dumps(
                {
                    "error": "SADTALKER_ROOT is not set or not a directory. "
                    "Clone https://github.com/OpenTalker/SadTalker and download checkpoints."
                }
            ),
            file=sys.stderr,
        )
        return 2

    inference = root / "inference.py"
    if not inference.is_file():
        print(json.dumps({"error": f"missing {inference}"}), file=sys.stderr)
        return 2

    result_dir = Path(args.result_dir)
    result_dir.mkdir(parents=True, exist_ok=True)

    cmd = [
        sys.executable,
        str(inference),
        "--driven_audio",
        args.driven_audio,
        "--source_image",
        args.source_image,
        "--result_dir",
        str(result_dir),
        "--still",
        "--preprocess",
        "full",
    ]

    proc = subprocess.run(
        cmd,
        cwd=str(root),
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        print(
            json.dumps(
                {
                    "error": "SadTalker inference failed",
                    "stderr": (proc.stderr or "")[-2000:],
                    "stdout": (proc.stdout or "")[-1000:],
                }
            ),
            file=sys.stderr,
        )
        return proc.returncode or 1

    videos = sorted(result_dir.rglob("*.mp4"), key=lambda p: p.stat().st_mtime)
    if not videos:
        print(json.dumps({"error": "SadTalker produced no mp4"}), file=sys.stderr)
        return 1

    print(json.dumps({"video_path": str(videos[-1])}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
