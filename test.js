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
