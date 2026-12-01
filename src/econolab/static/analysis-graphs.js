import { $, esc, label, legend, num, post } from "./view.js";
import { plot2d } from "./plots.js";
import { drawSurface } from "./analysis-surface.js";

const option = ([key, text]) => `<option value="${key}">${text}</option>`;

// Fit, tests and quantiles use every complete row. Keep the plot small while retaining
// extremes and the most influential observations, which matter for these views.
function plotRows(model, columns) {
  if (model.n <= 360) return model.row_indices.map((_, i) => i);
  const indexes = new Set(
    Array.from({ length: 335 }, (_, i) =>
      Math.round((i * (model.n - 1)) / 334),
    ),
  );
  for (const values of columns) {
    let low, high;
    values.forEach((v, i) => {
      if (!Number.isFinite(v)) return;
      if (low === undefined || v < values[low]) low = i;
      if (high === undefined || v > values[high]) high = i;
    });
    if (low !== undefined) {
      indexes.add(low);
      indexes.add(high);
    }
  }
  model.cooks_d
    .map((d, i) => [d, i])
    .filter(([d]) => d !== null)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 10)
    .forEach(([, i]) => indexes.add(i));
  return [...indexes].sort((a, b) => a - b);
}

function describeFit(specification, model, yName, xName) {
  const slope = model.coefficients[1].estimate;
  switch (specification.id) {
    case "log_log":
      return `Увеличению X «${xName}» на 1% соответствует изменение геометрического среднего Y «${yName}» на ${num(100 * Math.expm1(slope * Math.log1p(0.01)), 3)}% по оценённой модели.`;
    case "log_level":
      return `Разнице X в одну единицу соответствует изменение геометрического среднего Y на ${num(100 * Math.expm1(slope), 3)}% по модели.`;
    case "level_log":
      return `При удвоении X прогноз Y меняется на ${num(slope * Math.log(2), 3)} единицы. Абсолютное изменение X, нужное для удвоения, зависит от его начального уровня.`;
    case "spline":
      return `Узел c = ${num(model.knot)}. Оценённый наклон до узла равен ${num(slope)}, после узла — ${num(slope + model.coefficients[2].estimate)}.`;
    case "linear":
      return `При росте X на единицу прогноз Y меняется на ${num(slope, 4)} единицы. Точки показывают разброс отдельных наблюдений вокруг прямой.`;
    case "lpm":
      return `По этой модели разнице X в одну единицу соответствует разница вероятности события Y = 1 в ${num(slope * 100, 3)} процентного пункта. Прогноз линейной модели может выйти за пределы от 0 до 1.`;
    default:
      return specification.interpretation;
  }
}

export function mountGraphs(host, ds, model, specification) {
  const isLog = ["log_level", "log_log"].includes(specification.id);
  const withUnit = (key) =>
    ds.units?.[key] ? label(ds, key) + ", " + ds.units[key] : label(ds, key);
  const yName = label(ds, ds.y),
    scaleY = isLog ? `ln(${yName})` : yName;
  const field = (key) => {
    const index = ds.columns.indexOf(key);
    return model.row_indices.map((i) => ds.rows[i][index]);
  };
  const y = field(ds.y),
    xs = ds.x.map(field),
    rawNames = ds.x.map(withUnit);
  const sampled = plotRows(model, [
    ...xs,
    y,
    model.fitted,
    model.residuals,
    model.studentized,
    model.leverage,
  ]);
  const select = (v) => sampled.map((i) => v[i]),
    ids = sampled.map((i) => model.row_indices[i] + 1);
  // Exponentiating a well-defined log fit can overflow its display range.
  // Use a single scale for both observations and the entire fitted geometry.
  const logGrid =
    model.geometry.curve?.y ?? model.geometry.surface?.z.flat() ?? [];
  const logScale =
    isLog && [...model.y_observed, ...logGrid].some((v) => Math.abs(v) > 575);
  const shapeY = logScale ? model.y_observed : y;
  const shapeLabel = logScale ? scaleY : withUnit(ds.y);
  const reference =
    isLog && !logScale ? "Геометрическое среднее по модели" : "Модель";
  const views = [
    ...(model.geometry.curve ? [["form", "Форма зависимости"]] : []),
    ...(model.geometry.surface ? [["surface", "Поверхность в 3D"]] : []),
    ["predicted", "Наблюдения и прогноз"],
    ["resid", "Остатки и прогноз"],
    ["influence", "Рычаг и влияние"],
    ...(model.qq ? [["qq", "Нормальный Q–Q график"]] : []),
  ];
  host.innerHTML = `<div class="analysis-plot-head"><div><h2>${esc(yName)}</h2><span class="mini">${esc(specification.title)} · n = ${model.n}</span></div>
    <label>График<select id="analyzer-plot">${views.map(option).join("")}</select></label></div>
    <div id="analysis-plot"></div><div class="comparison" hidden><label class="check"><input type="checkbox" id="compare-linear">Сравнить с прямой</label><output aria-live="polite"></output></div><p id="graph-reading" class="analysis-caption"></p>`;
  let dispose, baseline, pending;
  const compare = $("#compare-linear", host);
  const comparison = $(".comparison", host);
  const feedback = $("output", comparison);
  compare.onchange = async () => {
    pending?.abort();
    if (!compare.checked || baseline) {
      feedback.textContent = "";
      render();
      return;
    }
    pending = new AbortController();
    const { signal } = pending;
    feedback.textContent = "Расчёт линейной модели…";
    try {
      const result = await post(
        "regression",
        {
          columns: [ds.x[0], ds.y],
          x: [ds.x[0]],
          y: ds.y,
          rows: xs[0].map((v, i) => [v, y[i]]),
          covariance: "classical",
          drop_missing: false,
        },
        signal,
      );
      if (signal.aborted) return;
      baseline = result;
      render();
    } catch (e) {
      if (signal.aborted) return;
      compare.checked = false;
      feedback.textContent = "Линейная оценка недоступна. Повторите попытку.";
    }
  };
  function render() {
    dispose?.();
    dispose = null;
    const mode = $("#analyzer-plot", host).value,
      chart = $("#analysis-plot", host);
    comparison.hidden =
      mode !== "form" ||
      !["level_log", "quadratic", "cubic", "spline", "reciprocal"].includes(
        specification.id,
      );
    const compareFit = compare.checked && baseline && !comparison.hidden;
    if (compareFit)
      feedback.textContent = `SSE прямой: ${num(baseline.sse)} · SSE выбранной формы: ${num(model.sse)} · n = ${model.n}`;
    let description,
      marks = [],
      plot;
    const prediction = (v) => (isLog && !logScale ? Math.exp(v) : v);
    if (mode === "surface") {
      const mesh = model.geometry.surface;
      const axes = [...rawNames, shapeLabel];
      dispose = drawSurface(
        chart,
        { ...mesh, z: mesh.z.map((row) => row.map(prediction)) },
        sampled.map((i) => [xs[0][i], xs[1][i], shapeY[i]]),
        axes,
      );
      marks = [
        ["dot", "Наблюдения"],
        ["", reference],
      ];
      description = `X₁ — ${rawNames[0]}, X₂ — ${rawNames[1]}, Y — ${shapeLabel}. Цветная сетка показывает прогноз внутри прямоугольника значений X. Его углы могут содержать мало наблюдений.`;
    } else if (mode === "form") {
      const curve = model.geometry.curve;
      plot = plot2d({
        width: host.clientWidth,
        x: select(xs[0]),
        y: select(shapeY),
        ids,
        curve: { x: curve.x, y: curve.y.map(prediction) },
        lines: compareFit
          ? [
              {
                b0: baseline.coefficients[0].estimate,
                b1: baseline.coefficients[1].estimate,
                manual: true,
              },
            ]
          : [],
        xLabel: rawNames[0],
        yLabel: shapeLabel,
        title: "Наблюдения и оценённая зависимость",
      });
      marks = [
        ["dot", "Наблюдения"],
        ["", reference],
      ];
      if (compareFit) marks.push(["manual", "Линейная модель"]);
      description = describeFit(
        specification,
        model,
        yName,
        label(ds, ds.x[0]),
      );
    } else if (mode === "resid") {
      plot = plot2d({
        width: host.clientWidth,
        x: select(model.fitted),
        y: select(model.residuals),
        ids,
        zero: true,
        xLabel: "Прогноз " + scaleY,
        yLabel: "Остаток",
        title: "Остатки против прогноза",
      });
      description =
        "Дуга указывает на возможную ошибку формы зависимости. Расширение облака при росте прогноза — повод исследовать дисперсию ошибок.";
    } else if (mode === "influence") {
      const eligible = sampled.filter(
        (i) =>
          Number.isFinite(model.studentized[i]) &&
          Number.isFinite(model.cooks_d[i]),
      );
      if (eligible.length) {
        const largest = Math.max(...eligible.map((i) => model.cooks_d[i]));
        plot = plot2d({
          width: host.clientWidth,
          x: eligible.map((i) => model.leverage[i]),
          y: eligible.map((i) => model.studentized[i]),
          ids: eligible.map((i) => model.row_indices[i] + 1),
          detail: eligible.map((i) => "D Кука = " + num(model.cooks_d[i], 5)),
          radii: eligible.map((i) =>
            largest > 0 ? 3 + 9 * Math.sqrt(model.cooks_d[i] / largest) : 3,
          ),
          zero: true,
          xLabel: "Рычаг hᵢ",
          yLabel: "Внешне студентизированный остаток",
          title: "Рычаг, студентизированный остаток и расстояние Кука",
        });
        description =
          "Дальше вправо — необычнее комбинация X. Дальше от нуля — больше расхождение с моделью. Размер точки растёт с расстоянием Кука. Номера влиятельных строк приведены в диагностике.";
      } else {
        plot =
          '<p class="plot-empty">Для этих наблюдений внешне студентизированные остатки и расстояния Кука одновременно не определены.</p>';
        description = "Рычаги отдельных наблюдений доступны в диагностике.";
      }
    } else if (mode === "qq") {
      const qq = model.qq;
      plot = plot2d({
        width: host.clientWidth,
        x: qq.theoretical,
        y: qq.observed,
        lines: [{ b0: qq.intercept, b1: qq.slope }],
        xLabel: "Квантили стандартного нормального закона",
        yLabel: "Квантили остатков",
        title: "Нормальный Q–Q график остатков",
      });
      description =
        "Прямая проведена через первый и третий квартили. Расхождение в концах графика показывает, как хвосты распределения остатков отличаются от нормальных.";
    } else {
      plot = plot2d({
        width: host.clientWidth,
        x: select(model.fitted),
        y: select(model.y_observed),
        ids,
        lines: [{ b0: 0, b1: 1 }],
        xLabel: "Прогноз " + scaleY,
        yLabel: "Наблюдаемое " + scaleY,
        title: "Сопоставление прогноза и наблюдений",
      });
      marks = [
        ["dot", "Наблюдения"],
        ["", "Равенство факта и прогноза"],
      ];
      description =
        "Расстояние по вертикали от точки до диагонали равно остатку в шкале модели.";
    }
    if (plot !== undefined) chart.innerHTML = plot;
    if (marks.length) chart.insertAdjacentHTML("beforeend", legend(marks));
    if (mode === "surface" && isLog && !logScale)
      description +=
        " Поверхность показывает геометрическое среднее, полученное как exp от прогноза ln(Y).";
    if (logScale && ["surface", "form"].includes(mode))
      description +=
        " Наблюдения и прогноз показаны в логарифмической шкале из-за диапазона значений.";
    if (
      (mode === "form" || mode === "surface") &&
      xs.some((column) => column.every((v) => v === 0 || v === 1))
    ) {
      description +=
        " Для индикатора интерпретируйте прогноз при его наблюдаемых уровнях 0 и 1.";
    }
    if (sampled.length < model.n && mode !== "qq")
      description += ` Для отрисовки выбрано ${sampled.length} из ${model.n} строк. Расчёт использует все ${model.n}.`;
    $("#graph-reading", host).textContent = description;
  }
  $("#analyzer-plot", host).onchange = render;
  let lastWidth = host.clientWidth;
  const observer = new ResizeObserver(() => {
    if (lastWidth === host.clientWidth) return;
    lastWidth = host.clientWidth;
    if ($("#analyzer-plot", host)?.value !== "surface") render();
  });
  observer.observe(host);
  render();
  return () => {
    observer.disconnect();
    pending?.abort();
    dispose?.();
  };
}
