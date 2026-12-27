from __future__ import annotations

from pathlib import Path

LESSON_PROMPT = (Path(__file__).with_name("lesson.txt")).read_text(encoding="utf-8") if (Path(__file__).with_name("lesson.txt")).exists() else ""
QUIZ_PROMPT = (Path(__file__).with_name("quiz_question.txt")).read_text(encoding="utf-8") if (Path(__file__).with_name("quiz_question.txt")).exists() else ""
