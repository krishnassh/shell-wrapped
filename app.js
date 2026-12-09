// Loading history and playing the story.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const { el } = Scenes;
  const SLIDE_MS = 8000;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let entries = [], aliases = {}, shell = "posix", shellName = "your shell", scenes = [], year = null;
  let index = 0, elapsed = 0, last = null, paused = false, jump = null;
  let isDemo = false, host = "";
  const fmt = (n) => n.toLocaleString("en-US");
  const nameField = $("name");
  const who = () => {
    const name = nameField.textContent.trim().slice(0, 30);
    return name === "stranger" || isDemo ? "" : name;
  };
  const store = {
    get: () => { try { return localStorage.getItem("name"); } catch { return null; } },
    set: (v) => { try { localStorage.setItem("name", v); } catch { /* private mode */ } },
  };

  // Size each giant headline so it fills, and never overflows, its column.
  function fit(box = $("slide")) {
    const wide = box.clientWidth / box.clientHeight >= 1.25;
    for (const node of box.querySelectorAll(".giant")) {
      const max = (Number(node.dataset.max) / 100) * Math.max(box.clientWidth, Math.min(box.clientHeight, 900));
      node.style.fontSize = "100px";
      const column = wide && node.closest(".split") ? (node.parentElement.clientWidth - 64) / 2 : node.parentElement.clientWidth;
      const size = Math.min(max, box.clientHeight * 0.34, (100 * column * 0.97) / node.offsetWidth);
      node.style.fontSize = `${size}px`;
    }
  }

  let toastTimer = null;
  function say(message, link) {
    clearTimeout(toastTimer);
    $("toast").replaceChildren(...(link ? [message, link] : [message]));
    if (message) toastTimer = setTimeout(() => say(""), 9000);
  }

  function picture() {
    const scene = scenes[index];
    const mark = [who(), year || "all time"].filter(Boolean).join(" · ").toUpperCase();
    return {
      canvas: Share.render(scene, { fit, mark }),
      filename: `scrollback-${year || "all-time"}-${String(index + 1).padStart(2, "0")}.png`,
      text: `${scene.post} #Scrollback`,
    };
  }

  async function share(action) {
    setPaused(true);
    try {
      const { canvas, filename, text } = picture();
      if (action === "post") await Share.post(canvas, text, filename, say);
      else { await Share.download(canvas, filename); say("Saved to your downloads."); }
    } catch (err) {
      say(`Couldn't make that picture: ${err.message}`);
    }
  }

  function show(i) {
    clearTimeout(jump);
    index = Math.max(0, Math.min(i, scenes.length - 1));
    elapsed = 0;
    const scene = scenes[index];
    const [bg, fg, accent] = scene.theme;
    const story = $("story").style;
    story.setProperty("--bg", bg);
    story.setProperty("--fg", fg);
    story.setProperty("--accent", accent);
    const body = el("div", `scene${scene.split ? " split" : ""}${scene.over ? " over" : ""}`, ...scene.make());
    $("story").querySelector(".rain")?.remove();
    if (scene.backdrop) $("story").prepend(scene.backdrop());
    $("slide").replaceChildren(body);
    $("slide").scrollTop = 0;
    $("share").style.visibility = scene.noShare ? "hidden" : "visible";
    clearTimeout(toastTimer);
    say("");
    if (scene.caution) say(scene.caution);
    $("counter").textContent = `${index + 1}/${scenes.length}`;
    [...$("bars").children].forEach((bar, n) => (bar.firstChild.style.width = n < index ? "100%" : "0"));
    fit();
  }

  function tick(now) {
    if (!$("story").hidden && scenes.length) {
      const stays = scenes[index].hold || index === scenes.length - 1;
      if (!paused && !stays) elapsed += Math.min(100, now - (last ?? now));
      $("bars").children[index].firstChild.style.width = stays ? "100%" : `${Math.min(100, (elapsed / SLIDE_MS) * 100)}%`;
      if (elapsed >= SLIDE_MS) show(index + 1);
    }
    last = now;
    requestAnimationFrame(tick);
  }

  function setPaused(value) {
    paused = value;
    $("pause").textContent = paused ? "Play" : "Pause";
    $("pause").setAttribute("aria-label", paused ? "Play" : "Pause");
  }

  function render(chosen) {
    const stats = Wrapped.analyze(entries, chosen, aliases);
    if (!stats.top.length) throw new Error("No commands found in that file.");
    year = chosen;
    scenes = Scenes.build(stats, { year, shell, who: who(), next: (ms) => (jump = setTimeout(() => show(index + 1), ms)) });
    $("bars").replaceChildren(...scenes.map(() => el("i", "", el("b"))));
    setPaused(reduced);
  }

  const DARK = new Set(["#2434c9", "#17694a", "#8a5cd1", "#b5651d", "#d6336c", "#181613"]);
  const block = (text, weight, colour) => ({ text, weight, colour, ink: DARK.has(colour) ? "#efe9dc" : "#181613" });

  // Before there is a history, the heap is made of things everybody types.
  function strangersHeap() {
    const usual = ["git status", "ls", "cd ..", "sudo !!", "clear", "exit", "vim", "make", "grep", "ssh", "curl", "rm -rf", "man", "top", ":q!", "pwd", "history", "ping", "cat", "chmod +x"];
    const weights = [2.1, 2.9, 2, 1.7, 1.8, 1.9, 1.8, 1.2, 1.4, 1.2, 1.2, 1.5, 1, 1.1, 1.6, 1, 1.1, 1, 1.3, 1];
    const colours = ["#ff4b1f", "#2434c9", "#ffc21a", "#ff9dbb", "#efe9dc", "#17694a", "#181613"];
    Pile.show($("pile"), usual.map((t, i) => block(t, weights[i], colours[i % colours.length])));
    $("pilenote").textContent = "Commonly typed things. Grab one and throw it.";
  }

  function yourHeap(s) {
    const most = s.bubbles[0][1];
    Pile.show($("pile"), s.bubbles.slice(0, 32).map(([name, count, genre]) => block(name, 1 + 2.6 * Math.sqrt(count / most), Scenes.COLORS[genre])));
    $("pilenote").textContent = `${isDemo ? "Sam’s" : "Your"} commands, sized by how often. Throw one.`;
  }

  // Reveal the letter word by word, as if it were being written.
  function inscribe(root) {
    let delay = 0.1;
    const walk = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) {
          child.replaceWith(...child.data.split(/(\s+)/).filter(Boolean).map((part) => {
            if (!part.trim()) return part;
            const word = el("span", "w", part);
            word.style.animationDelay = `${(delay += 0.028).toFixed(2)}s`;
            return word;
          }));
        } else if (child.tagName === "BUTTON") child.style.animationDelay = `${(delay += 0.1).toFixed(2)}s`;
        else walk(child);
      }
    };
    walk(root);
  }

  // Once the history is in, the letter is rewritten about you.
  function writeLetter() {
    const s = Wrapped.analyze(entries, year, aliases);
    const name = shell === "powershell" ? "PowerShell" : shell === "posix" ? shellName : shell;
    const p = (...parts) => el("p", "", ...parts);
    const code = (t) => el("code", "", t);
    const since = s.since && new Date(s.since * 1000).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const [top, plays] = s.top[0];
    const button = el("button", "", "Alright, show me");
    button.id = "open";
    button.onclick = () => {
      render(year); // picks up a name typed since the letter was written
      $("start").hidden = true;
      $("story").hidden = false;
      show(0);
    };
    const parts = [
      p(`It’s me, ${name}. I’ve been going through my notes: `, el("b", "", `${fmt(s.total)} lines`),
        year ? ` from you in ${year}.` : since ? ` from you since ${since}.` : " you’ve asked me to run."),
      p("You typed ", code(top), ` ${fmt(plays)} times. I’m not judging. I’m just saying I noticed.`),
    ];
    if (s.typos.length) {
      const [bad, count, good] = s.typos[0];
      parts.push(p("Also, ", code(bad), ` is not a thing. You’ve tried it ${count === 1 ? "once" : fmt(count) + " times"}. I know you meant `, code(good), "."));
    }
    const [note] = Scenes.confessions(s);
    if (note) parts.push(p(`And then there are the ${fmt(note[0])} ${note[1]}`));
    parts.push(p("There’s more. I made you something."), button);
    $("body").replaceChildren(...parts);
    $("sign").lastChild.textContent = name;
    $("from").textContent = isDemo ? "a demo, not your history" : host ? `sent from ${host}` : "";
    inscribe($("body"));
    yourHeap(s);
    return button;
  }

})();
