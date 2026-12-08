// Parsing and statistics. Pure functions, runs in the browser and in Node.
(function (root) {
  "use strict";

  // zsh "metafies" some bytes: 0x83 followed by (byte ^ 0x20).
  function decode(bytes) {
    const out = new Uint8Array(bytes.length);
    let n = 0;
    for (let i = 0; i < bytes.length; i++) {
      out[n++] = bytes[i] === 0x83 && i + 1 < bytes.length ? bytes[++i] ^ 0x20 : bytes[i];
    }
    return new TextDecoder().decode(out.subarray(0, n));
  }

  // Returns [{cmd, time}] where time is epoch seconds or null.
  function parseHistory(input, filename = "") {
    let text = input;
    if (typeof input !== "string") {
      const raw = new TextDecoder().decode(input);
      // Only unmetafy zsh files: fish and bash store plain UTF-8.
      const plain = raw.startsWith("- cmd: ") || !raw.includes("�");
      text = plain ? raw : decode(input);
    }
    const lines = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
    const ps = /ConsoleHost_history|\.ps1_history/i.test(filename);
    const entries = [];

    if (lines[0].startsWith("- cmd: ")) {
      for (const line of lines) {
        if (line.startsWith("- cmd: ")) {
          const cmd = line.slice(7).replace(/\\(\\|n)/g, (_, c) => (c === "n" ? "\n" : "\\"));
          entries.push({ cmd, time: null });
        } else if (line.startsWith("  when: ") && entries.length) {
          entries[entries.length - 1].time = Number(line.slice(8)) || null;
        }
      }
      return entries;
    }

    let bashTime = null;
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      const stamp = /^#\+?(\d{9,11})$/.exec(line);
      if (stamp) { bashTime = Number(stamp[1]); continue; }
      let time = bashTime;
      bashTime = null;
      const ext = /^: *(\d+):\d+;/.exec(line);
      if (ext) { time = Number(ext[1]); line = line.slice(ext[0].length); }
      const more = ps ? "`" : "\\";
      while (line.endsWith(more) && i + 1 < lines.length) {
        line = line.slice(0, -1) + "\n" + lines[++i];
      }
      if (line.trim()) entries.push(ps ? { cmd: line, time, ps } : { cmd: line, time });
    }
    return entries;
  }

  // Split a command line into simple commands, respecting quotes.
  function segments(cmd, ps = false) {
    const segs = [];
    let words = [], word = "", quote = null, pipes = 0, heredoc = null;
    const endWord = () => { if (word) words.push(word); word = ""; };
    const endSeg = () => { endWord(); if (words.length) segs.push(words); words = []; };
    for (let i = 0; i < cmd.length; i++) {
      const c = cmd[i];
      if (quote) {
        if (c === quote) quote = null;
        else if (c === "\\" && quote === '"' && !ps) word += cmd[++i] || "";
        else word += c;
      } else if (c === "'" || c === '"') quote = c;
      else if (c === "\\" && !ps) word += cmd[++i] || "";
      else if (c === "#" && !word) {
        while (i + 1 < cmd.length && cmd[i + 1] !== "\n") i++;
      } else if (c === "<" && cmd[i + 1] === "<" && cmd[i + 2] !== "<") {
        const m = /^<<-?\s*['"]?([A-Za-z_]\w*)['"]?/.exec(cmd.slice(i));
        if (m) { heredoc = m[1]; i += m[0].length - 1; } else word += c;
      } else if (c === "\n") {
        endSeg();
        if (heredoc) { // skip the heredoc body
          const rest = cmd.slice(i + 1).split("\n");
          const end = rest.findIndex((l) => l.trim() === heredoc);
          if (end < 0) break;
          i += rest.slice(0, end + 1).join("\n").length;
          heredoc = null;
        }
      } else if (c === ";") endSeg();
      else if (c === "|") {
        if (cmd[i + 1] === "|") i++; else pipes++;
        endSeg();
      } else if (c === "&") {
        if (cmd[i - 1] === ">" || cmd[i - 1] === "<" || cmd[i + 1] === ">") word += c;
        else { if (cmd[i + 1] === "&") i++; endSeg(); }
      } else if (c === " " || c === "\t") endWord();
      else word += c;
    }
    endSeg();
    return { segs, pipes };
  }

  const WRAPPERS = new Set(["sudo", "doas", "time", "nohup", "env", "command", "exec", "nice", "then", "do", "else", "if", "while", "until", "!", "{", "(", "builtin", "noglob"]);
  const KEYWORDS = new Set(["for", "done", "fi", "esac", "case", "}", ")", "in", "select", "function", "[["]);
  const SUDO_ARG_FLAGS = new Set(["-u", "-g", "-C", "-h", "-p"]);

  // Strip wrappers and assignments; return {name, args, sudo} or null.
  function program(words) {
    let sudo = false, wrapped = false, i = 0;
    for (; i < words.length; i++) {
      const w = words[i];
      if (/^[A-Za-z_]\w*\+?=/.test(w)) continue;
      if (WRAPPERS.has(w)) { if (w === "sudo" || w === "doas") sudo = true; wrapped = true; continue; }
      if (wrapped && w.startsWith("-")) { if (SUDO_ARG_FLAGS.has(w)) i++; continue; }
      break;
    }
    let name = words[i];
    if (!name) return sudo ? { name: "sudo", args: [], sudo } : null;
    if (KEYWORDS.has(name)) return null;
    if (/^\.[\/\\]/.test(name)) name = "./script";
    else name = name.split(/[\/\\]/).pop().replace(/\.exe$/i, "");
    if (!/^[A-Za-z0-9_.+\[:-]{1,30}$/.test(name)) return null;
    return { name, args: words.slice(i + 1), sudo };
  }

  const api = { parseHistory, segments, program, analyze, years, GENRES };
  if (typeof module !== "undefined") module.exports = api;
  else root.Wrapped = api;
})(this);
