import {
  $,
  api,
  block,
  bodyFor,
  check,
  controlTitle,
  esc,
  heading,
  label,
  metrics,
  num,
  post,
  table,
} from "./view.js";
import { plot2d, planePlot } from "./plots.js";

const option = (value, text) =>
  `<option value="${esc(value)}">${esc(text)}</option>`;
const selects = (id, title, options) =>
  `<label class="label" for="${id}">${esc(title)}</label><select id="${id}">${options}</select>`;
const pValueText = (v) =>
  v === null ? "не вычисляется" : v < 0.0001 ? "< 0,0001" : num(v, 4);

function requestError(error) {
  return error instanceof TypeError
    ? "Связь с сервером прервалась. Повторите запрос."
    : error.message;
}

function exportTable(filename, columns, rows) {
  const cell = (value) => {
    if (typeof value === "number") return String(value).replace(".", ",");
    let text = String(value ?? "");
    if (/^\s*[+=@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const csv = [columns, ...rows]
    .map((row) => row.map(cell).join(";"))
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function numericPreview(ds) {
  const headers = ds.columns.map(
    (name) =>
      label(ds, name) +
      (ds.numeric_columns.includes(name) ? " · число" : " · текст / пропуски"),
  );
  const rows = ds.rows
    .slice(0, 8)
    .map((row) =>
      row.map((cell) =>
        cell === null
          ? "пропуск"
          : typeof cell === "number"
            ? num(cell, 4)
            : cell,
      ),
    );
  return `<details class="card report"><summary>Предпросмотр данных · ${ds.rows.length} строк</summary>
    <p>${esc(ds.description || "")}</p>${table(headers, rows)}
    <p class="mini">Показано строк: ${rows.length} из ${ds.rows.length}.</p></details>`;
}

function diagnosticReport(ds, model) {
  const { lm, p_value } = model.breusch_pagan;
  const bp =
    p_value === null
      ? "Для этих остатков тест не определён."
      : p_value < 0.05
        ? "На уровне 5% данные дают основания отвергнуть гипотезу о постоянной дисперсии."
        : "На уровне 5% оснований отвергнуть гипотезу о постоянной дисперсии недостаточно.";
  const vifRows = model.vif.map((v) => [label(ds, v.name), num(v.value)]);
  const corr = ds.x.map((key, i) => [
    label(ds, key),
    ...model.correlation[i].map((v) => num(v)),
  ]);
  const sorted = model.row_indices
    .map((_, i) => i)
    .sort(
      (i, j) =>
        (model.cooks_d[j] ?? -Infinity) - (model.cooks_d[i] ?? -Infinity),
    )
    .slice(0, 10);
  const influence = sorted.map((i) => [
    model.row_indices[i] + 1,
    num(model.leverage[i]),
    num(model.studentized[i]),
    num(model.cooks_d[i]),
  ]);
  return block(
    "Диагностика",
    `<details open><summary>Дисперсия ошибок</summary>
    <p>Тест Бройша — Пагана в версии Кёнкера. LM = ${num(lm)}, p = ${esc(pValueText(p_value))}. ${bp}</p></details>
    <details><summary>Мультиколлинеарность</summary><p>VIF показывает, во сколько раз линейная связь с другими X увеличивает дисперсию оценки коэффициента при прочих равных в классической модели.</p>
    ${table(["Переменная", "VIF"], vifRows)}<h3>Корреляции регрессоров</h3>${table(["X", ...ds.x.map((k) => label(ds, k))], corr)}</details>
    <details><summary>Влияние наблюдений</summary><p>До десяти строк с наибольшим расстоянием Кука в текущей модели. Номер строки отсчитывается от первого наблюдения исходной таблицы. Сопоставьте положение по X и величину остатка.</p>
    ${table(["Строка", "Рычаг", "Внешне студ. остаток", "D Кука"], influence)}</details>
    <details><summary>Предпосылки модели</summary><p>Независимость наблюдений оценивают по способу сбора данных. Для экзогенности требуется обосновать, что средняя ошибка при заданных X равна нулю. График и статистические тесты одной регрессии этого установить не позволяют.</p></details>`,
  );
}

function renderReport(ds, model) {
  const rows = model.row_indices.map((i) => ds.rows[i]);
  const field = (key) => rows.map((row) => row[ds.columns.indexOf(key)]);
  const headers = [
    "Коэффициент",
    "Оценка",
    "SE",
    "t",
    "p",
    "ДИ 2,5%",
    "ДИ 97,5%",
  ];
  const terms = model.coefficients.map((c, i) => [
    i ? label(ds, ds.x[i - 1]) : "Константа",
    c.estimate,
    c.se,
    c.t,
    c.p_value,
    c.ci_low,
    c.ci_high,
  ]);
  const mode =
    model.covariance === "HC3" ? "HC3, t-аппроксимация" : "классические";
  const tabs = [
    option("resid", "Остатки и прогноз"),
    option("observed", "Наблюдения и модель"),
  ].join("");
  $("#analysis-result").innerHTML =
    metrics([
      ["Наблюдения", model.n],
      ["R²", num(model.r2)],
      ["Скорр. R²", num(model.adjusted_r2)],
      ["SER", num(model.ser)],
    ]) +
    block(
      "Коэффициенты МНК",
      `<p class="mini">Y: ${esc(label(ds, ds.y))} · X: ${esc(ds.x.map((k) => label(ds, k)).join(", "))}. Стандартные ошибки: ${mode}. Доверительные интервалы 95%. Исключено строк: ${model.dropped}.</p>
    ${table(
      headers,
      terms.map((row) =>
        row.map((v, i) => (i === 0 ? v : i === 4 ? pValueText(v) : num(v, 4))),
      ),
    )}
    <p class="small-note">SSE = ${num(model.sse)}. Остаточных степеней свободы: ${model.df_resid}. Ранг: ${model.rank}.</p>
    ${model.warnings.map((w) => '<p class="small-note">' + esc(w) + "</p>").join("")}
    <div class="buttons"><button id="download-coef" class="btn">Коэффициенты в CSV</button>
    <button id="download-sample" class="btn">Выборка и остатки в CSV</button></div>`,
    ) +
    block(
      "Графики модели",
      selects("analyzer-plot", "График", tabs) +
        '<div id="analysis-plot"></div><div id="plane-angle"></div>',
    ) +
    diagnosticReport(ds, model);

  $("#download-coef").onclick = () =>
    exportTable("coefficients.csv", headers, terms);
  $("#download-sample").onclick = () =>
    exportTable(
      "observations.csv",
      [
        "Строка",
        ds.y,
        ...ds.x,
        "Прогноз",
        "Остаток",
        "Рычаг",
        "D Кука",
        "Внешне студентизированный остаток",
      ],
      rows.map((row, i) => [
        model.row_indices[i] + 1,
        ...[ds.y, ...ds.x].map((key) => row[ds.columns.indexOf(key)]),
        model.fitted[i],
        model.residuals[i],
        model.leverage[i],
        model.cooks_d[i],
        model.studentized[i],
      ]),
    );

  // Keep SVG rendering bounded. Include extrema to retain the full three-dimensional axis spans.
  const y = field(ds.y),
    xs = ds.x.map(field);
  const cap = Math.min(400, model.n);
  const indices = new Set(
    Array.from({ length: cap }, (_, i) =>
      Math.floor((i * (model.n - 1)) / (cap - 1)),
    ),
  );
  for (const column of [y, ...xs, model.fitted, model.residuals]) {
    indices.add(column.indexOf(Math.min(...column)));
    indices.add(column.indexOf(Math.max(...column)));
  }
  const positions = [...indices].sort((a, b) => a - b);
  const sampled = (values) => positions.map((i) => values[i]);
  const c = model.coefficients.map((v) => v.estimate);
  function draw() {
    const observed = $("#analyzer-plot").value === "observed";
    let plot;
    if (observed && xs.length === 2) {
      const angle = (Number($("#analysis-angle").value) * Math.PI) / 180;
      plot = planePlot(
        sampled(xs[0]),
        sampled(xs[1]),
        sampled(y),
        c,
        { angle, elevation: 0.4, zoom: 1 },
        false,
        [...ds.x, ds.y].map((k) => label(ds, k)),
      );
    } else if (observed && xs.length === 1) {
      plot = plot2d({
        x: sampled(xs[0]),
        y: sampled(y),
        lines: [{ b0: c[0], b1: c[1] }],
        xLabel: label(ds, ds.x[0]),
        yLabel: label(ds, ds.y),
        title: "Наблюдения и прямая МНК",
      });
    } else {
      plot = plot2d({
        x: sampled(model.fitted),
        y: sampled(observed ? y : model.residuals),
        zero: !observed,
        lines: observed ? [{ b0: 0, b1: 1 }] : [],
        xLabel: "Прогноз ŷ",
        yLabel: observed ? label(ds, ds.y) : "Остаток e",
        title: observed
          ? "Наблюдения против прогноза, линия y = ŷ"
          : "Остатки против прогноза",
      });
    }
    const note =
      positions.length < model.n
        ? `На графике ${positions.length} из ${model.n} наблюдений. Оценка использует всю выборку.`
        : "";
    $("#analysis-plot").innerHTML = plot + '<p class="mini">' + note + "</p>";
  }
  function changePlot() {
    const plane = xs.length === 2 && $("#analyzer-plot").value === "observed";
    $("#plane-angle").innerHTML = plane
      ? '<label class="label" for="analysis-angle">Поворот плоскости</label><input type="range" id="analysis-angle" min="-180" max="180" value="35">'
      : "";
    if (plane) $("#analysis-angle").oninput = draw;
    draw();
  }
  $("#analyzer-plot").onchange = changePlot;
  changePlot();
}

export async function analyzer(signal, reset) {
  const catalog = await api("datasets", { signal });
  if (signal.aborted) return;
  $("#content").innerHTML =
    heading(
      "Анализ данных",
      "Выберите переменные и оцените линейную регрессию с константой.",
    ) +
    '<div class="two-grid"><section class="card controls">' +
    controlTitle("Данные") +
    selects(
      "source",
      "Набор данных",
      catalog.map((d) => option(d.id, d.title)).join("") +
        option("csv", "Свой CSV"),
    ) +
    `<div id="import-fields" hidden><label class="label" for="csv-file">Файл CSV · UTF-8, до 5 МиБ</label>
    <input type="file" id="csv-file" accept=".csv,text/csv">
    ${selects("delimiter", "Разделитель столбцов", option("comma", "Запятая") + option("semicolon", "Точка с запятой"))}
    ${selects("decimal", "Десятичный разделитель", option("dot", "Точка") + option("comma", "Запятая"))}<button id="retry-import" class="btn wide" hidden>Прочитать файл ещё раз</button></div>
    <p id="data-info" class="small-note"></p></section>
    <section class="card controls">${controlTitle("Спецификация")}<div id="settings"></div></section></div>
    <div id="analysis-status" role="status" aria-live="polite"></div><div id="preview"></div><div id="analysis-result"></div>`;
  $("#reset").onclick = reset;
  $("#source").value = "engel";

  let ds = null,
    request;
  signal.addEventListener("abort", () => request?.abort(), { once: true });
  function begin() {
    request?.abort();
    request = new AbortController();
    return request.signal;
  }
  function status(message, error = false) {
    const el = $("#analysis-status");
    el.className = error ? "error" : "status";
    el.textContent = message;
  }
  function invalidate() {
    request?.abort();
    $("#analysis-result").replaceChildren();
    status("");
  }
  const selectedX = () =>
    [...document.querySelectorAll("#predictors input:checked")].map(
      (input) => input.value,
    );
  function choices(keep) {
    const target = $("#response").value;
    const options = ds.numeric_columns.filter((key) => key !== target);
    $("#predictors").innerHTML = options
      .map(
        (key) =>
          `<label class="check"><input type="checkbox" value="${esc(key)}" ${keep.includes(key) ? "checked" : ""}> ${esc(label(ds, key))}</label>`,
      )
      .join("");
    $("#predictors").onchange = invalidate;
  }
  async function estimate() {
    invalidate();
    const x = selectedX(),
      y = $("#response").value;
    if (!x.length || x.length > 10) {
      status("Выберите от 1 до 10 объясняющих переменных.", true);
      return;
    }
    const active = begin();
    status("Идёт расчёт модели…");
    const snapshot = { ...ds, y, x };
    try {
      // Only transmit variables used by the regression; preserve original row ordering.
      const columns = [y, ...x],
        indexes = columns.map((key) => ds.columns.indexOf(key));
      const result = await post(
        "regression",
        bodyFor(snapshot, {
          columns,
          rows: ds.rows.map((row) => indexes.map((i) => row[i])),
          covariance: $("#covariance").value,
          drop_missing: $("#drop-missing").checked,
        }),
        active,
      );
      if (!active.aborted) {
        status("");
        renderReport(snapshot, result);
      }
    } catch (error) {
      if (!active.aborted) status(requestError(error), true);
    }
  }
  function configure() {
    $("#data-info").textContent =
      ds.description ||
      "Загруженные значения используются только для текущего анализа.";
    $("#preview").innerHTML = numericPreview(ds);
    if (ds.numeric_columns.length < 2) {
      status(
        "Для регрессии нужны хотя бы два числовых столбца. Проверьте содержимое CSV и параметры импорта.",
        true,
      );
      return;
    }
    $("#settings").innerHTML =
      selects(
        "response",
        "Зависимая переменная Y",
        ds.numeric_columns.map((key) => option(key, label(ds, key))).join(""),
      ) +
      '<fieldset><legend class="label">Объясняющие переменные X</legend><div class="checks" id="predictors"></div></fieldset>' +
      selects(
        "covariance",
        "Стандартные ошибки",
        option("classical", "Классические") + option("HC3", "Устойчивые HC3"),
      ) +
      '<div class="field">' +
      check("drop-missing", "Исключить строки с пропусками в X или Y") +
      '</div><button class="btn primary" id="estimate">Оценить модель</button>';
    $("#response").value = ds.y || ds.numeric_columns.at(-1);
    choices(ds.x || [ds.numeric_columns[0]]);
    $("#response").onchange = () => {
      const keep = selectedX();
      invalidate();
      choices(keep);
    };
    $("#covariance").onchange = invalidate;
    $("#drop-missing").onchange = invalidate;
    $("#estimate").onclick = estimate;
  }
  async function loadSource(autoFit = false) {
    invalidate();
    ds = null;
    $("#settings").replaceChildren();
    $("#preview").replaceChildren();
    $("#data-info").textContent = "";
    const active = begin(),
      source = $("#source").value,
      file = $("#csv-file").files[0];
    $("#retry-import").hidden = true;
    $("#import-fields").hidden = source !== "csv";
    if (source === "csv" && !file) {
      status("Выберите файл CSV.");
      return;
    }
    if (source === "csv" && file.size > 5 * 1024 ** 2) {
      status("CSV превышает допустимые 5 МиБ.", true);
      return;
    }
    status("Чтение данных…");
    try {
      const incoming =
        source === "csv"
          ? await api(
              "csv?" +
                new URLSearchParams({
                  delimiter: $("#delimiter").value,
                  decimal: $("#decimal").value,
                }),
              { method: "POST", body: file, signal: active },
            )
          : await api("datasets/" + encodeURIComponent(source), {
              signal: active,
            });
      if (active.aborted) return;
      ds = incoming;
      status("");
      configure();
      if (autoFit && ds.numeric_columns.length >= 2) await estimate();
    } catch (error) {
      if (!active.aborted) {
        status(requestError(error), true);
        $("#retry-import").hidden = source !== "csv";
      }
    }
  }
  $("#retry-import").onclick = () => loadSource();
  $("#source").onchange = () => loadSource(true);
  for (const id of ["csv-file", "delimiter", "decimal"])
    $("#" + id).onchange = () => loadSource();
  await loadSource(true);
}
