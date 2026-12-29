from __future__ import annotations

import subprocess
import sys
from pathlib import Path


def pick_folder() -> str | None:
    """Open a native folder picker on the local machine and return the chosen path."""
    if sys.platform.startswith("win"):
        cmd = [
            "powershell",
            "-NoProfile",
            "-STA",
            "-Command",
            (
                "Add-Type -AssemblyName System.Windows.Forms; "
                "$d = New-Object System.Windows.Forms.FolderBrowserDialog; "
                "$d.Description = 'Select a notes folder for Alverri'; "
                "$d.ShowNewFolderButton = $false; "
                "$result = $d.ShowDialog(); "
                "if ($result -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.SelectedPath }"
            ),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        path = (proc.stdout or "").strip()
        return path or None

    # macOS fallback
    if sys.platform == "darwin":
        proc = subprocess.run(
            ["osascript", "-e", 'POSIX path of (choose folder with prompt "Select a notes folder for Alverri")'],
            capture_output=True,
            text=True,
        )
        path = (proc.stdout or "").strip()
        return path or None

    # Linux/other: try zenity/kdialog
    for cmd in (["zenity", "--file-selection", "--directory", "--title=Select a notes folder for Alverri"], ["kdialog", "--getexistingdirectory"]):
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True)
        except Exception:
            continue
        if proc.returncode == 0:
            path = (proc.stdout or "").strip()
            return path or None
    return None


def pick_file(pattern: str = "Zip files (*.zip)|*.zip") -> str | None:
    """Native file picker on Windows; elsewhere the user pastes the path."""
    if not sys.platform.startswith("win"):
        return None
    script = ("Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; "
              f"$d.Filter = '{pattern}'; "
              "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.FileName }")
    proc = subprocess.run(["powershell", "-NoProfile", "-STA", "-Command", script], capture_output=True, text=True)
    return (proc.stdout or "").strip() or None
