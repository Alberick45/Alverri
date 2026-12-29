from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import tomllib


@dataclass(frozen=True)
class LearnerConfig:
    struggling_below: float
    advanced_above: float
    habit_threshold: int
    review_gap_days: list[int]
    session_minutes: dict[str, int]
    block_minutes: int = 15
    max_block_minutes: int = 25
    passages_per_topic: int = 6


def _config_path() -> Path:
    return Path(__file__).resolve().parents[3] / "config" / "learner.toml"


def load_learner_config(path: Path | None = None) -> LearnerConfig:
    p = path or _config_path()
    data = tomllib.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    session = data.get("session_minutes", {}) if isinstance(data.get("session_minutes"), dict) else {}
    gaps = data.get("review_gap_days", [1, 3, 7, 14, 30])
    return LearnerConfig(
        struggling_below=float(data.get("struggling_below", 50)),
        advanced_above=float(data.get("advanced_above", 85)),
        habit_threshold=int(data.get("habit_threshold", 5)),
        review_gap_days=[int(x) for x in gaps],
        session_minutes={str(k): int(v) for k, v in session.items()},
        block_minutes=int(data.get("block_minutes", 15)),
        max_block_minutes=int(data.get("max_block_minutes", 25)),
        passages_per_topic=int(data.get("passages_per_topic", 6)),
    )
