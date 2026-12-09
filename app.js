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

})();
