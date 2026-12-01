// All labels supplied by CSV files pass through esc before entering HTML or SVG.
export function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}
export const $ = (selector, root = document) => root.querySelector(selector);
// Creating Intl.NumberFormat for every plotted point dominates a redraw on small devices.
const formats = new Map();
export function num(value, precision = 3) {
  if (!Number.isFinite(value)) return "не вычисляется";
  const magnitude = Math.abs(value);
  const scientific =
    magnitude >= 1e8 || (magnitude > 0 && magnitude < 0.5 * 10 ** -precision);
  const key = scientific ? "sci" : precision;
  if (!formats.has(key)) {
    const options = scientific
      ? { notation: "scientific", maximumSignificantDigits: 4 }
      : { maximumFractionDigits: precision };
    formats.set(key, new Intl.NumberFormat("ru-RU", options));
  }
  return formats.get(key).format(value);
}
export const label = (dataset, key) =>
  Object.hasOwn(dataset.labels || {}, key) ? dataset.labels[key] : key;
const paths = {
  quizzes:
    '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m7 9 1.5 1.5L11 7m2 2h4m-10 6 1.5 1.5L11 13m2 2h4"/>',
  lab: '<path d="M9 3h6m-5 0v7L4 19a1.2 1.2 0 0 0 1 2h14a1.2 1.2 0 0 0 1-2l-6-9V3M8 15h8"/>',
  manual:
    '<path d="M3 4v16h18M6 16l13-11"/><circle cx="8" cy="11" r="1"/><circle cx="13" cy="13" r="1"/><circle cx="17" cy="6" r="1"/>',
  point:
    '<path d="M3 20l16-12"/><circle cx="7" cy="13" r="1.3"/><circle cx="14" cy="14" r="1.3"/><circle cx="19" cy="4" r="2"/>',
  plane: '<path d="M12 2l9 5v10l-9 5-9-5V7zm0 10L3 7m9 5l9-5m-9 5v10"/>',
  data: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11"/>',
  diagnostic: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  theory:
    '<path d="M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-3-1-7-1-10 1zm0 0v14"/>',
  cases:
    '<rect x="4" y="6" width="16" height="15" rx="2"/><path d="M8 6V3h8v3M8 11h8M8 15h5"/>',
  controls:
    '<path d="M4 6h4m5 0h7M4 12h10m5 0h1M4 18h2m5 0h9"/><circle cx="10.5" cy="6" r="2.5"/><circle cx="16.5" cy="12" r="2.5"/><circle cx="8.5" cy="18" r="2.5"/>',
  reset: '<path d="M3 10a9 9 0 1 1 1 8M3 4v6h6"/>',
  task: '<path d="M9 18h6m-5 3h4M8 14a7 7 0 1 1 8 0c-1 .8-1.5 1.7-1.5 3h-5c0-1.3-.5-2.2-1.5-3z"/>',
};
export function icon(key) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths[key] +
    "</svg>"
  );
}
export function heading(title, description, reset = true) {
  return (
    '<div class="heading"><div><h1>' +
    esc(title) +
    '</h1><p class="lead">' +
    esc(description) +
    "</p></div>" +
    (reset
      ? '<button class="btn" id="reset" title="Сбросить настройки">' +
        icon("reset") +
        " Сбросить</button>"
      : "") +
    "</div>"
  );
}
export function task(text) {
  return (
    '<div class="focus-task">' +
    icon("task") +
    "<div><b>Задание</b> " +
    esc(text) +
    "</div></div>"
  );
}
export const controlTitle = (text) =>
  '<div class="panel-title">' +
  icon("controls") +
  "<h2>" +
  esc(text) +
  "</h2></div>";
export function slider(id, name, symbol, value, min, max, step) {
  return (
    '<div class="field"><div class="field-row"><label class="field-name" for="' +
    id +
    '">' +
    esc(name) +
    " <small>" +
    symbol +
    "</small></label>" +
    '<input required type="number" id="' +
    id +
    '-number" aria-label="' +
    esc(name) +
    ', число" min="' +
    min +
    '" max="' +
    max +
    '" step="any" value="' +
    value +
    '"></div>' +
    '<input type="range" id="' +
    id +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '">' +
    '<div class="ends"><span>' +
    num(min) +
    "</span><span>" +
    num(max) +
    "</span></div></div>"
  );
}
export function bindSlider(id, change) {
  const range = $("#" + id),
    number = $("#" + id + "-number");
  range.addEventListener("input", () => {
    number.value = range.value;
    change(range.valueAsNumber);
  });
  number.addEventListener("input", () => {
    if (!Number.isFinite(number.valueAsNumber) || !number.validity.valid)
      return;
    range.value = number.value;
    change(number.valueAsNumber);
  });
  number.addEventListener("change", () => {
    if (!number.validity.valid || number.value === "") number.reportValidity();
  });
}
export const check = (id, text, on = false) =>
  '<label class="check"><input type="checkbox" id="' +
  id +
  '"' +
  (on ? " checked" : "") +
  ">" +
  esc(text) +
  "</label>";
export function table(headers, rows, extraClass = "") {
  return (
    '<div class="table-wrap ' +
    extraClass +
    '"><table><thead><tr>' +
    headers.map((h) => '<th scope="col">' + esc(h) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" + row.map((v) => "<td>" + esc(v) + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
export const metrics = (items) =>
  '<div class="metrics">' +
  items
    .map(
      ([title, value]) =>
        '<div class="card metric"><span>' +
        esc(title) +
        "</span><strong>" +
        esc(value) +
        "</strong></div>",
    )
    .join("") +
  "</div>";
export const block = (title, content) =>
  '<section class="card report"><h2>' +
  esc(title) +
  "</h2>" +
  content +
  "</section>";
export function chartCard(
  title,
  description,
  tabs = [
    ["graph", "График"],
    ["table", "Данные"],
  ],
) {
  return (
    '<section class="card"><div class="chart-head"><div><h2>' +
    esc(title) +
    '</h2><p class="mini">' +
    esc(description) +
    "</p></div>" +
    '<div class="segmented" aria-label="Представление">' +
    tabs
      .map(
        ([key, title], i) =>
          '<button data-tab="' +
          key +
          '" aria-pressed="' +
          (i === 0) +
          '">' +
          esc(title) +
          "</button>",
      )
      .join("") +
    '</div></div><div id="chart"></div><div id="formula" class="formula-band"></div></section>'
  );
}
export function legend(items) {
  return (
    '<div class="legend">' +
    items
      .map(
        ([style, text]) =>
          '<span><i class="swatch ' + style + '"></i>' + esc(text) + "</span>",
      )
      .join("") +
    "</div>"
  );
}
export function quiz(question, options) {
  return block(
    "Проверьте себя",
    '<form class="question"><b>' +
      esc(question) +
      "</b>" +
      options
        .map(
          (s, i) =>
            '<label><input required type="radio" name="answer" value="' +
            i +
            '">' +
            esc(s) +
            "</label>",
        )
        .join("") +
      '<div><button class="btn" type="submit">Проверить ответ</button></div><p class="feedback" aria-live="polite"></p></form>',
  );
}
export function bindQuiz(answer, reason) {
  $(".question")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const ok = Number(new FormData(event.target).get("answer")) === answer;
    $(".feedback").textContent =
      (ok ? "Верно. " : "Попробуйте ещё раз. ") + reason;
  });
}
export async function api(path, options = {}) {
  let r;
  try {
    r = await fetch("/api/" + path, options);
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Нет связи с сервером. Проверьте подключение и повторите действие.",
    );
  }
  if (!r.ok) {
    let detail;
    try {
      detail = (await r.json()).detail;
    } catch {}
    throw new Error(
      typeof detail === "string"
        ? detail
        : "Сервер не смог выполнить запрос. Повторите попытку.",
    );
  }
  return await r.json();
}
export const bodyFor = (ds, extra = {}) => ({
  columns: ds.columns,
  rows: ds.rows,
  x: ds.x,
  y: ds.y,
  covariance: "classical",
  drop_missing: false,
  ...extra,
});
export const post = (path, body, signal) =>
  api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
export const values = (ds, name) =>
  ds.rows.map((r) => r[ds.columns.indexOf(name)]);
export const equation = (coeffs, vars) =>
  "ŷ = " +
  num(coeffs[0]) +
  coeffs
    .slice(1)
    .map((b, i) => (b < 0 ? " − " : " + ") + num(Math.abs(b)) + " " + vars[i])
    .join("");
export function bindTabs(update) {
  document.querySelectorAll("[data-tab]").forEach((button) =>
    button.addEventListener("click", () => {
      document
        .querySelectorAll("[data-tab]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      update(button.dataset.tab);
    }),
  );
}
// Only the latest request for the active page may replace its results.
export function latest(signal, render, onError) {
  let serial = 0,
    timer,
    pending;
  signal.addEventListener(
    "abort",
    () => {
      clearTimeout(timer);
      pending?.abort();
    },
    { once: true },
  );
  return (delay = 0) => {
    const version = ++serial;
    clearTimeout(timer);
    pending?.abort();
    timer = setTimeout(async () => {
      if (signal.aborted) return;
      pending = new AbortController();
      try {
        await render(
          pending.signal,
          () => version === serial && !signal.aborted,
        );
      } catch (err) {
        if (version === serial && !signal.aborted && err.name !== "AbortError")
          onError(err);
      }
    }, delay);
  };
}
export function chartError(err) {
  $("#chart").innerHTML =
    '<p class="error" role="alert">' + esc(err.message) + "</p>";
  $("#formula").textContent = "Оценка недоступна";
  $("#results").replaceChildren();
}
