"""Reference HTTP API. Run from the repository root with python3 -m legacy.server."""

import argparse
import json
import logging
import multiprocessing
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .solver import InputError, solve

STATIC = Path(__file__).resolve().parent.parent / "web"


def calculate(data, preview, connection):
    try:
        connection.send((200, solve(data, preview=preview)))
    except (InputError, RecursionError) as error:
        connection.send((422, {"error": str(error) if isinstance(error, InputError) else "The expression is nested too deeply."}))
    except Exception:
        logging.exception("Symbolic calculation failed")
        connection.send((500, {"error": "The calculation failed. Simplify the expression and try again."}))
    finally:
        connection.close()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC), **kwargs)

    def do_POST(self):
        if self.path not in ("/api/preview", "/api/solve"):
            self.send_error(404)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 8192:
                raise InputError("The request is empty or too large.")
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict) or any(not isinstance(v, str) for v in data.values()):
                raise InputError("All input fields must be text.")
            context = multiprocessing.get_context("spawn")
            receiver, sender = context.Pipe(duplex=False)
            process = context.Process(target=calculate, args=(data, self.path.endswith("preview"), sender))
            process.start()
            sender.close()
            try:
                if receiver.poll(8):
                    status, result = receiver.recv()
                    self.reply(status, result)
                else:
                    self.reply(422, {"error": "The calculation exceeded 8 seconds. Simplify the expression or parameters and try again."})
            finally:
                receiver.close()
                process.join(timeout=0.2)
                if process.is_alive():
                    process.terminate()
                    process.join()
        except (InputError, RecursionError) as error:
            self.reply(422, {"error": str(error) if isinstance(error, InputError) else "The expression is nested too deeply."})
        except (ValueError, TypeError, json.JSONDecodeError):
            self.reply(400, {"error": "The request format is invalid. Check the input."})
        except Exception:
            logging.exception("Request failed")
            self.reply(500, {"error": "The calculation failed. Simplify the expression and try again."})

    def reply(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"SemiZero: http://127.0.0.1:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
