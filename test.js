const test = require("node:test");
const assert = require("node:assert");
const { parseHistory, analyze, segments, program, GENRES } = require("./analyze.js");

const names = (line) => segments(line).segs.map((w) => program(w)?.name).filter(Boolean);

test("parses zsh extended, bash timestamps, fish and multi-line", () => {
  assert.deepStrictEqual(parseHistory(": 1700000000:0;ls\n"), [{ cmd: "ls", time: 1700000000 }]);
  assert.deepStrictEqual(parseHistory("#1700000000\nls\npwd\n"), [{ cmd: "ls", time: 1700000000 }, { cmd: "pwd", time: null }]);
  assert.deepStrictEqual(parseHistory("- cmd: ls\n  when: 1700000000\n"), [{ cmd: "ls", time: 1700000000 }]);
  assert.strictEqual(parseHistory("echo a \\\nb\n").length, 1);
});

test("unmetafies zsh bytes", () => {
  // "é" is C3 A9; zsh stores A9 as 83 89.
  const bytes = new Uint8Array([101, 99, 104, 111, 32, 0xc3, 0x83, 0x89, 10]);
  assert.strictEqual(parseHistory(bytes)[0].cmd, "echo é");
});

test("finds programs behind wrappers, pipes, quotes and heredocs", () => {
  assert.deepStrictEqual(names("FOO=1 sudo -u bob /usr/bin/git log | grep 'a|b' && ls 2>&1"), ["git", "grep", "ls"]);
  assert.deepStrictEqual(names("cat <<EOF > f\nrm not-a-command\nEOF\npwd"), ["cat", "pwd"]);
  assert.deepStrictEqual(names("ls # rm -rf"), ["ls"]);
});

test("computes stats, typos and never leaks arguments as subcommands", () => {
  const lines = [...Array(20).fill("git status"), "gti status", "sudo apt update", "git https://user:secret@host", "cd src/"];
  const s = analyze(parseHistory(lines.join("\n")));
  assert.deepStrictEqual(s.top[0], ["git", 21]);
  assert.deepStrictEqual(s.tool, { name: "git", subs: [["status", 20]] });
  assert.deepStrictEqual(s.typos, [["gti", 1, "git"]]);
  assert.deepStrictEqual(s.dirs, [["src", 1]]);
  assert.strictEqual(s.sudo, 1);
  assert.strictEqual(s.time, null);
});

test("filters by year and counts streaks", () => {
  const at = (d) => `: ${Date.parse(d) / 1000}:0;ls`;
  const entries = parseHistory([at("2025-05-01T12:00"), at("2026-03-01T12:00"), at("2026-03-02T12:00")].join("\n"));
  const s = analyze(entries, 2026);
  assert.strictEqual(s.total, 2);
  assert.strictEqual(s.time.streak, 2);
});

test("handles PowerShell files: CRLF, backslash paths, backtick continuation", () => {
  const entries = parseHistory("\uFEFFcd C:\\code\\app\r\ngit log `\r\n--oneline\r\n", "ConsoleHost_history.txt");
  assert.strictEqual(entries.length, 2);
  assert.deepStrictEqual(analyze(entries).dirs, [["C:\\code\\app", 1]]);
});

test("aliases count toward their genre and subcommands", () => {
  const s = analyze(parseHistory(Array(12).fill("gs push").join("\n")), null, { gs: "git" });
  assert.strictEqual(s.categories[0][0], "Version control");
  assert.strictEqual(s.tool.name, "git");
  assert.strictEqual(GENRES[s.bubbles[0][2]], "Version control");
});

test("alias ideas never contain paths, quotes or secrets", () => {
  const lines = ["docker compose up", "curl -H 'Authorization: Bearer abc' x.io", "export TOKEN=abcdef123", "mysql -pHunter2secret"];
  const s = analyze(parseHistory(lines.flatMap((l) => Array(6).fill(l)).join("\n")));
  assert.deepStrictEqual(s.ideas.map((i) => i.line), ["docker compose up"]);
});

test("notices habits without exposing commit messages or arguments", () => {
  const lines = [...Array(5).fill("ls"), "exit", "rm -rf build", 'git commit -m "wip"', 'git commit -am "fix"', 'git commit -m "secret launch"', "sudo !!"];
  const { habits, firstCommand } = analyze(parseHistory(lines.join("\n")));
  assert.deepStrictEqual(habits.rerun, { name: "ls", times: 5 });
  assert.strictEqual(habits.lazyCommits, 2);
  assert.strictEqual(habits.rmrf, 1);
  assert.strictEqual(habits.goodbyes, 1);
  assert.strictEqual(habits.sudoBang, 1);
  assert.strictEqual(firstCommand, "ls");
});

test("builds a reel by month when dated, by chapter when not", () => {
  const at = (d, cmd) => Array(12).fill(`: ${Date.parse(d) / 1000}:0;${cmd}`);
  const dated = analyze(parseHistory([...at("2026-01-10T12:00", "cargo build"), ...at("2026-02-10T12:00", "docker ps")].join("\n")), 2026);
  assert.deepStrictEqual(dated.reel.map((r) => [r.key, r.name]), [[0, "cargo"], [1, "docker"]]);
  const undated = analyze(parseHistory([...Array(40).fill("make"), ...Array(40).fill("node x")].join("\n")));
  assert.strictEqual(undated.dated, false);
  assert.deepStrictEqual(undated.reel.map((r) => r.name), ["make", "make", "node", "node"]);
});
