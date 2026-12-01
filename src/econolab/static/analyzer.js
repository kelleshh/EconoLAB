import {
  $,
  api,
  check,
  esc,
  heading,
  label,
  num,
  post,
  table,
} from "./view.js";
import { mountGraphs } from "./analysis-graphs.js";
import { mountSampleTests } from "./sample-tests.js";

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
  return `<details open><summary>Первые строки · ${ds.rows.length} строк</summary>
    ${table(headers, rows)}
    <p class="mini">Показано строк: ${rows.length} из ${ds.rows.length}.</p></details>`;
}

function terms(ds, model) {
  return model.coefficients.map((c, i) => [
    i ? label(ds, c.name) : "Константа",
    c.estimate,
    c.se,
    c.t,
    c.p_value,
    c.ci_low,
    c.ci_high,
  ]);
}

function coefficients(ds, model) {
  const headers = ["Коэффициент", "Оценка", "SE", "t", "p", "95% ДИ от", "до"];
  const data = terms(ds, model);
  const html = table(
    headers,
    data.map((row) =>
      row.map((v, j) => (j === 0 ? v : j === 4 ? pValueText(v) : num(v, 5))),
    ),
  );
  const names = [
    "Строка",
    ds.y,
    ...ds.x,
    "Факт (" + model.y_label + ")",
    "Прогноз (" + model.y_label + ")",
    "Остаток (" + model.y_label + ")",
    "Рычаг",
    "D Кука",
  ];
  const pane = $("#report-body");
  pane.innerHTML = `<h2>Коэффициенты МНК</h2><p class="mini">Зависимая переменная — ${esc(model.y_label)}. Стандартные ошибки — ${model.covariance === "HC3" ? "HC3, t-приближение" : "классические"}.</p>
    ${html}<p class="small-note">SSE = ${num(model.sse)} · SER = ${num(model.ser)} · остаточные степени свободы = ${model.df_resid}.</p>
    <div class="buttons report-download"><button id="download-coef" class="btn" type="button">Коэффициенты в CSV</button><button id="download-sample" class="btn" type="button">Выборка и остатки в CSV</button></div>`;
  $("#download-coef").onclick = () =>
    exportTable("coefficients.csv", headers, data);
  $("#download-sample").onclick = () =>
    exportTable(
      "observations.csv",
      names,
      model.row_indices.map((idx, i) => [
        idx + 1,
        ...[ds.y, ...ds.x].map((key) => ds.rows[idx][ds.columns.indexOf(key)]),
        model.y_observed[i],
        model.fitted[i],
        model.residuals[i],
        model.leverage[i],
        model.cooks_d[i],
      ]),
    );
}

function diagnostics(ds, model) {
  const corr = model.vif.map((v, i) => [
    label(ds, v.name),
    ...model.correlation[i].map((c) => num(c)),
  ]);
  const influence = model.row_indices
    .map((_, i) => i)
    .sort((a, b) => (model.cooks_d[b] ?? -1) - (model.cooks_d[a] ?? -1))
    .slice(0, 10)
    .map((i) => [
      model.row_indices[i] + 1,
      num(model.leverage[i]),
      num(model.studentized[i]),
      num(model.cooks_d[i]),
    ]);
  const testCards = model.tests
    .map((t) => {
      const decision =
        t.p_value === null
          ? "Недостаточно данных для вывода"
          : t.p_value < 0.05
            ? "H₀ отвергается на уровне 5%"
            : "Оснований отвергнуть H₀ на уровне 5% недостаточно";
      return `<details class="test-result"><summary><span>${esc(t.title)}</span><span class="mini">p ${t.p_value === null ? "не определено" : t.p_value < 0.0001 ? "&lt; 0,0001" : "= " + num(t.p_value, 4)}</span></summary><p>H₀. ${esc(t.null_hypothesis)}</p><p>${esc(t.distribution)} · статистика ${num(t.statistic, 4)}. ${esc(decision)}.</p><p class="small-note">${esc(t.note)}</p></details>`;
    })
    .join("");
  return `<h2>Диагностика модели</h2><p class="mini">Нажмите на название теста, чтобы увидеть гипотезу и вывод.</p>${testCards}
    <details class="test-result"><summary>Ранг и мультиколлинеарность</summary><p>Ранг матрицы ${model.rank} из ${model.p}. VIF относится к каждому члену построенной спецификации. Высокие значения указывают на трудности в оценке отдельных коэффициентов.</p>
    ${table(
      ["Член модели", "VIF"],
      model.vif.map((v) => [label(ds, v.name), num(v.value)]),
    )}
    <h3>Корреляции членов модели</h3>${table(["", ...model.vif.map((v) => label(ds, v.name))], corr)}</details>
    <details class="test-result"><summary>Влияние наблюдений</summary><p>Показаны до десяти строк с наибольшим расстоянием Кука. Рычаг характеризует положение по факторам. Большой студентизированный остаток указывает на необычное значение отклика при данном X.</p>
    ${table(["Строка", "Рычаг", "Внешне студ. остаток", "D Кука"], influence)}</details>
    <details class="test-result"><summary>Границы проверки условий Гаусса — Маркова</summary><p>При линейности по параметрам, полном ранге, условном среднем ошибки E(u | X) = 0 и условной ковариации ошибок σ²I оценки МНК имеют наименьшую дисперсию среди линейных несмещённых оценок. Полный ранг проверен по матрице модели. Экзогенность и независимость наблюдений нужно обосновать устройством исследования. Для LPM дисперсия обычно зависит от вероятности события.</p></details>`;
}

function sampleInfo(ds) {
  const href = ds.source_url?.startsWith("https://") ? ds.source_url : null;
  const metadata = ds.columns.map((key) => [
    key,
    label(ds, key),
    ds.units?.[key] || "—",
    ds.numeric_columns.includes(key) ? "число" : "текст / пропуски",
  ]);
  return `<h2>${esc(ds.title || ds.filename || "Загруженные данные")}</h2><p>${esc(ds.description || "")}</p>
    ${ds.source ? `<p class="small-note">Источник — ${href ? `<a href="${esc(href)}" target="_blank" rel="noreferrer">${esc(ds.source)}</a>` : esc(ds.source)}. ${esc(ds.license || "")}</p>` : ""}
    <details class="test-result"><summary>Переменные и единицы измерения</summary>${table(["Столбец", "Значение", "Единицы", "Тип"], metadata)}</details>
    ${numericPreview(ds)}`;
}

const panes = [
  ["graphs", "Графики"],
  ["coef", "Коэффициенты"],
  ["diagnostics", "Диагностика"],
  ["tests", "Гипотезы"],
  ["data", "Таблица"],
];

export async function analyzer(signal, reset, initial) {
  const [catalog, models] = await Promise.all([
    api("datasets", { signal }),
    api("models", { signal }),
  ]);
  if (signal.aborted) return;
  const groups = [
    ...new Set(catalog.map((d) => d.collection || "Учебные наборы")),
  ];
  const options = groups
    .map(
      (group) =>
        `<optgroup label="${esc(group)}">${catalog
          .filter((d) => (d.collection || "Учебные наборы") === group)
          .map((d) => option(d.id, d.title))
          .join("")}</optgroup>`,
    )
    .join("");
  $("#content").innerHTML =
    heading(
      "Анализ данных",
      "Оцените зависимость и проверьте её по наблюдениям.",
    ) +
    `<div class="analysis-tools card"><div>${selects("source", "Набор данных", options + option("csv", "Загрузить свой CSV…"))}</div>
    <div>${selects("model-spec", "Форма модели", models.map((m) => option(m.id, m.title)).join(""))}</div>
    <button id="estimate" class="btn primary" type="button">Оценить модель</button></div>
    <div id="import-fields" class="card csv-settings" hidden><div><label class="label" for="csv-file">Файл CSV · UTF-8, до 5 МиБ</label><input type="file" id="csv-file" accept=".csv,text/csv"></div>
    <div>${selects("delimiter", "Разделитель полей", option("comma", "Запятая") + option("semicolon", "Точка с запятой"))}</div>
    <div>${selects("decimal", "Десятичный знак", option("dot", "Точка") + option("comma", "Запятая"))}</div><button id="retry-import" type="button" class="btn" hidden>Прочитать файл ещё раз</button></div>
    <div id="analysis-status" role="status" aria-live="polite"></div>
    <div class="analysis-layout"><section id="analysis-result" class="card">
    <div class="analysis-tabs" id="report-tabs" aria-label="Результаты анализа">${panes.map(([id, name]) => `<button type="button" data-pane="${id}">${name}</button>`).join("")}</div>
    <div id="report-body"></div><div id="model-metrics"></div></section>
    <aside class="card controls analysis-settings"><h2>Переменные</h2><div id="settings"></div><div id="model-guide"></div></aside></div>`;
  $("#source").value = catalog.some((d) => d.id === initial)
    ? initial
    : "engel";
  $("#reset").onclick = reset;
  let ds = null,
    report = null,
    pane = "graphs",
    request,
    disposeGraph,
    paneSignal,
    activeModel;
  const modelDef = () => models.find((m) => m.id === $("#model-spec").value);
  signal.addEventListener(
    "abort",
    () => {
      request?.abort();
      disposeGraph?.();
      paneSignal?.abort();
    },
    { once: true },
  );
  function begin() {
    request?.abort();
    request = new AbortController();
    return request.signal;
  }
  function status(text, error = false) {
    const el = $("#analysis-status");
    el.className = error ? "error" : "status";
    el.textContent = text;
  }
  function clearReport() {
    if (ds && $("#response")) {
      const x = selectedX(),
        suggested = ds.x || [];
      const matches =
        ds.y === $("#response").value &&
        x.length === suggested.length &&
        x.every((key) => suggested.includes(key));
      $(".heading .lead").textContent =
        matches && ds.question
          ? ds.question
          : "Изучите связь выбранного отклика с факторами.";
    }
    request?.abort();
    report = null;
    status("");
    $("#model-metrics").replaceChildren();
    showPane();
  }
  function showPane() {
    disposeGraph?.();
    disposeGraph = null;
    paneSignal?.abort();
    paneSignal = new AbortController();
    document
      .querySelectorAll("[data-pane]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.pane === pane)),
      );
    const body = $("#report-body");
    body.replaceChildren();
    $("#model-metrics").hidden = !report || pane !== "graphs";
    if (!ds) {
      body.innerHTML =
        '<p class="plot-empty">Выберите набор данных или загрузите CSV.</p>';
      return;
    }
    if (pane === "data") {
      body.innerHTML = sampleInfo(ds);
      return;
    }
    if (pane === "tests") {
      mountSampleTests(body, ds, paneSignal.signal);
      return;
    }
    if (!report) {
      body.innerHTML =
        '<p class="plot-empty">Выберите переменные и нажмите «Оценить модель».</p>';
      return;
    }
    if (pane === "graphs")
      disposeGraph = mountGraphs(
        body,
        report.dataset,
        report.model,
        activeModel,
      );
    if (pane === "coef") coefficients(report.dataset, report.model);
    if (pane === "diagnostics")
      body.innerHTML = diagnostics(report.dataset, report.model);
  }
  document.querySelectorAll("[data-pane]").forEach(
    (b) =>
      (b.onclick = () => {
        pane = b.dataset.pane;
        showPane();
      }),
  );
  const selectedX = () =>
    Array.from(
      document.querySelectorAll("#predictors input:checked"),
      (i) => i.value,
    );
  function choices(keep) {
    const options = ds.numeric_columns.filter(
      (key) => key !== $("#response").value,
    );
    $("#predictors").innerHTML = options
      .map(
        (key) =>
          `<label class="check"><input type="checkbox" value="${esc(key)}" ${keep.includes(key) ? "checked" : ""}>${esc(label(ds, key))}</label>`,
      )
      .join("");
  }
  function guide() {
    const m = modelDef();
    if (!m) return;
    $("#model-guide").innerHTML =
      `<div class="model-equation">${esc(m.formula)}</div><p>${esc(m.requirements)}</p>
       <details><summary>Как читать модель</summary><p>${esc(m.interpretation)}</p></details>`;
    const covariance = $("#covariance");
    if (covariance) {
      covariance.disabled = m.id === "lpm";
      if (m.id === "lpm") covariance.value = "HC3";
    }
  }
  async function estimate() {
    clearReport();
    if (!ds || !$("#response")) {
      status("Выберите набор с двумя или более числовыми переменными.", true);
      return;
    }
    const x = selectedX(),
      y = $("#response").value,
      form = modelDef();
    if (x.length < form.min_x || x.length > form.max_x) {
      status(`Проверьте выбор X. ${form.requirements}`, true);
      return;
    }
    const snapshot = { ...ds, x, y },
      columns = [y, ...x],
      indexes = columns.map((k) => ds.columns.indexOf(k));
    const active = begin();
    status("Расчёт модели…");
    try {
      const model = await post(
        "regression",
        {
          columns,
          rows: ds.rows.map((row) => indexes.map((i) => row[i])),
          x,
          y,
          covariance: $("#covariance").value,
          drop_missing: $("#drop-missing").checked,
          specification: form.id,
          extended: true,
        },
        active,
      );
      if (active.aborted) return;
      activeModel = form;
      report = { dataset: snapshot, model };
      const mode = model.covariance === "HC3" ? "HC3" : "классические SE";
      $("#model-metrics").innerHTML =
        `<div><span>Наблюдения</span><strong>${model.n}</strong></div><div><span>R²</span><strong>${num(model.r2)}</strong></div>
      <div><span>Скорр. R²</span><strong>${num(model.adjusted_r2)}</strong></div><div><span>Ошибки</span><strong>${mode}</strong></div>`;
      showPane();
      const messages = [
        ...(model.dropped
          ? [`Исключено строк с пропусками: ${model.dropped}.`]
          : []),
        ...model.warnings,
      ];
      status(messages.join(" "));
    } catch (e) {
      if (!active.aborted) status(requestError(e), true);
    }
  }
  function configure() {
    $(".heading .lead").textContent =
      ds.question || "Выберите отклик и факторы для своего исследования.";
    const numeric = ds.numeric_columns;
    const canFit = numeric.length >= 2;
    $("#estimate").disabled = !canFit;
    $("#model-spec").disabled = !canFit;
    if (!canFit) {
      pane = "tests";
      $(".heading .lead").textContent =
        "Выберите гипотезу для загруженных переменных.";
    }
    $("#settings").innerHTML =
      numeric.length < 2
        ? "<p>Для регрессии нужны числовой отклик и числовой фактор. Для этого набора доступны проверки по исходным данным.</p>"
        : selects(
            "response",
            "Отклик Y",
            numeric.map((k) => option(k, label(ds, k))).join(""),
          ) +
          '<fieldset><legend class="label">Факторы X</legend><div id="predictors"></div></fieldset>' +
          selects(
            "covariance",
            "Стандартные ошибки",
            option("classical", "Классические") +
              option("HC3", "Устойчивые HC3"),
          ) +
          '<div class="missing-check">' +
          check("drop-missing", "Исключить строки с пропусками") +
          "</div>";
    if (numeric.length >= 2) {
      $("#response").value = ds.y || numeric.at(-1);
      choices(ds.x || [numeric[0]]);
      $("#response").onchange = () => {
        const keep = selectedX();
        choices(keep);
        clearReport();
      };
      $("#predictors").onchange = clearReport;
      $("#covariance").onchange = clearReport;
      $("#drop-missing").onchange = clearReport;
    }
    if (canFit) guide();
    showPane();
  }
  async function loadSource(auto = false) {
    $(".heading .lead").textContent =
      $("#source").value === "csv"
        ? "Загрузите таблицу с одной строкой на наблюдение."
        : "Выберите пример и форму зависимости.";
    ds = null;
    $("#estimate").disabled = true;
    $("#model-spec").disabled = true;
    clearReport();
    $("#settings").replaceChildren();
    $("#model-guide").replaceChildren();
    const active = begin(),
      source = $("#source").value,
      file = $("#csv-file").files[0];
    $("#import-fields").hidden = source !== "csv";
    $("#retry-import").hidden = true;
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
      if (file && source === "csv") ds.filename = file.name;
      $("#model-spec").value = ds.example_model || "linear";
      status("");
      configure();
      if (auto && ds.numeric_columns.length >= 2) await estimate();
    } catch (e) {
      if (!active.aborted) {
        status(requestError(e), true);
        $("#retry-import").hidden = source !== "csv";
      }
    }
  }
  $("#model-spec").onchange = () => {
    guide();
    if (ds) estimate();
  };
  $("#estimate").onclick = () => {
    if (pane === "tests" || pane === "data") pane = "graphs";
    estimate();
  };
  $("#retry-import").onclick = () => loadSource();
  $("#source").onchange = () => loadSource(true);
  for (const id of ["csv-file", "delimiter", "decimal"])
    $("#" + id).onchange = () => loadSource();
  await loadSource(true);
}
