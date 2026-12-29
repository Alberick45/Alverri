from __future__ import annotations

import os
from typing import Any, Protocol

from .config import load_models_config
from .fake import FakeAdapter
from .ollama import OllamaAdapter
from .online import GeminiAdapter, AnthropicAdapter
from .types import TASK_SCHEMAS


class Adapter(Protocol):
    name: str
    is_online: bool

    def generate(self, task: str, payload: dict[str, Any]) -> dict[str, Any]: ...


def _build_adapter() -> Adapter:
    cfg = load_models_config()
    provider = (cfg.provider or "fake").strip().lower()

    if provider == "fake":
        return FakeAdapter()
    if provider == "ollama":
        return OllamaAdapter(model=cfg.ollama.model, num_ctx=cfg.ollama.num_ctx, timeout=cfg.ollama.timeout_seconds)
    if provider == "gemini":
        return GeminiAdapter(model=cfg.gemini.model, api_key=os.environ.get("GEMINI_API_KEY", ""))
    if provider == "anthropic":
        return AnthropicAdapter(model=cfg.anthropic.model, api_key=os.environ.get("ANTHROPIC_API_KEY", ""))

    raise ValueError(f"Unknown provider '{provider}'. Expected fake|ollama|gemini|anthropic.")


def get_provider_status() -> dict[str, Any]:
    cfg = load_models_config()
    return {
        "provider": cfg.provider,
        "local_only": cfg.local_only,
        "models": {
            "ollama": cfg.ollama.model,
            "anthropic": cfg.anthropic.model,
            "gemini": cfg.gemini.model,
        },
    }


def generate(task: str, payload: dict[str, Any]) -> dict[str, Any]:
    if task not in TASK_SCHEMAS:
        raise ValueError(f"Unsupported task: {task}")

    schema = TASK_SCHEMAS[task]
    validated_input = schema["input"].model_validate(payload)

    cfg = load_models_config()
    adapter = _build_adapter()

    if cfg.local_only and adapter.is_online:
        raise PermissionError(
            f"Provider '{adapter.name}' is blocked because local_only=true. "
            "Set local_only=false in config/models.toml to allow online providers."
        )

    result = adapter.generate(task, validated_input.model_dump())
    validated_output = schema["output"].model_validate(result)
    return validated_output.model_dump()
