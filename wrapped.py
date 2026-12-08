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

