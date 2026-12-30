"""Run Alverri for everyday use: one local server, then open it in your browser."""
import json
import socket
import sys
import threading
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))


def is_alverri(address: str) -> bool:
    try:
        with urllib.request.urlopen(f"{address}/api/health", timeout=3) as reply:
            return json.load(reply).get("service") == "alverri-backend"
    except (OSError, ValueError, AttributeError):
        return False


def main() -> int:
    import uvicorn

    from app.config import settings

    address = f"http://127.0.0.1:{settings.app_port}"
    with socket.socket() as probe:
        if probe.connect_ex(("127.0.0.1", settings.app_port)) == 0:
            webbrowser.open(address)
            if is_alverri(address):  # opened twice: the browser is all that is needed
                return 0
            print(f"Another program is using {address}. Close it, or set APP_PORT in .env.")
            return 1
    if not (ROOT / "frontend" / "dist" / "index.html").is_file():
        print("The app screens are not built yet. Run setup.bat first.")
        return 1
    print(f"Alverri is running at {address}\nKeep this window open. Close it to stop.")
    threading.Timer(1.5, webbrowser.open, [address]).start()
    uvicorn.run("app.main:app", host="127.0.0.1", port=settings.app_port, log_level="warning")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
