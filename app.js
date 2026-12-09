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

})();
