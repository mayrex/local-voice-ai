"""Gather what Jarvis.exe needs into electron/bundle/, from this machine's working setup.

Run it with the project's Python: ``.venv/Scripts/python scripts/prepare_electron.py``.
"""

import compileall
import json
import os
import py_compile
import shutil
import sys
from pathlib import Path

import playwright
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parent.parent
BUNDLE = ROOT / "electron" / "bundle"
SITE = Path(sys.prefix) / "Lib" / "site-packages"

# Only what Jarvis reads goes in the installer: whoever has it can read these values.
SETTINGS = (
    "GOOGLE_API_KEY",
    "SERPER_API_KEY",
    "SCRAPBOOK_ADMIN_KEY",
    "JARVIS_COMPUTER_USE_ENABLED",
)
DEV_ONLY = (
    "_pytest",
    "pytest*",
    "ruff*",
    "pip",
    "pip-*",
    "__editable__*",
    "local_voice_ai*",
    "_virtualenv*",
)


def main() -> None:
    if BUNDLE.exists():
        shutil.rmtree(BUNDLE)
    python = BUNDLE / "python"
    skip_cache = shutil.ignore_patterns("__pycache__")

    shutil.copytree(
        sys.base_prefix,
        python,
        ignore=shutil.ignore_patterns(
            "__pycache__", "include", "libs", "Scripts", "site-packages", "test", "idlelib"
        ),
    )
    shutil.copytree(
        SITE,
        python / "Lib" / "site-packages",
        ignore=lambda folder, names: (
            skip_cache(folder, names)
            | (shutil.ignore_patterns(*DEV_ONLY)(folder, names) if Path(folder) == SITE else set())
        ),
    )
    # The Visual C++ runtime, which onnxruntime and greenlet need and a clean PC may lack.
    system = Path(os.environ["SYSTEMROOT"]) / "System32"
    for dll in ("msvcp140", "msvcp140_1", "vcruntime140", "vcruntime140_1"):
        shutil.copy2(system / f"{dll}.dll", python / f"{dll}.dll")

    shutil.copytree(ROOT / "local_voice_ai", BUNDLE / "local_voice_ai", ignore=skip_cache)
    # Compiled here, once: the install folder may be read-only, and the first start is faster.
    compileall.compile_dir(
        BUNDLE,
        quiet=2,
        workers=0,
        stripdir=str(BUNDLE),
        invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH,
    )

    shutil.copy2(ROOT / "livekit-server.exe", BUNDLE)

    browsers = Path(playwright.__file__).parent / "driver" / "package" / "browsers.json"
    revision = next(
        b["revision"]
        for b in json.loads(browsers.read_text(encoding="utf-8"))["browsers"]
        if b["name"] == "chromium"
    )
    chromium = f"chromium-{revision}"
    shutil.copytree(
        Path(os.environ["LOCALAPPDATA"]) / "ms-playwright" / chromium,
        BUNDLE / "browsers" / chromium,
    )

    env = dotenv_values(ROOT / ".env.local")
    if not env.get("GOOGLE_API_KEY"):
        raise SystemExit("GOOGLE_API_KEY is missing from .env.local: Jarvis could not speak.")
    (BUNDLE / ".env.local").write_text(
        "".join(f"{key}={env[key]}\n" for key in SETTINGS if env.get(key)), encoding="utf-8"
    )
    print("ready:", BUNDLE)


if __name__ == "__main__":
    main()
