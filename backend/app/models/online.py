from __future__ import annotations

import json
import urllib.request
from typing import Any

from .types import LessonInput, LessonOutput, PingInput, PingOutput, QuizQuestionInput, QuizQuestionOutput


class GeminiAdapter:
    name = "gemini"
    is_online = True

    def __init__(self, model: str, api_key: str):
        self.model = model
        self.api_key = api_key

    def generate(self, task: str, payload: dict[str, Any]) -> dict[str, Any]:
        if not self.model:
            raise ValueError("Gemini model is not configured (config/models.toml [gemini].model)")
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY is not set")

        if task == "ping":
            inp = PingInput.model_validate(payload)
            text = self._call_text(f"Reply with exactly: {inp.message}")
            return PingOutput(ok=True, provider=self.name, echo=text.strip() or inp.message).model_dump()
        if task == "lesson":
            inp = LessonInput.model_validate(payload)
            return LessonOutput.model_validate(self._call_json(self._lesson_prompt(inp))).model_dump()
        if task == "quiz_question":
            inp = QuizQuestionInput.model_validate(payload)
            return QuizQuestionOutput.model_validate(self._call_json(self._quiz_prompt(inp))).model_dump()
        if task == "import_extract":
            data = self._call_json(str(payload.get("text") or ""))
            if isinstance(data, list):
                data = {"topics": data}
            return data
        raise ValueError(f"Unsupported task: {task}")

    def _endpoint(self) -> str:
        return f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"

    def _call_text(self, prompt: str) -> str:
        data = self._post({"contents": [{"parts": [{"text": prompt}]}]})
        return self._extract_text(data)

    def _call_json(self, prompt: str) -> dict[str, Any]:
        data = self._post({"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"responseMimeType": "application/json"}})
        return json.loads(self._extract_text(data))

    def _post(self, body: dict[str, Any]) -> dict[str, Any]:
        req = urllib.request.Request(self._endpoint(), data=json.dumps(body).encode("utf-8"), headers={"Content-Type": "application/json", "x-goog-api-key": self.api_key}, method="POST")
        with urllib.request.urlopen(req, timeout=120) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def _extract_text(self, data: dict[str, Any]) -> str:
        candidates = data.get("candidates") or []
        if not candidates:
            raise ValueError("Gemini response had no candidates")
        parts = (((candidates[0].get("content") or {}).get("parts")) or [])
        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
        if not text.strip():
            raise ValueError("Gemini response had no text")
        return text

    def _lesson_prompt(self, inp: LessonInput) -> str:
        return f"Create a short lesson.\nTopic: {inp.topic}\nLevel: {inp.level}\nNotes/sources: {inp.notes}\nReturn JSON with keys: title, explanation, steps, sources."

    def _quiz_prompt(self, inp: QuizQuestionInput) -> str:
        return f"Create one multiple-choice question.\nTopic: {inp.topic}\nLevel: {inp.level}\nNotes/sources: {inp.notes}\nReturn JSON with keys: question, choices, answer_index, why, sources."


class AnthropicAdapter:
    name = "anthropic"
    is_online = True

    def __init__(self, model: str, api_key: str):
        self.model = model
        self.api_key = api_key

    def generate(self, task: str, payload: dict[str, Any]) -> dict[str, Any]:
        if not self.model:
            raise ValueError("Anthropic model is not configured (config/models.toml [anthropic].model)")
        if not self.api_key:
            raise ValueError("ANTHROPIC_API_KEY is not set")
        if task == "ping":
            inp = PingInput.model_validate(payload)
            text = self._call(f"Reply with exactly: {inp.message}")
            return PingOutput(ok=True, provider=self.name, echo=text.strip() or inp.message).model_dump()
        if task == "lesson":
            inp = LessonInput.model_validate(payload)
            return LessonOutput.model_validate(self._call_json(self._lesson_prompt(inp))).model_dump()
        if task == "quiz_question":
            inp = QuizQuestionInput.model_validate(payload)
            return QuizQuestionOutput.model_validate(self._call_json(self._quiz_prompt(inp))).model_dump()
        if task == "import_extract":
            data = self._call_json(str(payload.get("text") or ""))
            if isinstance(data, list):
                data = {"topics": data}
            return data
        raise ValueError(f"Unsupported task: {task}")

    def _call(self, prompt: str) -> str:
        body = {"model": self.model, "max_tokens": 1200, "messages": [{"role": "user", "content": prompt}]}
        req = urllib.request.Request(
            "https://api.anthropic.com/v1/messages",
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json", "x-api-key": self.api_key, "anthropic-version": "2023-06-01"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=120) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        parts = data.get("content") or []
        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict) and p.get("type") == "text")
        if not text.strip():
            raise ValueError("Anthropic response had no text")
        return text

    def _call_json(self, prompt: str) -> dict[str, Any]:
        text = self._call(prompt + "\nReturn only JSON.")
        s = text.strip()
        if s.startswith("```"):
            s = s.strip("`")
            if s.lower().startswith("json"):
                s = s[4:].strip()
        return json.loads(s)

    def _lesson_prompt(self, inp: LessonInput) -> str:
        return f"Create a short lesson.\nTopic: {inp.topic}\nLevel: {inp.level}\nNotes/sources: {inp.notes}\nReturn JSON with keys: title, explanation, steps, sources."

    def _quiz_prompt(self, inp: QuizQuestionInput) -> str:
        return f"Create one multiple-choice question.\nTopic: {inp.topic}\nLevel: {inp.level}\nNotes/sources: {inp.notes}\nReturn JSON with keys: question, choices, answer_index, why, sources."
