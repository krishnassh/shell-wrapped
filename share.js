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

  window.Share = { render, download, post };
})();
