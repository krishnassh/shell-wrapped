// One function per slide. History is untrusted text: only textContent is used.
(function () {
  "use strict";
  const fmt = (n) => n.toLocaleString("en-US");
  const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? "" : "s"}`;
  let reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const prefersReduced = reduced;
  // While a slide is being photographed, nothing may be mid-animation.
  const setStill = (still) => (reduced = still || prefersReduced);

  const INK = "#181613", PAPER = "#efe9dc", RED = "#ff4b1f", BLUE = "#2434c9", SUN = "#ffc21a", GREEN = "#17694a", PINK = "#ff9dbb";
  // Same order as Wrapped.GENRES.
  const COLORS = [RED, BLUE, SUN, "#8a5cd1", GREEN, "#b5651d", PINK, "#0f9bb5", "#7a8b2a", "#d6336c", "#ff8a3d", "#8d8578", "#cfc6b2"];
  const THEMES = {
    paper: [PAPER, INK, RED], red: [RED, INK, PAPER], blue: [BLUE, PAPER, RED],
    sun: [SUN, INK, RED], ink: [INK, PAPER, RED], green: [GREEN, PAPER, INK], pink: [PINK, INK, PAPER],
  };

  function el(tag, cls, ...kids) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...kids);
    return node;
  }
  function svg(tag, attrs = {}, ...kids) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.append(...kids);
    return node;
  }
  const h2 = (t) => el("h2", "", t);
  const note = (t) => el("p", "note", t);
  // Huge type that is sized to its container once it is on screen.
  function giant(text, max = 15) {
    const node = el("div", "giant", text);
    node.dataset.max = max;
    return node;
  }

  function countUp(node, to) {
    if (reduced) return void (node.textContent = fmt(to));
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / 1400);
      node.textContent = fmt(Math.round(to * (1 - (1 - p) ** 4)));
      if (p < 1 && node.isConnected) requestAnimationFrame(step);
    };
    node.textContent = fmt(to); // so it is measured at its final width
    requestAnimationFrame(step);
  }

  // Things your shell noticed. Returns [count, sentence, command?], best first.
  function confessions(s) {
    const h = s.habits;
    const list = [];
    const add = (n, min, text) => n >= min && list.push([n, text]);
    if (h.rerun) add(h.rerun.times, 4, `times in a row you ran ${h.rerun.name} the exact same way. Nothing had changed.`);
    add(h.lazyCommits, 2, "commits whose whole message was something like “fix” or “wip”.");
    add(h.rmrf, 1, h.rmrf === 1 ? "rm with force and recursion. I held my breath." : "rm commands with force and recursion. I held my breath every time.");
    add(h.goodbyes, 3, "goodbyes. You always came back.");
    add(h.wipes, 5, "times you wiped the screen, as if I would forget.");
    add(h.sudoBang, 1, "“sudo !!”. I heard the tone.");
    add(h.backtracks, 5, "times you backed out the way you came in.");
    add(h.help, 3, "times you asked for help. That’s healthy.");
    return list;
  }

  function barList(rows) {
    const max = rows[0][1];
    return el("ol", "bars", ...rows.map(([name, count]) => {
      const meter = el("div", "meter");
      meter.style.width = `${(count / max) * 100}%`;
      return el("li", "", el("span", "name", name), el("small", "", fmt(count)), meter);
    }));
  }

  // ---------- visuals ----------
  function flowChart({ nodes, links }) {
    const R = 170;
    const at = (i, r = R) => {
      const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    const max = links[0][2];
    const chart = svg("svg", { viewBox: "-260 -215 520 430", class: "art", role: "img", "aria-label": "Which commands follow which" });
    links.slice().reverse().forEach(([a, b, n], i) => {
      const [x1, y1] = at(a), [x2, y2] = at(b);
      // bow each direction to its own side so A→B and B→A stay distinct
      const cx = (x1 + x2) * 0.16 - (y2 - y1) * 0.12, cy = (y1 + y2) * 0.16 + (x2 - x1) * 0.12;
      const lead = i === links.length - 1;
      const path = svg("path", {
        d: `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`, class: "link-path", pathLength: 1,
        stroke: lead ? RED : "currentColor", "stroke-width": 2 + (n / max) * 16, opacity: lead ? 1 : 0.2 + (n / max) * 0.45,
      });
      path.style.animationDelay = `${0.2 + i * 0.07}s`;
      path.append(svg("title", {}, `${nodes[a]} → ${nodes[b]}: ${fmt(n)}`));
      chart.append(path);
    });
    nodes.forEach((name, i) => {
      const [x, y] = at(i), [tx, ty] = at(i, R + 24);
      const anchor = Math.abs(tx) < 20 ? "middle" : tx > 0 ? "start" : "end";
      chart.append(
        svg("circle", { cx: x, cy: y, r: 9, fill: "currentColor" }),
        svg("text", { x: tx, y: ty + 5, "text-anchor": anchor, "font-size": 15 }, name.length > 9 ? name.slice(0, 8) + "…" : name),
      );
    });
    return chart;
  }

  // Greedy circle packing: each circle takes the first free spot on a spiral.
  function pack(radii) {
    const placed = [];
    for (const r of radii) {
      let x = 0, y = 0;
      for (let t = 0; placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 2.5); t += 0.25) {
        x = Math.cos(t) * t * 2.2 * 1.25;
        y = (Math.sin(t) * t * 2.2) / 1.1;
      }
      placed.push({ x, y, r });
    }
    return placed;
  }

  function bubbleChart(bubbles, readout) {
    const max = bubbles[0][1];
    const spots = pack(bubbles.map(([, c]) => 9 + 68 * Math.sqrt(c / max)));
    const box = [0, 1].map((k) => {
      const lo = Math.min(...spots.map((p) => (k ? p.y : p.x) - p.r));
      const hi = Math.max(...spots.map((p) => (k ? p.y : p.x) + p.r));
      return [lo - 6, hi - lo + 12];
    });
    const chart = svg("svg", { viewBox: `${box[0][0]} ${box[1][0]} ${box[0][1]} ${box[1][1]}`, class: "art" });
    bubbles.forEach(([name, count, genre], i) => {
      const { x, y, r } = spots[i];
      const dark = [BLUE, GREEN, "#8a5cd1", "#b5651d", "#d6336c"].includes(COLORS[genre]);
      const g = svg("g", { class: "bubble", tabindex: 0 }, svg("circle", { cx: x, cy: y, r, fill: COLORS[genre] }),
        svg("title", {}, `${name}: ${fmt(count)}`));
      const size = Math.min(r * 0.5, (r * 2.4) / name.length);
      if (size >= 6) {
        const label = svg("text", { x, y: y + size / 3, "text-anchor": "middle", "font-size": size }, name);
        label.style.fill = dark ? PAPER : INK;
        g.append(label);
      }
      g.style.animationDelay = `${i * 0.018}s`;
      g.onpointerenter = g.onfocus = g.onclick = () => (readout.textContent = `${name}: ${plural(count, "run")}, ${Wrapped.GENRES[genre].toLowerCase()}`);
      chart.append(g);
    });
    return chart;
  }

  const legend = (genres) => el("ul", "legend", ...genres.map((g) => {
    const dot = el("i");
    dot.style.background = COLORS[g];
    return el("li", "", dot, Wrapped.GENRES[g]);
  }));

  function clock(hours) {
    const max = Math.max(...hours);
    const chart = svg("svg", { viewBox: "-210 -210 420 420", class: "art", role: "img", "aria-label": "Commands by hour of day" });
    hours.forEach((v, h) => {
      const len = 6 + (v / max) * 105;
      const bar = svg("rect", { x: -9, y: -62 - len, width: 18, height: len, rx: 9, fill: v === max ? RED : "currentColor", transform: `rotate(${h * 15})` });
      bar.append(svg("title", {}, `${h}:00, ${fmt(v)}`));
      chart.append(bar);
    });
    for (const [h, x, y] of [["00", 0, -190], ["06", 192, 5], ["12", 0, 200], ["18", -192, 5]]) {
      chart.append(svg("text", { x, y, "text-anchor": "middle", "font-size": 15 }, h));
    }
    return chart;
  }

  function heatmap(days) {
    const counts = new Map(days);
    const keys = [...counts.keys()].sort();
    const end = new Date(`${keys[keys.length - 1]}T12:00`);
    const date = new Date(end);
    date.setDate(date.getDate() - 370);
    date.setDate(date.getDate() - date.getDay());
    const max = Math.max(...counts.values());
    const cells = [];
    for (; date <= end; date.setDate(date.getDate() + 1)) {
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const n = counts.get(key) || 0;
      const cell = el("i");
      cell.style.setProperty("--v", n ? 0.25 + 0.75 * Math.sqrt(n / max) : 0);
      cell.title = `${key}: ${fmt(n)}`;
      cells.push(cell);
    }
    return el("div", "heat wide", ...cells);
  }

  // A seal that is different for every history.
  function emblem(s) {
    const chart = svg("svg", { viewBox: "-200 -200 400 400", class: "emblem art", "aria-hidden": "true" });
    s.top.slice(0, 5).forEach(([name, count], i) => {
      const points = 5 + ((count + name.charCodeAt(0)) % 11);
      const outer = 190 - i * 34;
      const inner = outer * (0.72 + (name.length % 4) * 0.06);
      const d = Array.from({ length: points * 2 }, (_, k) => {
        const a = (k * Math.PI) / points, r = k % 2 ? inner : outer;
        return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
      }).join("L");
      chart.append(svg("g", {}, svg("path", { d: `M${d}Z`, fill: [INK, RED, PAPER, BLUE, SUN][i] })));
    });
    return chart;
  }

  // A cassette whose reels run backwards.
  function cassette(label) {
    const reel = (x) => {
      const spokes = Array.from({ length: 6 }, (_, i) => svg("rect", { x: -4, y: -30, width: 8, height: 14, fill: INK, transform: `rotate(${i * 60})` }));
      return svg("g", { transform: `translate(${x} 18)` }, svg("circle", { r: 40, fill: INK }),
        svg("g", { class: "reel" }, svg("circle", { r: 30, fill: PAPER }), ...spokes, svg("circle", { r: 9, fill: INK })));
    };
    const text = (t, y, size) => {
      const node = svg("text", { x: 0, y, "text-anchor": "middle", "font-size": size, "font-weight": 800 }, t);
      node.style.fill = INK;
      return node;
    };
    return svg("svg", { viewBox: "-210 -132 420 264", class: "cassette art", role: "img", "aria-label": label },
      svg("rect", { x: -205, y: -128, width: 410, height: 256, rx: 18, fill: INK }),
      svg("rect", { x: -185, y: -110, width: 370, height: 178, rx: 8, fill: PAPER }),
      svg("rect", { x: -185, y: -52, width: 370, height: 14, fill: RED }),
      svg("rect", { x: -185, y: -38, width: 370, height: 8, fill: SUN }),
      text(label, -72, 25),
      svg("rect", { x: -120, y: -22, width: 240, height: 80, rx: 40, fill: "#3a352e" }),
      reel(-74), reel(74),
      svg("path", { d: "M-130 128L-108 82H108L130 128Z", fill: "#3a352e" }),
      svg("circle", { cx: -72, cy: 106, r: 8, fill: PAPER }), svg("circle", { cx: 72, cy: 106, r: 8, fill: PAPER }));
  }

  // Wind the counter back from the newest line to the first.
  function counter(s) {
    const node = el("div", "counter");
    const day = (t) => new Date(t * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const show = (p) => (node.textContent = s.span
      ? `◀◀ ${day(s.span[1] - (s.span[1] - s.span[0]) * p)}`
      : `◀◀ line ${fmt(Math.max(1, Math.round(s.total * (1 - p))))}`);
    show(1);
    if (!reduced) {
      const start = performance.now();
      const step = (now) => {
        const p = Math.max(0, Math.min(1, (now - start - 500) / 3200));
        show(p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
        if (p < 1 && node.isConnected) requestAnimationFrame(step);
      };
      show(0);
      requestAnimationFrame(step);
    }
    return node;
  }

  // ---------- the receipt ----------
  function receipt(s, year, who) {
    const W = 760, rows = s.top.slice(0, 8);
    const c = el("canvas");
    c.width = W;
    c.height = 1000 + rows.length * 46;
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", `Receipt: ${s.persona}, ${s.total} commands, top command ${s.top[0][0]}`);
    const g = c.getContext("2d");
    g.fillStyle = "#fbf8f1";
    g.beginPath();
    g.moveTo(0, 18);
    for (let x = 0; x < W; x += 38) g.lineTo(x + 19, 0), g.lineTo(x + 38, 18);
    g.lineTo(W, c.height - 18);
    for (let x = W; x > 0; x -= 38) g.lineTo(x - 19, c.height), g.lineTo(x - 38, c.height - 18);
    g.fill();
    g.fillStyle = INK;
    let y = 120;
    const text = (t, x, size, { align = "left", weight = 400, font = "Martian", max = W - 120 } = {}) => {
      g.font = `${weight} ${size}px ${font}, monospace`;
      g.textAlign = align;
      g.fillText(t, x, y, max);
    };
    const rule = () => {
      for (let x = 60; x < W - 60; x += 18) g.fillRect(x, y, 10, 2);
      y += 52;
    };
    text("SCROLLBACK", W / 2, 76, { align: "center", weight: 800, font: "Brico" });
    y += 44;
    const when = year ? `REWIND ${year}` : "THE FULL REWIND";
    text(who ? `${when} · SERVED TO ${who.toUpperCase()}` : when, W / 2, 20, { align: "center" });
    y += 40;
    rule();
    text("QTY", 60, 18);
    text("ITEM", 200, 18);
    y += 46;
    for (const [name, count] of rows) {
      text(fmt(count), 60, 23, { max: 125 });
      text(name, 200, 23, { weight: 700, max: 500 });
      y += 46;
    }
    y += 6;
    rule();
    for (const [label, value] of [["LINES TYPED", s.total], ["CHARACTERS", s.keys], ["DIFFERENT PROGRAMS", s.unique], ["TIMES AS ROOT", s.sudo], ["PIPES", s.pipes]]) {
      text(label, 60, 21);
      text(fmt(value), W - 60, 21, { align: "right", weight: 700 });
      y += 42;
    }
    y += 10;
    rule();
    text("YOU ARE", W / 2, 20, { align: "center" });
    y += 80;
    text(s.persona.toUpperCase(), W / 2, 72, { align: "center", weight: 800, font: "Brico" });
    y += 55;
    // barcode drawn from the genres of the history itself
    const bar = (W - 120) / s.tape.length;
    s.tape.forEach((genre, i) => g.fillRect(60 + i * bar, y, Math.max(1, bar * (0.25 + (genre % 4) * 0.22)), 90));
    y += 130;
    text("NO REFUNDS ON rm -rf", W / 2, 19, { align: "center" });
    return c;
  }

  // ---------- the running order ----------
  // Each scene: { theme, make() -> nodes, split?, hold?, backdrop?(), after?() }
  function build(s, { year, shell, next, who }) {
    const scenes = [];
    const add = (theme, make, extra = {}) => scenes.push({ theme: THEMES[theme], make, ...extra });
    const [first, plays] = s.top[0];
    const now = new Date().getFullYear();
    const during = year === now ? "this year" : year ? `in ${year}` : "in all that time";

    add("sun", () => [h2(year ? `Let’s rewind your ${year}.` : "Let’s rewind the whole tape."), cassette(year ? `REWIND ${year}` : "THE FULL TAPE"), counter(s),
      note(s.dated ? "All the way back to the beginning." : `Your shell didn’t write down dates, so this is everything it remembers, not just ${now}.`)],
      { over: true, post: year ? `Rewinding my ${year} in the terminal.` : "Rewinding my whole shell history." });

    add("paper", () => {
      const n = giant("0", 20);
      countUp(n, s.total);
      return [h2(`${who ? who + ", you" : "You"} asked a lot of me ${during}.`), n,
        note(`commands. ${fmt(s.keys)} characters. ${plural(s.unique, "different program")}.`)];
    }, {
      over: true,
      post: `I ran ${fmt(s.total)} commands in my terminal${year ? " in " + year : ""}.`,
      backdrop: () => el("div", "rain", ...Array.from({ length: 8 }, (_, row) => {
        const names = s.bubbles.slice(0, 30).map((b) => b[0]);
        const line = Array.from({ length: 14 }, (_, i) => names[(i * 3 + row * 5) % names.length]).join("  ") + "  ";
        return el("div", "", line + line);
      })),
    });

    if (s.top.length >= 3) {
      add("sun", () => {
        const options = s.top.slice(0, 3).map((t) => t[0]).sort((a, b) => a.localeCompare(b));
        const verdict = note("Take a guess.");
        const buttons = options.map((name) => {
          const button = el("button", "", name);
          button.onclick = () => {
            for (const b of buttons) {
              b.disabled = true;
              b.className = b.textContent === first ? "right" : b === button ? "wrong" : "";
            }
            verdict.textContent = name === first ? "You know yourself." : `Not quite. It was ${first}.`;
            next(1700);
          };
          return button;
        });
        return [h2(`Be honest. What do you think you typed most ${during}?`), el("div", "choices", ...buttons), verdict];
      }, { hold: true, noShare: true });
    }

    add("blue", () => {
      const disc = el("div", "record art", el("div", "label", first.slice(0, 10)));
      return [h2(year ? `Your command of ${year}` : "Your all time number one"), giant(first, 22), note(`${plural(plays, "play")}. ${Math.max(1, Math.round((plays / s.invocations) * 100))}% of every program you ran.`), disc];
    }, { split: true, post: `The command I used most was ${first}. I ran it ${fmt(plays)} times.` });

    add("paper", () => {
      const title = h2(year ? `Your ${year} top ${s.top.length}` : "Our greatest hits");
      return [title, el("ol", "tracks", ...s.top.map(([name, count], i) => el("li", "",
        el("span", "no", `${i < 5 ? "A" : "B"}${(i % 5) + 1}`), el("span", "name", name), el("span", "dots"), el("span", "plays", fmt(count)))))];
    }, { post: `These are the commands I use most: ${s.top.slice(0, 5).map((t) => t[0]).join(", ")}.` });

    if (s.reel.length >= 2) {
      const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const CHAPTERS = ["Early on", "Then", "After that", "Lately"];
      add("blue", () => [h2(s.dated ? (year ? `${year}, month by month` : "Month by month") : "The tape, in four chapters"),
        el("ol", "reelist", ...s.reel.map((r, i) => {
          const row = el("li", "", el("span", "", s.dated ? MONTHS[r.key] : CHAPTERS[r.key]), el("b", "", r.name), el("small", "", `×${fmt(r.count)}`));
          row.style.animationDelay = `${0.15 + i * 0.11}s`;
          return row;
        })),
        note(s.dated ? "The command that set each month apart." : "The command that set each stretch apart.")],
        { post: year ? `What set each month of my ${year} apart.` : "How my terminal habits changed over time." });
    }

    const { habit } = s.flow;
    if (habit && s.flow.links.length >= 3) {
      add("ink", () => [h2("I can finish your sentences"),
        note(`${habit.from} then ${habit.to}: ${plural(habit.count, "time")}. After ${habit.from}, your hands go there ${habit.share}% of the time.`),
        flowChart(s.flow)], { split: true, post: `Apparently I often type ${habit.to} right after ${habit.from}.` });
    }

    if (s.bubbles.length >= 5) {
      add("paper", () => {
        const readout = el("p", "readout", "Touch a circle.");
        const used = [...new Set(s.bubbles.map((b) => b[2]))].sort((a, b) => a - b);
        const chart = bubbleChart(s.bubbles, readout);
        chart.classList.add("wide");
        const title = h2("Everything you reached for"), key = legend(used);
        key.classList.add("wide");
        return [title, chart, readout, key];
      }, { post: "Here are the tools I use in my terminal, sized by how often." });
    }

    if (s.categories.length > 1) {
      add("paper", () => {
        const all = s.categories.reduce((sum, c) => sum + c[1], 0);
        return [h2(`What you were really doing ${during}`), el("div", "bands", ...s.categories.map(([name, count], i) => {
          const colour = COLORS[Wrapped.GENRES.indexOf(name)];
          const band = el("div", "", el("b", "", name), el("small", "", `${Math.round((count / all) * 100)}%`));
          band.style.cssText = `flex-grow:${count};background:${colour};color:${[BLUE, GREEN, "#8a5cd1", "#b5651d", "#d6336c"].includes(colour) ? PAPER : INK};animation-delay:${i * 0.12}s`;
          return band;
        }))];
      }, { post: `Most of my time in the terminal goes to ${s.categories[0][0].toLowerCase()}.` });
    }

    if (s.tape.length >= 40) {
      add("paper", () => {
        const tape = el("div", "tape", ...s.tape.map((genre, i) => {
          const stripe = el("i");
          stripe.style.background = COLORS[genre];
          stripe.style.animationDelay = `${(i / s.tape.length) * 1.2}s`;
          stripe.title = Wrapped.GENRES[genre];
          return stripe;
        }));
        return [h2("Every line, in the order you gave it to me"), tape, el("div", "ends", el("span", "", "oldest"), el("span", "", "newest")),
          legend([...new Set(s.tape)].sort((a, b) => a - b))];
      }, { post: "This is my shell history from start to finish, one stripe per command." });
    }

    if (s.tool) add("pink", () => [h2(`What you and ${s.tool.name} got up to`), barList(s.tool.subs)], { post: `This is how I use ${s.tool.name}.` });
    if (s.dirs.length > 1) add("sun", () => [h2("Where you kept taking me"), barList(s.dirs)], { post: "These are the folders I open most.", caution: "Shows real folder names. Look before you post." });

    if (s.time) {
      const { hours, weekdays, days, busiest, activeDays, streak } = s.time;
      const peak = hours.indexOf(Math.max(...hours));
      const mood = peak < 5 ? "Night owl." : peak < 12 ? "Morning person." : peak < 18 ? "Afternoon operator." : "Evening hacker.";
      add("ink", () => [h2(mood), giant(`${String(peak).padStart(2, "0")}:00`, 12), note("Your busiest hour of the day."), clock(hours)], { split: true, post: `I use my terminal most around ${String(peak).padStart(2, "0")}:00.` });
      add("red", () => {
        const day = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekdays.indexOf(Math.max(...weekdays))];
        const date = new Date(`${busiest[0]}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });
        return [h2(`Your biggest day was ${date}.`), heatmap(days),
          note(`${plural(busiest[1], "command")} that day. Active on ${plural(activeDays, "day")}, longest streak ${plural(streak, "day")}. ${day} is your favourite weekday.`)];
      }, { post: `My longest streak of using the terminal was ${plural(streak, "day")}.` });
    }

    add("blue", () => [h2("Some figures for your records"), el("div", "figures", ...[
      [s.sudo, "times you reached for root"], [s.pipes, "pipes laid"],
      [s.longestPipe, "commands in your longest pipeline"], [s.longest, "characters in your longest line"],
    ].map(([value, label]) => {
      const n = el("b");
      countUp(n, value);
      return el("div", "", n, el("span", "", label));
    })), note(`${s.repeated}% of your lines were exact reruns.`)], { post: `I used sudo ${plural(s.sudo, "time")} and wrote ${plural(s.pipes, "pipe")}.` });

    if (s.typos.length) {
      const [bad, count, good] = s.typos[0];
      add("paper", () => {
        const word = el("div", "typo", reduced ? `${bad} → ${good}` : "");
        if (!reduced) {
          // type the typo, rub it out, type what was meant
          const frames = [
            ...Array.from(bad, (_, i) => bad.slice(0, i + 1)), ...Array(5).fill(bad),
            ...Array.from(bad, (_, i) => bad.slice(0, bad.length - i - 1)),
            ...Array.from(good, (_, i) => good.slice(0, i + 1)),
          ];
          let i = 0;
          const type = () => {
            word.textContent = frames[i++];
            if (i < frames.length && word.isConnected) setTimeout(type, 150);
          };
          setTimeout(type, 500);
        }
        return [h2("I knew what you meant"), word, note(`You typed “${bad}” when you meant “${good}”, ${plural(count, "time")}.`),
          note(s.typos.slice(1).map(([b, c]) => `${b} ×${c}`).join("   "))];
      }, { post: `I typed "${bad}" when I meant "${good}" ${plural(count, "time")}.` });
    }

    if (s.ideas.length) {
      add("green", () => {
        const syntax = ({ name, line }) =>
          shell === "powershell" ? `function ${name} { ${line} @args }`
          : shell === "fish" ? `abbr -a ${name} '${line}'`
          : `alias ${name}='${line}'`;
        const saved = s.ideas.reduce((sum, i) => sum + i.saved, 0);
        return [h2(`You never asked, but I could’ve saved you ${fmt(saved)} keystrokes.`), el("ul", "ideas", ...s.ideas.map((idea) => {
          const copy = el("button", "", "Copy");
          copy.onclick = () => navigator.clipboard.writeText(syntax(idea)).then(() => (copy.textContent = "Copied"), () => (copy.textContent = "Select it"));
          return el("li", "", el("code", "", syntax(idea), el("small", "", `typed ${fmt(idea.count)} times in full`)), copy);
        }))];
      }, { hold: true, post: "Turns out a few aliases would save me a lot of typing.", caution: "Shows commands you ran. Look before you post." });
    }

    const noticed = confessions(s).slice(0, 6);
    if (noticed.length >= 2) {
      add("sun", () => [h2("Things I never brought up"), el("ul", "confessions", ...noticed.map(([n, text]) => el("li", "", el("b", "", fmt(n)), el("span", "", text))))], { post: "A few terminal habits I had not noticed before." });
    }

    add("red", () => [h2("If someone asked me about you, I’d say"), giant(s.persona, 13), note(s.tagline), emblem(s)], { split: true, post: `I got "${s.persona}" as my shell personality.` });
    add("ink", () => [receipt(s, year, who)], { hold: true, post: `Here is the receipt for ${fmt(s.total)} commands. I got "${s.persona}".` });
    return scenes;
  }

  window.Scenes = { build, el, confessions, emblem, setStill, COLORS };
})();
