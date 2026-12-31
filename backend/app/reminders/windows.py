"""The Windows side: scheduled tasks, the notification and the desktop shortcut.

Everything is set up for the current user only, so no administrator rights are needed.
Text reaches PowerShell through environment variables, never as part of a command.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from .. import db
from ..db import MAIN
from .config import load

ROOT = Path(__file__).resolve().parents[3]
_FILES = ROOT / "scripts" / "windows"


def supported() -> bool:
    return sys.platform == "win32"


def _run(ps1: str, **values: str) -> str:
    env = {**os.environ, **{f"ALV_{key.upper()}": value for key, value in values.items()}}
    done = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(_FILES / ps1)],
        env=env, capture_output=True, text=True, errors="replace", timeout=60,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if done.returncode:
        lines = (done.stderr or done.stdout).strip().splitlines()
        raise RuntimeError(lines[0] if lines else "Windows refused the request")
    return done.stdout.strip()


def register_links() -> None:
    """Give notifications a name and icon, and make clicking one start Alverri."""
    import winreg

    cfg = load()

    def put(key: str, name: str, value: str) -> None:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\{key}") as handle:
            winreg.SetValueEx(handle, name, 0, winreg.REG_SZ, value)

    app = rf"AppUserModelId\{cfg['app_id']}"
    put(app, "DisplayName", "Alverri")
    put(app, "IconUri", str(_FILES / "alverri.png"))
    protocol = cfg["protocol"]
    put(protocol, "", "URL:Alverri")
    put(protocol, "URL Protocol", "")
    cmd = os.environ.get("ComSpec", r"C:\Windows\System32\cmd.exe")
    # the link's text is deliberately not passed on: whatever opens it, only start.bat runs
    put(rf"{protocol}\shell\open\command", "", f'"{cmd}" /c ""{ROOT / "start.bat"}""')


def _task(reminder_id: int) -> tuple[str, str]:
    """Task name and what notify.py is given: each profile's reminders are its own."""
    who = db.profile.get()
    if who == MAIN:
        return f"Reminder {reminder_id}", str(reminder_id)
    return f"Reminder {who}-{reminder_id}", f"{reminder_id} {who}"


def schedule(reminder_id: int, time: str, days: list[str]) -> None:
    register_links()
    _run(
        "schedule.ps1", folder=load()["task_folder"], name=_task(reminder_id)[0], time=time, days=",".join(days),
        python=str(Path(sys.executable).with_name("pythonw.exe")), script=str(ROOT / "scripts" / "notify.py"),
        argument=_task(reminder_id)[1], root=str(ROOT),
    )


def unschedule(reminder_id: int) -> None:
    _run("unschedule.ps1", folder=load()["task_folder"], name=_task(reminder_id)[0])


def toast(title: str, body: str) -> None:
    register_links()
    cfg = load()
    _run("toast.ps1", title=title, body=body, app_id=cfg["app_id"], link=f"{cfg['protocol']}:open")


def make_shortcut() -> str:
    return _run("shortcut.ps1", target=str(ROOT / "start.bat"), root=str(ROOT), icon=str(_FILES / "alverri.ico"))
