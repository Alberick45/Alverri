"""Make alverri.zip for a GitHub release: the app with its screens already built, so users need only Python.

Only the folders listed here go in, so your database, .env and notes can never be included.
"""
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FOLDERS = ("backend/app", "config", "frontend/dist", "scripts", "docs")
FILES = ("backend/requirements.txt", "setup.bat", "start.bat", "README.md", ".env.example")


def main() -> None:
    if not (ROOT / "frontend/dist/index.html").is_file():
        raise SystemExit("Build the screens first: cd frontend, then npm run build")
    files = [ROOT / name for name in FILES]
    for folder in FOLDERS:
        files += [p for p in (ROOT / folder).rglob("*") if p.is_file() and "__pycache__" not in p.parts]
    target = ROOT / "alverri.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        for path in sorted(files):
            z.write(path, Path("alverri") / path.relative_to(ROOT))
    print(f"Made {target} with {len(files)} files")


if __name__ == "__main__":
    main()
