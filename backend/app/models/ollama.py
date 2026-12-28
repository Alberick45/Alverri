from __future__ import annotations

from typing import Any

from .types import LessonInput, LessonOutput, PingInput, PingOutput, QuizQuestionInput, QuizQuestionOutput


class OllamaAdapter:
    name = "ollama"
    is_online = False  # local server

    def __init__(self, model: str, base_url: str = "http://127.0.0.1:11434"):
        self.model = model
        self.base_url = base_url.rstrip("/")

    def generate(self, task: str, payload: dict[str, Any]) -> dict[str, Any]:
        if not self.model:
            raise ValueError("Ollama model is not configured (config/models.toml [ollama].model)")

        if task == "ping":
            inp = PingInput.model_validate(payload)
            text = self._chat(f"Reply with exactly: {inp.message}")
            return PingOutput(ok=True, provider=self.name, echo=text.strip() or inp.message).model_dump()
        if task == "lesson":
            inp = LessonInput.model_validate(payload)
            return LessonOutput.model_validate(self._chat_json(self._lesson_prompt(inp))).model_dump()
        if task == "quiz_question":
            inp = QuizQuestionInput.model_validate(payload)
            return QuizQuestionOutput.model_validate(self._chat_json(self._quiz_prompt(inp))).model_dump()
        if task == "import_extract":
            data = self._chat_json(str(payload.get("text") or ""))
            if isinstance(data, list):
                data = {"topics": data}
            return data
        raise ValueError(f"Unsupported task: {task}")

    def _chat(self, prompt: str) -> str:
        body = {"model": self.model, "messages": [{"role": "user", "content": prompt}], "stream": False}
        req = __import__("urllib.request").request.Request(
            f"{self.base_url}/api/chat",
            data=__import__("json").dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with __import__("urllib.request").request.urlopen(req, timeout=120) as resp:
            data = __import__("json").loads(resp.read().decode("utf-8"))
        return ((data.get("message") or {}).get("content") or "").strip()

    def _chat_json(self, prompt: str) -> dict[str, Any]:
        body = {"model": self.model, "messages": [{"role": "user", "content": prompt}], "stream": False, "format": "json"}
        req = __import__("urllib.request").request.Request(
            f"{self.base_url}/api/chat",
            data=__import__("json").dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with __import__("urllib.request").request.urlopen(req, timeout=180) as resp:
            raw = __import__("json").loads(resp.read().decode("utf-8"))
        text = ((raw.get("message") or {}).get("content") or "").strip()
        return __import__("json").loads(text)

    def _lesson_prompt(self, inp: LessonInput) -> str:
        return f"Create a short lesson. Topic: {inp.topic}\nLevel: {inp.level}\nNotes/sources: {inp.notes}\nReturn JSON with keys: title, explanation, steps, sources."

    def _quiz_prompt(self, inp: QuizQuestionInput) -> str:
        return f"Create one multiple-choice question. Topic: {inp.topic}\nLevel: {inp.level}\nNotes/sources: {inp.notes}\nReturn JSON with keys: question, choices, answer_index, why, sources."
