import { MIN_CHECKED, accuracy, computeStats, sessionMinutes } from "./stats.js";

const SVG = "http://www.w3.org/2000/svg";

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

const shortDate = (date) => new Date(date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const longDate = (date) => new Date(date).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

/** Rounds an axis maximum up to a clean number that splits into two even steps. */
function niceMax(value) {
  for (const step of [10, 20, 30, 40, 60, 90, 120, 180, 240]) if (value <= step) return step;
  return Math.ceil(value / 60) * 60;
}

function tile(label, value, note) {
  return el("div", { className: "tile" }, el("span", { className: "tile-label", textContent: label }), el("strong", { textContent: value }), el("span", { className: "tile-note", textContent: note }));
}

// One shared tooltip follows whichever mark is hovered or focused.
function attachTooltip(root) {
  const tip = el("div", { className: "viz-tip", hidden: true });
  root.append(tip);
  return {
    bind(target, lines) {
      const show = () => {
        tip.replaceChildren(...lines.map((line, i) => el(i ? "span" : "strong", { textContent: line })));
        tip.hidden = false;
        const box = target.getBoundingClientRect();
        const host = root.getBoundingClientRect();
        const left = box.left + box.width / 2 - host.left - tip.offsetWidth / 2;
        tip.style.left = `${Math.min(Math.max(0, left), host.width - tip.offsetWidth)}px`;
        tip.style.top = `${box.top - host.top - tip.offsetHeight - 8}px`;
      };
      const hide = () => (tip.hidden = true);
      target.addEventListener("pointerenter", show);
      target.addEventListener("pointerleave", hide);
      target.addEventListener("focus", show);
      target.addEventListener("blur", hide);
    },
  };
}

function chartFrame(title, subtitle) {
  const box = el("figure", { className: "chart" }, el("figcaption", {}, el("strong", { textContent: title }), el("span", { textContent: subtitle })));
  return box;
}

function grid(chart, { left, right, top, bottom, width, height }, ticks, format) {
  for (const tick of ticks) {
    const y = top + (height - top - bottom) * (1 - tick.at);
    chart.append(svg("line", { x1: left, x2: width - right, y1: y, y2: y, class: "viz-grid" }));
    chart.append(svg("text", { x: left - 8, y: y + 4, "text-anchor": "end", class: "viz-axis" }, format(tick.value)));
  }
}

function minutesChart(daily) {
  const figure = chartFrame("Minutos por dia", "Últimos 14 dias");
  const tips = attachTooltip(figure);
  const frame = { width: 560, height: 220, left: 40, right: 12, top: 22, bottom: 30 };
  const chart = svg("svg", { viewBox: `0 0 ${frame.width} ${frame.height}`, role: "img", "aria-label": "Minutos de prática por dia nos últimos 14 dias" });
  const max = niceMax(Math.max(...daily.map((day) => day.minutes), 1));
  grid(chart, frame, [0, 0.5, 1].map((at) => ({ at, value: max * at })), (value) => `${value}`);

  const plotHeight = frame.height - frame.top - frame.bottom;
  const slot = (frame.width - frame.left - frame.right) / daily.length;
  const baseline = frame.top + plotHeight;
  const peak = daily.reduce((best, day) => (day.minutes > best.minutes ? day : best), daily[0]);

  daily.forEach((day, i) => {
    const barWidth = Math.min(22, slot - 6);
    const x = frame.left + slot * i + (slot - barWidth) / 2;
    const barHeight = (day.minutes / max) * plotHeight;
    if (day.minutes > 0) {
      const r = Math.min(4, barHeight);
      const top = baseline - barHeight;
      // Rounded at the data end, square at the baseline.
      chart.append(svg("path", { d: `M${x} ${baseline} V${top + r} Q${x} ${top} ${x + r} ${top} H${x + barWidth - r} Q${x + barWidth} ${top} ${x + barWidth} ${top + r} V${baseline} Z`, class: "viz-mark" }));
      if (day === peak) chart.append(svg("text", { x: x + barWidth / 2, y: top - 6, "text-anchor": "middle", class: "viz-value" }, `${day.minutes} min`));
    }
    if (i % 2 === 1 || i === daily.length - 1) {
      chart.append(svg("text", { x: x + barWidth / 2, y: frame.height - 10, "text-anchor": "middle", class: "viz-axis" }, i === daily.length - 1 ? "hoje" : shortDate(day.date)));
    }
    const hit = svg("rect", { x: frame.left + slot * i, y: frame.top, width: slot, height: plotHeight, class: "viz-hit", tabindex: 0 });
    tips.bind(hit, [longDate(day.date), day.minutes ? `${day.minutes} min em ${day.sessions} ${day.sessions === 1 ? "sessão" : "sessões"}` : "Sem prática"]);
    chart.append(hit);
  });
  chart.append(svg("line", { x1: frame.left, x2: frame.width - frame.right, y1: baseline, y2: baseline, class: "viz-baseline" }));
  figure.append(chart);
  return figure;
}

function accuracyChart(perSession) {
  const figure = chartFrame("Falas sem correção", `Por sessão de prática com ${MIN_CHECKED} falas ou mais, as 12 mais recentes`);
  if (!perSession.length) {
    figure.append(el("p", { className: "viz-empty", textContent: `Aparece depois de uma atividade com pelo menos ${MIN_CHECKED} falas corrigidas.` }));
    return figure;
  }
  const tips = attachTooltip(figure);
  const frame = { width: 560, height: 220, left: 44, right: 78, top: 22, bottom: 30 };
  const chart = svg("svg", { viewBox: `0 0 ${frame.width} ${frame.height}`, role: "img", "aria-label": "Percentual de falas sem correção por sessão" });
  grid(chart, frame, [0, 0.5, 1].map((at) => ({ at, value: at * 100 })), (value) => `${value}%`);

  const plotWidth = frame.width - frame.left - frame.right;
  const plotHeight = frame.height - frame.top - frame.bottom;
  const baseline = frame.top + plotHeight;
  const yOf = (pct) => frame.top + plotHeight * (1 - pct / 100);
  const points = perSession.map((entry, i) => ({
    x: frame.left + (perSession.length === 1 ? plotWidth / 2 : (plotWidth * i) / (perSession.length - 1)),
    y: yOf(entry.pct),
  }));
  const last = points.at(-1);

  let averageY = null;
  if (points.length > 1) {
    const line = points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ");
    chart.append(svg("path", { d: `${line} L${last.x} ${baseline} L${points[0].x} ${baseline} Z`, class: "viz-area" }));
    // The average over the plotted sessions, weighted by how many lines each one had.
    const average = Math.round((perSession.reduce((sum, e) => sum + e.clean, 0) / perSession.reduce((sum, e) => sum + e.checked, 0)) * 100);
    averageY = yOf(average);
    chart.append(svg("line", { x1: frame.left, x2: frame.width - frame.right, y1: averageY, y2: averageY, class: "viz-reference" }));
    chart.append(svg("text", { x: frame.width - frame.right + 8, y: yOf(average) + 4, class: "viz-axis" }, `média ${average}%`));
    chart.append(svg("path", { d: line, class: "viz-line" }));
  }

  // Sessions on the same day are told apart by the time they started.
  const sameDay = new Set(perSession.map((entry) => shortDate(entry.startedAt))).size === 1;
  const when = (entry) => (sameDay ? new Date(entry.startedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : shortDate(entry.startedAt));
  points.forEach((p, i) => {
    const entry = perSession[i];
    chart.append(svg("circle", { cx: p.x, cy: p.y, r: 4.5, class: "viz-dot" }));
    const hit = svg("circle", { cx: p.x, cy: p.y, r: 14, class: "viz-hit", tabindex: 0 });
    tips.bind(hit, [`${entry.pct}% sem correção`, `${entry.clean} de ${entry.checked} falas`, `${entry.title} · ${shortDate(entry.startedAt)} ${new Date(entry.startedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`]);
    chart.append(hit);
  });
  // The end label sits above its point, or below when the average line would run through it.
  const above = last.y - 10;
  const labelY = averageY !== null && Math.abs(above - 4 - averageY) < 10 ? last.y + 20 : above;
  chart.append(svg("text", { x: last.x, y: labelY, "text-anchor": points.length > 1 ? "end" : "middle", class: "viz-value" }, `${perSession.at(-1).pct}%`));
  chart.append(svg("text", { x: points[0].x, y: frame.height - 10, "text-anchor": points.length > 1 ? "start" : "middle", class: "viz-axis" }, when(perSession[0])));
  if (points.length > 1) chart.append(svg("text", { x: last.x, y: frame.height - 10, "text-anchor": "end", class: "viz-axis" }, when(perSession.at(-1))));
  figure.append(chart);
  return figure;
}

function errorList(topErrors) {
  const box = el("section", { className: "panel" }, el("h3", { textContent: "Erros mais frequentes" }));
  if (!topErrors.length) {
    box.append(el("p", { className: "viz-empty", textContent: "Nenhuma correção registrada ainda." }));
    return box;
  }
  const list = el("ul", { className: "error-list" });
  for (const fix of topErrors) {
    const row = el("li", {}, el("span", { className: "count", textContent: `${fix.count}×` }));
    const text = el("div", { className: "fix" }, el("del", { textContent: fix.original }), " → ", el("ins", { textContent: fix.corrected }), el("em", { textContent: fix.explanation }));
    row.append(text);
    list.append(row);
  }
  box.append(list);
  return box;
}

function historyTable(history) {
  const box = el("section", { className: "panel" }, el("h3", { textContent: "Últimas sessões" }));
  const table = el("table", {}, el("thead", {}, el("tr", {}, ...["Data", "Atividade", "Duração", "Falas", "Sem correção"].map((h) => el("th", { textContent: h })))));
  const body = el("tbody");
  for (const session of history) {
    const result = session.mode === "practice" ? accuracy([session]) : null;
    body.append(
      el("tr", {}, ...[shortDate(session.startedAt), session.title, `${sessionMinutes(session)} min`, `${session.turns.length}`, result ? `${result.pct}%` : "–"].map((cell) => el("td", { textContent: cell }))),
    );
  }
  table.append(body);
  box.append(table);
  return box;
}

export function renderDashboard(container, sessions) {
  if (!sessions.length) {
    container.replaceChildren(el("p", { className: "viz-empty", textContent: "Seu progresso aparece aqui depois da primeira conversa." }));
    return;
  }
  const stats = computeStats(sessions);
  const recent = stats.recentAccuracy;
  container.replaceChildren(
    el(
      "div",
      { className: "tiles" },
      tile("Sequência", `${stats.streak} ${stats.streak === 1 ? "dia" : "dias"}`, stats.streak ? "seguidos praticando" : "pratique hoje para começar"),
      tile("Esta semana", `${stats.daysThisWeek} de 7`, "dias com prática"),
      tile("Tempo total", `${stats.totalMinutes} min`, `em ${stats.totalSessions} ${stats.totalSessions === 1 ? "sessão" : "sessões"}`),
      tile("Falas sem correção", recent ? `${recent.pct}%` : "–", recent ? `${recent.clean} de ${recent.checked}, últimas 7 sessões` : "sem correções registradas"),
    ),
    el("div", { className: "charts" }, minutesChart(stats.daily), accuracyChart(stats.perSession)),
    el("div", { className: "charts" }, errorList(stats.topErrors), historyTable(stats.history)),
  );
}
