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

  const CATEGORIES = {
    "Version control": "git gh glab lazygit tig hg svn jj",
    "Navigation": "cd ls ll la l z zi tree pwd exa eza lsd pushd popd ranger yazi lf nnn dir Set-Location Get-ChildItem sl gci",
    "Editing": "vim nvim vi nano emacs code cursor hx micro subl zed notepad kak",
    "Packages": "apt apt-get pacman yay paru dnf yum zypper apk brew port xbps-install xbps-query xbps-remove pip pip3 pipx npm pnpm yarn bun npx bunx uv gem composer flatpak snap nix winget choco scoop Install-Module",
    "Building & running": "make cmake ninja meson cargo go rustc gcc g++ clang python python3 py node deno java javac mvn gradle dotnet ruby php swift flutter ./script xbps-src",
    "Files": "cp mv rm mkdir rmdir touch cat less more head tail bat chmod chown ln tar unzip zip 7z find fd du df stat file open xdg-open Copy-Item Move-Item Remove-Item New-Item Get-Content",
    "Search & text": "grep rg ag sed awk jq yq sort uniq wc cut tr fzf xargs diff Select-String findstr",
    "Network": "curl wget ssh scp sftp rsync ping nmap dig nc ip ifconfig netstat ss traceroute mosh Invoke-WebRequest iwr",
    "Containers & cloud": "docker podman docker-compose kubectl k9s helm terraform ansible aws gcloud az vercel wrangler fly flyctl heroku",
    "System": "systemctl sv service ps top htop btop kill pkill killall mount umount journalctl dmesg reboot shutdown poweroff lsblk free uname lsof crontab Get-Process Stop-Process",
    "AI tools": "claude codex aider ollama gemini opencode llm",
    "Shell housekeeping": "clear cls exit logout history alias unalias export source echo printf man which type set unset fg bg jobs . reset Clear-Host",
  };
  const OTHER = "Everything else";
  const CATEGORY_OF = new Map();
  for (const [cat, names] of Object.entries(CATEGORIES)) for (const n of names.split(" ")) CATEGORY_OF.set(n, cat);
  const GENRES = [...Object.keys(CATEGORIES), OTHER];
  // Aliases so common that they are safe to assume when no rc file says otherwise.
  const USUAL_ALIASES = { g: "git", v: "vim", nv: "nvim", k: "kubectl", tf: "terraform", lg: "lazygit", cl: "clear" };

  // Name, blurb, and the share of commands a typical user spends in that genre.
  const PERSONAS = {
    "Version control": ["The Archivist", "Nothing happens unless it is committed.", 0.15],
    "Navigation": ["The Cartographer", "You look around before you touch anything.", 0.3],
    "Editing": ["The Wordsmith", "You live in the editor and visit the shell.", 0.08],
    "Packages": ["The Collector", "There is always one more thing to install.", 0.05],
    "Building & running": ["The Machinist", "Build it, run it, glare at it, repeat.", 0.08],
    "Files": ["The Curator", "Everything has a place. You keep moving it there.", 0.12],
    "Search & text": ["The Detective", "Somewhere in there is the line you want.", 0.05],
    "Network": ["The Operator", "Your machine is a doorway to other machines.", 0.04],
    "Containers & cloud": ["The Harbourmaster", "It works in your container.", 0.04],
    "System": ["The Mechanic", "The hood is permanently open.", 0.05],
    "AI tools": ["The Conductor", "Why type commands when you can ask for them?", 0.04],
  };

  const SUBCOMMAND_TOOLS = new Set(["git", "gh", "docker", "podman", "kubectl", "npm", "pnpm", "yarn", "bun", "cargo", "go", "systemctl", "apt", "brew", "pip", "uv", "vercel", "terraform"]);

  // True if a is one edit (insert, delete, swap of neighbours) away from b.
  // Substitutions are ignored: too many real commands differ by one letter.
  function isTypo(a, b) {
    if (a.length === b.length) {
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
    }
    const [s, l] = a.length < b.length ? [a, b] : [b, a];
    if (l.length - s.length !== 1) return false;
    let i = 0;
    while (i < s.length && s[i] === l[i]) i++;
    return s.slice(i) === l.slice(i + 1);
  }

  const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  const top = (map, n) => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);

  function years(entries) {
    const set = new Set();
    for (const e of entries) if (e.time) set.add(new Date(e.time * 1000).getFullYear());
    return [...set].sort((a, b) => b - a);
  }

  // year: number to restrict to, or null for everything.
  // Repeated lines worth an alias. Only lowercase words and flags qualify, so
  // paths, URLs, quoted text and secrets can never be suggested.
  function aliasIdeas(lines, taken) {
    const safe = /^[a-z][a-z0-9-]*( (-{1,2}[A-Za-z][A-Za-z-]{0,20}|[a-z][a-z-]{0,15}))+$/;
    const ideas = [];
    const used = new Set(taken);
    const worth = [...lines].filter(([l, c]) => c >= 5 && l.length >= 8 && safe.test(l) && CATEGORY_OF.has(l.replace(/^sudo /, "").split(" ")[0]));
    worth.sort((a, b) => b[1] * b[0].length - a[1] * a[0].length);
    for (const [line, count] of worth) {
      const initials = line.split(" ").map((w) => w.replace(/^-+/, "")[0]).join("").toLowerCase();
      let name = initials, n = 2;
      while (used.has(name) || CATEGORY_OF.has(name)) name = initials + n++;
      used.add(name);
      ideas.push({ name, line, count, saved: (line.length - name.length) * count });
      if (ideas.length === 4) break;
    }
    return ideas;
  }

  function analyze(entries, year = null, aliases = {}) {
    if (year !== null) entries = entries.filter((e) => e.time && new Date(e.time * 1000).getFullYear() === year);
    const commands = new Map(), subs = new Map(), cats = new Map(), dirs = new Map(), lines = new Map(), days = new Map();
    const hours = new Array(24).fill(0), months = new Array(12).fill(0), weekdays = new Array(7).fill(0);
    let invocations = 0, sudo = 0, pipes = 0, longestPipe = 1, longest = 0, keys = 0, timed = 0;
    const known = { ...USUAL_ALIASES, ...aliases };
    const resolve = (name) => (Object.hasOwn(known, name) ? known[name] : name);
    const genreOf = (name) => CATEGORY_OF.get(name) || CATEGORY_OF.get(resolve(name)) || OTHER;
    const firsts = []; // the first program of each line, in order
    const stamps = []; // and when each of those ran, if known
    const habits = { goodbyes: 0, wipes: 0, rmrf: 0, sudoBang: 0, backtracks: 0, help: 0, lazyCommits: 0 };
    // Only these exact commit messages are ever counted or shown.
    const LAZY = new Set([".", "wip", "fix", "fixes", "fixed", "update", "updates", "changes", "stuff", "test", "asdf", "init"]);
    let previous = null, inRow = 0, rerun = null;

    for (const { cmd, time, ps } of entries) {
      keys += cmd.length;
      longest = Math.max(longest, cmd.length);
      const line = cmd.trim();
      bump(lines, line);
      inRow = line === previous ? inRow + 1 : 1;
      previous = line;
      if (line === "sudo !!") habits.sudoBang++;
      if (/^(cd )?\.\.(\/\.\.)*\/?$/.test(line)) habits.backtracks++;
      const parsed = segments(cmd, ps);
      let first = null;
      pipes += parsed.pipes;
      longestPipe = Math.max(longestPipe, parsed.pipes + 1);
      for (const words of parsed.segs) {
        const p = program(words);
        if (!p) continue;
        invocations++;
        if (p.sudo) sudo++;
        first ??= p.name;
        bump(commands, p.name);
        if (genreOf(p.name) !== OTHER) bump(cats, genreOf(p.name));
        const tool = resolve(p.name);
        if (tool === "exit" || tool === "logout") habits.goodbyes++;
        if (tool === "clear" || tool === "cls" || tool === "Clear-Host") habits.wipes++;
        if (tool === "man" || p.args.includes("--help")) habits.help++;
        const flags = p.args.filter((a) => /^-[A-Za-z]+$/.test(a)).join("");
        if (tool === "rm" && /r/i.test(flags) && flags.includes("f")) habits.rmrf++;
        const m = p.args.findIndex((a) => /^-[a-z]*m$/.test(a));
        if (tool === "git" && p.args[0] === "commit" && m > 0 && LAZY.has((p.args[m + 1] || "").toLowerCase())) habits.lazyCommits++;
        if (inRow >= 4 && p.name === first && inRow > (rerun?.times || 0)) rerun = { name: p.name, times: inRow };
        // Only plain words, so arguments such as URLs or secrets never show.
        if (SUBCOMMAND_TOOLS.has(tool) && /^[a-z][a-z-]{0,19}$/.test(p.args[0] || "")) {
          if (!subs.has(tool)) subs.set(tool, new Map());
          bump(subs.get(tool), p.args[0]);
        }
        if (["cd", "Set-Location", "sl"].includes(p.name) && p.args[0] && !/^(-|\.\.?(\/\.\.)*\/?|~\/?|\/)$/.test(p.args[0])) {
          bump(dirs, p.args[0].replace(/(?!^)\/+$/, ""));
        }
      }
      if (first) { firsts.push(first); stamps.push(time); }
      if (time) {
        const d = new Date(time * 1000);
        timed++;
        hours[d.getHours()]++;
        months[d.getMonth()]++;
        weekdays[d.getDay()]++;
        bump(days, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
      }
    }

    const popular = top(commands, 15).filter(([n, c]) => n.length >= 3 && c >= 10);
    const typos = [];
    for (const [name, count] of commands) {
      if (CATEGORY_OF.has(name) || Object.hasOwn(known, name) || name.length < 2) continue;
      const meant = popular.find(([n, c]) => count <= c / 10 && isTypo(name, n));
      if (meant) typos.push([name, count, meant[0]]);
    }
    typos.sort((a, b) => b[1] - a[1]);

    let streak = 0, run = 0, prev = null;
    for (const day of [...days.keys()].sort()) {
      const t = Date.parse(day);
      run = prev !== null && t - prev === 86400000 ? run + 1 : 1;
      streak = Math.max(streak, run);
      prev = t;
    }

    // Persona: the genre you lean into most compared with a typical user.
    const all = [...cats.values()].reduce((a, b) => a + b, 0);
    const [lean] = [...cats].filter(([c]) => PERSONAS[c])
      .map(([c, n]) => [c, n / all / PERSONAS[c][2]]).sort((a, b) => b[1] - a[1]);
    const [persona, tagline] = lean ? PERSONAS[lean[0]] : ["The Enigma", "Your commands defy classification."];

    const ranked = top(commands, commands.size);
    const toolSubs = ranked.map(([n]) => resolve(n)).find((n) => subs.has(n));

    // What follows what, among the most used commands.
    const nodes = ranked.slice(0, 8).map(([n]) => n);
    const links = new Map();
    for (let i = 1; i < firsts.length; i++) {
      const a = nodes.indexOf(firsts[i - 1]), b = nodes.indexOf(firsts[i]);
      if (a >= 0 && b >= 0 && a !== b) bump(links, `${a} ${b}`);
    }
    const flow = top(links, 14).map(([k, n]) => [...k.split(" ").map(Number), n]);
    let habit = null;
    if (flow.length) {
      const [a, b, n] = flow[0];
      habit = { from: nodes[a], to: nodes[b], share: Math.round((n / commands.get(nodes[a])) * 100), count: n };
    }

    const stripes = Math.min(firsts.length, 360);
    const tape = Array.from({ length: stripes }, (_, i) => GENRES.indexOf(genreOf(firsts[Math.floor((i * firsts.length) / stripes)])));

    // The reel: what set each month apart, or, without dates, each quarter of the history.
    const dated = stamps.filter(Boolean).length > firsts.length / 2;
    const periods = new Map();
    firsts.forEach((name, i) => {
      if (dated && !stamps[i]) return;
      const d = dated && new Date(stamps[i] * 1000);
      const key = dated ? d.getFullYear() * 12 + d.getMonth() : Math.floor((i * 4) / firsts.length);
      if (!periods.has(key)) periods.set(key, new Map());
      bump(periods.get(key), name);
    });
    const overall = new Map();
    for (const name of firsts) bump(overall, name);
    const boring = new Set(["Shell housekeeping", "Navigation"]);
    const reel = [...periods].sort((a, b) => a[0] - b[0]).slice(-12).flatMap(([key, counts]) => {
      const size = [...counts.values()].reduce((a, b) => a + b, 0);
      if (size < 10) return [];
      // how far above its usual share a command was in this period
      const lift = ([name, n]) => n - (size * overall.get(name)) / firsts.length;
      const pool = [...counts].filter(([name, n]) => n >= 3 && !boring.has(genreOf(name)));
      const [pick] = (pool.length ? pool : [...counts]).sort((a, b) => lift(b) - lift(a) || b[1] - a[1]);
      return [{ key: dated ? key % 12 : key, name: pick[0], count: pick[1] }];
    });

    const genres = new Map();
    for (const [n, c] of commands) genres.set(genreOf(n), (genres.get(genreOf(n)) || 0) + c);

    return {
      total: entries.length,
      habits: { ...habits, rerun },
      firstCommand: firsts[0] || null,
      since: entries.reduce((min, e) => (e.time && (!min || e.time < min) ? e.time : min), null),
      invocations,
      unique: commands.size,
      keys,
      top: ranked.slice(0, 10),
      bubbles: ranked.slice(0, 70).map(([n, c]) => [n, c, GENRES.indexOf(genreOf(n))]),
      genres: top(genres, GENRES.length),
      categories: top(cats, 5),
      flow: { nodes, links: flow, habit },
      tape,
      dated,
      reel,
      span: dated ? stamps.reduce(([lo, hi], t) => (t ? [Math.min(lo, t), Math.max(hi, t)] : [lo, hi]), [Infinity, 0]) : null,
      tool: toolSubs ? { name: toolSubs, subs: top(subs.get(toolSubs), 5) } : null,
      dirs: top(dirs, 5),
      repeated: lines.size ? Math.floor((1 - lines.size / entries.length) * 100) : 0,
      sudo, pipes, longestPipe, longest,
      typos: typos.slice(0, 5),
      ideas: aliasIdeas(lines, [...commands.keys(), ...Object.keys(known)]),
      time: timed ? { hours, months, weekdays, days: [...days], busiest: top(days, 1)[0], activeDays: days.size, streak } : null,
      persona, tagline,
    };
  }

  const api = { parseHistory, segments, program, analyze, years, GENRES };
  if (typeof module !== "undefined") module.exports = api;
  else root.Wrapped = api;
})(this);
