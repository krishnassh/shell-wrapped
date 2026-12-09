// Turn any slide into a 1080×1350 image, and hand it to X or your downloads.
// The slide is laid out off screen, then painted onto a canvas element by element.
(function () {
  "use strict";
  const W = 540, H = 675, SCALE = 2;
  const { el } = Scenes;

  const visible = (colour) => colour && colour !== "transparent" && !/(, 0\)|\/ 0\))$/.test(colour);
  function setFont(ctx, style) {
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if ("fontStretch" in ctx) ctx.fontStretch = parseFloat(style.fontStretch) < 90 ? "condensed" : "normal";
    if ("letterSpacing" in ctx) ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  }

  function paintText(ctx, node, style, base) {
    const range = document.createRange();
    ctx.setTransform(base);
    setFont(ctx, style);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const shadow = /^(.+?\)) (-?[\d.]+)px (-?[\d.]+)px/.exec(style.textShadow);
    const draw = (from, to) => {
      range.setStart(node, from);
      range.setEnd(node, to);
      const box = range.getClientRects()[0];
      if (!box) return;
      const text = node.data.slice(from, to);
      const m = ctx.measureText(text);
      const y = box.top + box.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      if (shadow) {
        ctx.fillStyle = shadow[1];
        ctx.fillText(text, box.left + Number(shadow[2]), y + Number(shadow[3]), box.width + 1);
      }
      ctx.fillStyle = style.color;
      ctx.fillText(text, box.left, y, box.width + 1);
    };
    for (const word of node.data.matchAll(/\S+/g)) {
      const end = word.index + word[0].length;
      range.setStart(node, word.index);
      range.setEnd(node, end);
      // a word broken across two lines is painted letter by letter
      if (range.getClientRects().length > 1) for (let i = word.index; i < end; i++) draw(i, i + 1);
      else draw(word.index, end);
    }
  }

  function paintSvg(ctx, svg, base) {
    for (const node of svg.querySelectorAll("circle, rect, path, text")) {
      const style = getComputedStyle(node);
      const n = (name) => Number(node.getAttribute(name) || 0);
      const m = node.getScreenCTM();
      ctx.save();
      ctx.setTransform(base.multiply(new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f])));
      ctx.globalAlpha *= Number(style.opacity);
      let shape = null;
      if (node.tagName === "circle") (shape = new Path2D()).arc(n("cx"), n("cy"), n("r"), 0, Math.PI * 2);
      else if (node.tagName === "rect") (shape = new Path2D()).roundRect(n("x"), n("y"), n("width"), n("height"), n("rx"));
      else if (node.tagName === "path") shape = new Path2D(node.getAttribute("d"));
      if (shape) {
        if (style.fill !== "none") { ctx.fillStyle = style.fill; ctx.fill(shape); }
        if (style.stroke !== "none") {
          ctx.strokeStyle = style.stroke;
          ctx.lineWidth = parseFloat(style.strokeWidth);
          ctx.lineCap = style.strokeLinecap;
          ctx.stroke(shape);
        }
      } else {
        setFont(ctx, style);
        ctx.textBaseline = "alphabetic";
        const anchor = node.getAttribute("text-anchor");
        ctx.textAlign = anchor === "middle" ? "center" : anchor === "end" ? "right" : "left";
        ctx.fillStyle = style.fill;
        const label = [...node.childNodes].find((c) => c.nodeType === 3);
        if (label) ctx.fillText(label.data, n("x"), n("y"));
      }
      ctx.restore();
    }
  }

  function paintRecord(ctx, node, base) {
    const box = node.getBoundingClientRect();
    const r = node.offsetWidth / 2, x = box.left + box.width / 2, y = box.top + box.height / 2;
    const disc = (radius, colour) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = colour;
      ctx.fill();
    };
    ctx.setTransform(base);
    disc(r, "#181613");
    ctx.strokeStyle = "#35312b";
    ctx.lineWidth = 1;
    for (let g = r * 0.47; g < r - 3; g += 5) { ctx.beginPath(); ctx.arc(x, y, g, 0, Math.PI * 2); ctx.stroke(); }
    disc(r * 0.42, "#ff4b1f");
    disc(r * 0.025, "#2434c9");
    const label = node.querySelector(".label");
    setFont(ctx, getComputedStyle(label));
    ctx.fillStyle = "#181613";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label.textContent, x, y - r * 0.15, r * 0.7);
  }

  function paint(ctx, node, base) {
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || node.matches("button, .readout, .actions")) return;
    ctx.save();
    ctx.globalAlpha *= Number(style.opacity);
    if (node.tagName === "svg") paintSvg(ctx, node, base);
    else if (node.matches(".record")) paintRecord(ctx, node, base);
    else {
      const box = node.getBoundingClientRect();
      ctx.setTransform(base);
      if (node.tagName === "CANVAS") ctx.drawImage(node, box.left, box.top, box.width, box.height);
      if (visible(style.backgroundColor)) {
        ctx.fillStyle = style.backgroundColor;
        ctx.fillRect(box.left, box.top, box.width, box.height);
      }
      for (const [side, x, y, w, h] of [
        ["Top", box.left, box.top, box.width, 0], ["Bottom", box.left, box.bottom, box.width, -1],
        ["Left", box.left, box.top, 0, box.height], ["Right", box.right, box.top, -1, box.height],
      ]) {
        const size = parseFloat(style[`border${side}Width`]);
        if (!size || style[`border${side}Style`] === "none") continue;
        ctx.fillStyle = style[`border${side}Color`];
        const bw = w === 0 ? size : w === -1 ? size : w, bh = h === 0 ? size : h === -1 ? size : h;
        const bx = w === -1 ? x - size : x, by = h === -1 ? y - size : y;
        if (style[`border${side}Style`] === "dotted") for (let d = 0; d < bw; d += size * 2) ctx.fillRect(bx + d, by, size, bh);
        else ctx.fillRect(bx, by, bw, bh);
      }
      if (style.overflow === "hidden") {
        ctx.beginPath();
        ctx.rect(box.left, box.top - 4, box.width, box.height + 8);
        ctx.clip();
      }
      // layers placed behind (z-index below zero) are painted first
      const behind = (c) => c.nodeType === 1 && Number(getComputedStyle(c).zIndex) < 0;
      for (const child of [...node.childNodes].sort((x, y) => behind(y) - behind(x))) {
        if (child.nodeType === 1) paint(ctx, child, base);
        else if (child.nodeType === 3) paintText(ctx, child, style, base);
      }
    }
    ctx.restore();
  }

  // The cover's backdrop is tilted, so it is drawn directly.
  function paintRain(ctx, rain, colour) {
    ctx.save();
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.translate(W / 2, H / 2);
    ctx.rotate((-8 * Math.PI) / 180);
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = ctx.strokeStyle = colour;
    ctx.font = "800 62px Brico, sans-serif";
    ctx.textAlign = "left";
    [...rain.children].forEach((row, i) => ctx[i % 2 ? "strokeText" : "fillText"](row.textContent, -W + ((i * 97) % 240), -H / 2 + i * 98));
    ctx.restore();
  }

  // scene -> canvas. `fit` sizes the giant headlines, `mark` is the footer line.
  function render(scene, { fit, mark }) {
    const [bg, fg, accent] = scene.theme;
    Scenes.setStill(true); // final numbers and words, not the first animation frame
    const body = el("div", `scene${scene.over ? " over" : ""}`, ...scene.make());
    Scenes.setStill(false);
    const stage = el("div", "stage", body);
    const root = el("div", "export", stage);
    root.setAttribute("aria-hidden", "true");
    root.style.cssText = `--bg:${bg};--fg:${fg};--accent:${accent}`;
    document.body.append(root);
    try {
      fit(stage);
      for (const animation of root.getAnimations({ subtree: true })) {
        if (animation.effect.getTiming().iterations === Infinity) { animation.pause(); animation.currentTime = 0; }
        else animation.finish();
      }
      const canvas = el("canvas");
      canvas.width = W * SCALE;
      canvas.height = H * SCALE;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (scene.backdrop) paintRain(ctx, scene.backdrop(), fg);

      // shrink anything taller than the picture so nothing is cut off
      const area = stage.getBoundingClientRect();
      const content = body.getBoundingClientRect();
      const k = Math.min(1, area.height / content.height);
      const base = new DOMMatrix()
        .scale(SCALE)
        .translate(W / 2, area.top - root.getBoundingClientRect().top + area.height / 2)
        .scale(k)
        .translate(-(content.left + content.width / 2), -(content.top + content.height / 2));
      paint(ctx, body, base);

      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = fg;
      ctx.fillRect(36, H - 52, W - 72, 1.5);
      ctx.font = "600 11px Martian, monospace";
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.fillText("SCROLLBACK REWIND", 36, H - 28);
      ctx.textAlign = "right";
      ctx.fillText(mark, W - 36, H - 28, W / 2);
      return canvas;
    } finally {
      root.remove();
    }
  }

  const toBlob = (canvas) => new Promise((done) => canvas.toBlob(done, "image/png"));

  async function download(canvas, filename) {
    const a = el("a");
    a.href = URL.createObjectURL(await toBlob(canvas));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Must be called straight from a click, so the browser allows the clipboard.
  const copy = (canvas) => navigator.clipboard.write([new ClipboardItem({ "image/png": toBlob(canvas) })]);

  // X's web composer takes text from a link but never a picture. Phones get the
  // share sheet, which does carry it. Elsewhere the picture is copied and the
  // person is told to paste it *before* X opens and covers this page.
  async function post(canvas, text, filename) {
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare) {
      const data = { files: [new File([await toBlob(canvas)], filename, { type: "image/png" })], text };
      if (navigator.canShare(data)) {
        try { await navigator.share(data); return; }
        catch (err) { if (err.name === "AbortError") return; }
      }
    }
    let copied = true;
    try {
      await copy(canvas);
    } catch {
      copied = false;
      await download(canvas, filename);
    }
    const keys = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ V" : "Ctrl + V";
    ask(canvas, text, filename, copied
      ? ["Your picture is copied.", `X can’t receive it from a link. Click in the post box and press ${keys}.`]
      : ["Your picture is in your downloads.", "X can’t receive it from a link. Drag the file into the post box."]);
  }

  function ask(canvas, text, filename, [title, how]) {
    const preview = el("img");
    preview.src = canvas.toDataURL("image/png");
    preview.alt = "The picture to attach";
    const open = el("a", "go", "Open X");
    open.href = `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
    open.target = "_blank";
    open.rel = "noopener";
    const save = el("button", "", "Download it too");
    save.onclick = () => download(canvas, filename);
    const close = el("button", "", "Close");
    const dialog = el("dialog", "post", preview, el("div", "", el("h2", "", title), el("p", "", how), el("div", "row", open, save, close)));
    close.onclick = () => dialog.close();
    open.onclick = () => setTimeout(() => dialog.close(), 100);
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }

  window.Share = { render, download, copy, post };
})();
