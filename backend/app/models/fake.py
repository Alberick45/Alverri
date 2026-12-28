from __future__ import annotations

from typing import Any

from .types import LessonInput, LessonOutput, PingInput, PingOutput, QuizQuestionInput, QuizQuestionOutput, ImportExtractOutput, ImportExtractInput


class FakeAdapter:
    name = "fake"
    is_online = False

    def generate(self, task: str, payload: dict[str, Any]) -> dict[str, Any]:
        if task == "ping":
            inp = PingInput.model_validate(payload)
            return PingOutput(ok=True, provider=self.name, echo=inp.message).model_dump()
        if task == "lesson":
            inp = LessonInput.model_validate(payload)
            sources = inp.notes[:2]
            return LessonOutput(
                title=f"{inp.topic}: a clear start",
                explanation=f"We'll learn {inp.topic} step by step, at a {inp.level} pace.",
                steps=[
                    f"Understand the core idea of {inp.topic}.",
                    "Look at one small example.",
                    "Try it yourself and explain it back.",
                ],
                sources=sources,
            ).model_dump()
        if task == "quiz_question":
            inp = QuizQuestionInput.model_validate(payload)
            sources = inp.notes[:1]
            return QuizQuestionOutput(
                question=f"Which approach helps you remember {inp.topic} longer?",
                choices=[
                    "Read it once quickly",
                    "Practice recalling it over time",
                    "Highlight everything",
                    "Skip reviewing",
                ],
                answer_index=1,
                why="Spaced recall strengthens memory more than a single reread.",
                sources=sources,
            ).model_dump()
        if task == "import_extract":
            ImportExtractInput.model_validate(payload)
            # Real raw-conversation extraction needs a configured model.
            return ImportExtractOutput(topics=[]).model_dump()
        raise ValueError(f"Unsupported task: {task}")
