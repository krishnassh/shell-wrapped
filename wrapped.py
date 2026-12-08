#!/usr/bin/env python3
"""Open Scrollback in your browser with your history already loaded."""
import argparse
import base64
import getpass
import json
import os
import platform
import re
import secrets
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

APP = Path(__file__).resolve().parent
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css"),
    "/analyze.js": ("analyze.js", "text/javascript"),
    "/scenes.js": ("scenes.js", "text/javascript"),
    "/app.js": ("app.js", "text/javascript"),
    "/share.js": ("share.js", "text/javascript"),
    "/pile.js": ("pile.js", "text/javascript"),
    "/fonts/bricolage.woff2": ("fonts/bricolage.woff2", "font/woff2"),
    "/fonts/martian.woff2": ("fonts/martian.woff2", "font/woff2"),
}
RC_FILES = [
    ".zshrc", ".zsh_aliases", ".bashrc", ".bash_profile", ".bash_aliases",
    ".aliases", ".config/fish/config.fish", ".config/zsh/.zshrc",
]


def find_histories(home=None):
    """Return every known, non-empty history file."""
    home = home or Path.home()
    ps = "PSReadLine/ConsoleHost_history.txt"
    paths = [
        os.environ.get("HISTFILE"),
        home / ".zsh_history",
        home / ".zhistory",
        home / ".histfile",
        home / ".config/zsh/.zsh_history",
        home / ".bash_history",
        home / ".history",
        home / ".local/share/fish/fish_history",
        home / ".config/nushell/history.txt",
        home / ".local/share/powershell" / ps,
    ]
    if os.environ.get("APPDATA"):
        paths.append(Path(os.environ["APPDATA"]) / "Microsoft/Windows/PowerShell" / ps)
        paths.append(Path(os.environ["APPDATA"]) / "nushell/history.txt")
    found = {}
    for p in paths:
        if p and Path(p).is_file() and Path(p).stat().st_size:
            found.setdefault(Path(p).resolve(), Path(p))
    return list(found.values())


def find_aliases(home=None):
    """Map alias name to the program it runs. Rc files are read, never executed.

    Only the program name is kept, so nothing else in an alias leaves this process.
    """
    home = home or Path.home()
    pattern = re.compile(
        r"""^\s*(?:alias|abbr(?:\s+(?:-a|--add))?)\s+(?:-g\s+)?([\w.-]+)(?:=|\s+)["']?"""
        r"""(?:(?:sudo|command|env)\s+)?([A-Za-z][\w.+-]*)""",
        re.MULTILINE,
    )
    aliases = {}
    for name in RC_FILES:
        try:
            text = (home / name).read_text(errors="replace")
        except OSError:
            continue
        aliases.update(pattern.findall(text))
    return aliases


def who():
    """First name from the account if it has one, else the login name."""
    name = ""
    try:
        import pwd  # not available on Windows

        name = pwd.getpwuid(os.getuid()).pw_gecos.split(",")[0].strip()
    except (ImportError, KeyError):
        pass
    try:
        name = name.split()[0] if name else getpass.getuser()
    except (KeyError, OSError):
        name = ""
    return {"name": name, "host": platform.node()}


def payload(histories):
    files = [{"name": p.name, "data": base64.b64encode(p.read_bytes()).decode()} for p in histories]
    return json.dumps({"files": files, "aliases": find_aliases(), "user": who()}).encode()


def make_server(histories, token, port=0):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            url = urlsplit(self.path)
            if url.path == "/history":
                given = parse_qs(url.query).get("token", [""])[0]
                if not secrets.compare_digest(given.encode(), token.encode()):
                    return self.send_error(403)
                body, kind = payload(histories), "application/json"
            elif url.path in STATIC:
                name, kind = STATIC[url.path]
                body = (APP / name).read_bytes()
            else:
                return self.send_error(404)
            self.send_response(200)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    # Loopback only: the history must not be reachable from the network.
    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("history", nargs="*", type=Path, help="history files (default: all that are found)")
    parser.add_argument("--no-open", action="store_true", help="print the URL without opening a browser")
    args = parser.parse_args()

    histories = args.history or find_histories()
    if not histories or not all(p.is_file() for p in histories):
        sys.exit("No history file found. Pass one: python3 wrapped.py path/to/history")

    token = secrets.token_urlsafe(16)
    server = make_server(histories, token)
    url = f"http://127.0.0.1:{server.server_address[1]}/?token={token}"
    print("Reading " + ", ".join(map(str, histories)))
    print(f"Open {url}\nPress Ctrl+C to quit.", flush=True)
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
