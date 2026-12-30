"""Run by Windows Task Scheduler at your reminder times: show the notification, then exit."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

if __name__ == "__main__":
    from app.reminders import service

    service.notify(int(sys.argv[1]) if len(sys.argv) > 1 else None)
