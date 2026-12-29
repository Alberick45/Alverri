"""LaTeX and BibTeX from saved data only. Nothing here fills in a missing field."""
from __future__ import annotations

import re
import shutil
from typing import Any

_SPECIAL = {"\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$", "#": r"\#", "_": r"\_",
            "{": r"\{", "}": r"\}", "~": r"\textasciitilde{}", "^": r"\textasciicircum{}"}


def escape(text: str) -> str:
    return "".join(_SPECIAL.get(ch, ch) for ch in text)


def cite_key(source: dict[str, Any]) -> str:
    author = re.sub(r"[^A-Za-z]", "", (source["authors"].split(";")[0].split(",")[0].split() or ["source"])[-1]).lower() or "source"
    return f"{author}{re.sub(r'[^0-9]', '', source['year'])}-{source['id']}"


def to_bib(board: dict[str, Any]) -> str:
    entries = []
    for s in board["sources"]:
        fields = [("title", escape(s["title"])), ("author", escape(" and ".join(a.strip() for a in s["authors"].split(";") if a.strip()))),
                  ("year", escape(s["year"])), ("journal", escape(s["venue"])), ("doi", s["doi"]), ("url", s["url"])]
        lines = ",\n".join(f"  {name} = {{{value}}}" for name, value in fields if value)
        entries.append(f"@{'article' if s['venue'] else 'misc'}{{{cite_key(s)},\n{lines}\n}}")
    return "\n\n".join(entries) + ("\n" if entries else "")


def to_tex(board: dict[str, Any]) -> str:
    keys = {s["id"]: cite_key(s) for s in board["sources"]}
    out = [r"\documentclass{article}", r"\usepackage[utf8]{inputenc}", r"\usepackage{url}",
           r"\title{" + escape(board["title"]) + "}", r"\begin{document}", r"\maketitle"]
    if board["question"]:
        out += [r"\section{Question}", escape(board["question"])]
    if board["findings"]:
        out += [r"\section{Findings}", r"\begin{itemize}"]
        out += [r"\item " + escape(f["text"]) + (rf" \cite{{{keys[f['source_id']]}}}" if f["source_id"] in keys else "") for f in board["findings"]]
        out.append(r"\end{itemize}")
    if board["draft"]:
        out += [r"\section{Draft}", escape(board["draft"])]
    if board["sources"]:
        out += [r"\nocite{*}", r"\bibliographystyle{plain}", r"\bibliography{research}"]
    out.append(r"\end{document}")
    return "\n".join(out) + "\n"


def latex_installed() -> bool:
    return any(shutil.which(name) for name in ("pdflatex", "latexmk", "tectonic"))
