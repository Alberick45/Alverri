"""Run Alverri for everyday use: one local server, then open it in your browser."""
import socket
import sys
import threading
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))


def main() -> int:
    import uvicorn

    from app.config import settings

    address = f"http://127.0.0.1:{settings.app_port}"
    with socket.socket() as probe:
        if probe.connect_ex(("127.0.0.1", settings.app_port)) == 0:
            print(f"Something is already running at {address}. Close it, or set APP_PORT in .env.")
            webbrowser.open(address)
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
