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

  const api = { parseHistory, segments, program, analyze, years, GENRES };
  if (typeof module !== "undefined") module.exports = api;
  else root.Wrapped = api;
})(this);
