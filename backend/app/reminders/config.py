from __future__ import annotations

import tomllib
from pathlib import Path
from typing import Any

_PATH = Path(__file__).resolve().parents[3] / "config" / "reminders.toml"


def load() -> dict[str, Any]:
    return tomllib.loads(_PATH.read_text(encoding="utf-8"))
