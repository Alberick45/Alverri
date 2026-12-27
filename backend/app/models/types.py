from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


class LessonInput(BaseModel):
    topic: str = Field(min_length=1)
    level: str = "beginner"
    notes: list[str] = Field(default_factory=list)


class LessonOutput(BaseModel):
    title: str
    explanation: str
    steps: list[str]
    sources: list[str] = Field(default_factory=list)


class QuizQuestionInput(BaseModel):
    topic: str = Field(min_length=1)
    level: str = "beginner"
    notes: list[str] = Field(default_factory=list)


class QuizQuestionOutput(BaseModel):
    question: str
    choices: list[str]
    answer_index: int
    why: str
    sources: list[str] = Field(default_factory=list)


class PingInput(BaseModel):
    message: str = "ping"


class PingOutput(BaseModel):
    ok: bool
    provider: str
    echo: str


TASK_SCHEMAS: dict[str, dict[str, Any]] = {
    "lesson": {"input": LessonInput, "output": LessonOutput},
    "quiz_question": {"input": QuizQuestionInput, "output": QuizQuestionOutput},
    "ping": {"input": PingInput, "output": PingOutput},
}

TaskName = Literal["lesson", "quiz_question", "ping"]
