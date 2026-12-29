from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import tomllib


@dataclass(frozen=True)
class ProviderConfig:
    name: str
    model: str = ""
    num_ctx: int = 8192
    timeout_seconds: int = 600


@dataclass(frozen=True)
class ModelsConfig:
    provider: str
    local_only: bool
    ollama: ProviderConfig
    anthropic: ProviderConfig
    gemini: ProviderConfig


def _config_path() -> Path:
    # repo root/config/models.toml (backend/../config/models.toml)
    return Path(__file__).resolve().parents[3] / "config" / "models.toml"


def load_models_config(path: Path | None = None) -> ModelsConfig:
    p = path or _config_path()
    data = tomllib.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    def prov(key: str) -> ProviderConfig:
        section = data.get(key, {}) if isinstance(data.get(key), dict) else {}
        return ProviderConfig(name=key, model=str(section.get("model", "") or ""), num_ctx=int(section.get("num_ctx", 8192)), timeout_seconds=int(section.get("timeout_seconds", 600)))
    return ModelsConfig(
        provider=str(data.get("provider", "fake")),
        local_only=bool(data.get("local_only", True)),
        ollama=prov("ollama"),
        anthropic=prov("anthropic"),
        gemini=prov("gemini"),
    )
