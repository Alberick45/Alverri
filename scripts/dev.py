import subprocess
import sys
import os
import signal
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"


def main() -> int:
    env = os.environ.copy()
    py = sys.executable
    npm = "npm.cmd" if os.name == "nt" else "npm"

    backend_cmd = [py, "-m", "uvicorn", "app.main:app", "--reload", "--host", "127.0.0.1", "--port", "8000"]
    frontend_cmd = [npm, "run", "dev"]

    print("Starting Alverri...")
    print(f"  backend:  http://127.0.0.1:8000  (cwd: {BACKEND})")
    print(f"  frontend: http://127.0.0.1:5173  (cwd: {FRONTEND})")
    print("Press Ctrl+C to stop both.\n")

    procs = []
    try:
        procs.append(subprocess.Popen(backend_cmd, cwd=str(BACKEND), env=env))
        procs.append(subprocess.Popen(frontend_cmd, cwd=str(FRONTEND), env=env, shell=(os.name == "nt")))

        # wait for either to exit
        while True:
            for p in procs:
                code = p.poll()
                if code is not None:
                    raise SystemExit(code)
            try:
                procs[0].wait(timeout=0.5)
            except subprocess.TimeoutExpired:
                pass
    except KeyboardInterrupt:
        print("\nStopping...")
    finally:
        for p in procs:
            if p.poll() is None:
                try:
                    if os.name == "nt":
                        p.send_signal(signal.CTRL_BREAK_EVENT)
                    else:
                        p.terminate()
                except Exception:
                    pass
        for p in procs:
            try:
                p.wait(timeout=5)
            except Exception:
                try:
                    p.kill()
                except Exception:
                    pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
