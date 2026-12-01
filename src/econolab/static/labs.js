import {
  $,
  api,
  bindQuiz,
  bindSlider,
  bindTabs,
  block,
  bodyFor,
  chartCard,
  chartError,
  check,
  controlTitle,
  equation,
  esc,
  heading,
  latest,
  legend,
  metrics,
  num,
  post,
  quiz,
  slider,
  table,
  task,
  values,
} from "./view.js";
import { planePlot, plot2d } from "./plots.js";

const manual = {
  title: "Собери регрессию руками",
  intro: "Подберите прямую для связи между расходами на рекламу и выручкой.",
  task: "Меняйте наклон и свободный член, чтобы уменьшить сумму квадратов остатков.",
  chart: "Реклама и выручка",
  question: "Какой критерий определяет прямую МНК?",
  answers: [
    "Сумма квадратов вертикальных остатков минимальна.",
    "Среднее расстояние между соседними наблюдениями минимально.",
  ],
  solution: 0,
  reason:
    "МНК минимизирует SSE = Σ(yᵢ − ŷᵢ)². Знаки отдельных отклонений при возведении в квадрат исчезают.",
};
const point = {
  title: "Одна точка меняет всё",
  intro: "Сравните прямую до и после добавления одного предприятия.",
  task: "Предскажите, какая точка сильнее изменит наклон, затем сравните три сценария.",
  chart: "Влияние наблюдения",
  question: "Какая точка сильнее изменяет наклон в этом примере?",
  answers: [
    "При среднем X и большой выручке.",
    "Далеко по X и против тренда.",
    "Далеко по X и вдоль тренда.",
  ],
  solution: 1,
  reason:
    "У точки (16; 3) одновременно необычный X и большое расхождение с исходным трендом.",
};
const plane = {
  title: "Регрессия в пространстве",
  intro:
    "Исследуйте выпуск предприятия при разных сочетаниях труда и капитала.",
  task: "Зафиксируйте капитал. Как изменится прогноз выпуска при росте труда на единицу?",
  chart: "Труд, капитал и выпуск",
  question: "Что показывает коэффициент при труде?",
  answers: [
    "Изменение прогноза при росте обоих ресурсов.",
    "Изменение прогноза при росте труда на единицу и фиксированном капитале.",
  ],
  solution: 1,
  reason:
    "В уравнении ŷ = b₀ + b₁x₁ + b₂x₂ величина b₁ относится к изменению x₁ при постоянном x₂.",
};
function layout(spec, controls, description) {
  $("#content").innerHTML =
    heading(spec.title, spec.intro) +
    task(spec.task) +
    '<div class="workspace">' +
    chartCard(spec.chart, description) +
    '<aside class="card controls">' +
    controlTitle("Параметры") +
    controls +
    '</aside></div><div id="results" aria-live="polite"></div>' +
    quiz(spec.question, spec.answers);
  bindQuiz(spec.solution, spec.reason);
}
function datasetTable(heads, xs, ys, fitted, residuals) {
  return table(
    [...heads, "Прогноз ŷ", "Остаток e"],
    ys.map((y, i) => [
      ...xs.map((x) => num(x[i])),
      num(y),
      num(fitted[i]),
      num(residuals[i]),
    ]),
    "large",
  );
}
function expression(coeffs, names, title) {
  $("#formula").innerHTML =
    '<span class="mini">' +
    esc(title) +
    '</span><span class="expression">' +
    esc(equation(coeffs, names)) +
    "</span>";
}
export async function lab(route, signal, reset) {
  const ds = await api(
    "datasets/" + (route === "plane" ? "production" : "advertising"),
    { signal },
  );
  const fit = await post("regression", bodyFor(ds), signal);
  if (signal.aborted) return;
  if (route === "manual") manualLab(ds, fit, signal);
  if (route === "point") pointLab(ds, fit, signal);
  if (route === "plane") planeLab(ds, fit, signal);
  $("#reset").addEventListener("click", reset, { signal });
}
function manualLab(ds, fit, signal) {
  layout(
    manual,
    slider("b0", "Свободный член", "b₀", 0, -6, 8, 0.05) +
      slider("b1", "Наклон", "b₁", 2, -1, 4, 0.01) +
      '<hr><div class="checks">' +
      check("resid", "Показать остатки", true) +
      check("ols", "Прямая МНК", true) +
      check("squares", "Квадраты остатков") +
      '</div><hr><button class="btn primary wide" id="optimum">Установить МНК</button>',
    "Синтетические данные · " + ds.rows.length + " наблюдений",
  );
  const x = values(ds, ds.x[0]),
    y = values(ds, ds.y),
    optimal = fit.coefficients.map((c) => c.estimate);
  let coeffs = [0, 2],
    snapshot = [0, 2],
    tab = "graph",
    current;
  function draw() {
    if (!current) return;
    const squares = $("#squares").checked,
      showOLS = $("#ols").checked;
    if (tab === "table") {
      $("#chart").innerHTML = datasetTable(
        ["Реклама", "Выручка"],
        [x],
        y,
        current.fitted,
        current.residuals,
      );
    } else if (squares) {
      $("#chart").innerHTML = plot2d({
        x: x.map((_, i) => i + 1),
        y: current.residuals.map((r) => r * r),
        bars: true,
        xLabel: "Номер наблюдения",
        yLabel: "Квадрат остатка, eᵢ²",
        title: "Вклад каждого остатка в SSE",
        xBounds: [0, 9],
      });
    } else {
      const lines = [{ b0: snapshot[0], b1: snapshot[1], manual: true }];
      if (showOLS) lines.unshift({ b0: optimal[0], b1: optimal[1] });
      $("#chart").innerHTML =
        plot2d({
          x,
          y,
          lines,
          xBounds: [0, 9],
          yBounds: [0, 16],
          fitted: $("#resid").checked ? current.fitted : null,
          xLabel: "Расходы на рекламу, усл. ед.",
          yLabel: "Выручка, усл. ед.",
          title: "Наблюдения, ручная прямая и остатки",
        }) +
        legend([
          ["dot", "Наблюдения"],
          ["manual", "Ручная прямая"],
          ...(showOLS ? [["", "МНК"]] : []),
        ]);
    }
    expression(snapshot, ["x"], "Ручная прямая");
    $("#results").innerHTML =
      metrics([
        ["SSE ручной прямой", num(current.sse)],
        ["Минимум SSE", num(fit.sse)],
        ["Разница SSE", num(Math.max(0, current.sse - fit.sse))],
        ["R² ручной прямой", num(current.r2)],
      ]) +
      block(
        "Как читать график",
        "<p>При расходах на рекламу в 3 единицы предприятие получает выручку 4. Ваша прямая даёт прогноз " +
          num(current.fitted[2]) +
          ". Остаток равен " +
          num(current.residuals[2]) +
          ", его вклад в SSE равен " +
          num(current.residuals[2] ** 2) +
          ".</p>",
      );
  }
  const update = latest(
    signal,
    async (sig, ok) => {
      const coefficients = [...coeffs],
        result = await post("manual", bodyFor(ds, { coefficients }), sig);
      if (ok()) {
        snapshot = coefficients;
        current = result;
        draw();
      }
    },
    chartError,
  );
  bindSlider("b0", (v) => {
    coeffs[0] = v;
    update(45);
  });
  bindSlider("b1", (v) => {
    coeffs[1] = v;
    update(45);
  });
  for (const id of ["resid", "ols", "squares"]) $("#" + id).onchange = draw;
  $("#optimum").onclick = () => {
    coeffs = [...optimal];
    optimal.forEach((v, i) => {
      $("#b" + i).value = v;
      $("#b" + i + "-number").value = Number(v.toPrecision(12));
    });
    $("#ols").checked = true;
    update();
  };
  bindTabs((k) => {
    tab = k;
    draw();
  });
  update();
}
function pointLab(ds, base, signal) {
  layout(
    point,
    '<label for="preset" class="label">Положение точки</label><select id="preset"><option value="center">При среднем X</option><option value="against">Против тренда</option><option value="along">Вдоль тренда</option><option value="custom">Свои координаты</option></select><hr>' +
      slider("px", "Расходы", "x*", 4.5, 0, 20, 0.1) +
      slider("py", "Выручка", "y*", 20, 0, 32, 0.1) +
      '<hr><div class="checks">' +
      check("resid", "Показать остатки") +
      '</div><button class="btn wide" id="add">Удалить точку</button>',
    "Синтетические данные · 8 предприятий",
  );
  let at = [4.5, 20],
    enabled = true,
    snapshot = null,
    added = false,
    current = base,
    tab = "graph";
  const x = values(ds, ds.x[0]),
    y = values(ds, ds.y);
  function draw() {
    const xx = added ? [...x, snapshot[0]] : x,
      yy = added ? [...y, snapshot[1]] : y;
    const coeff = current.coefficients.map((c) => c.estimate),
      old = base.coefficients.map((c) => c.estimate);
    const lines = [{ b0: old[0], b1: old[1] }];
    if (added) lines.push({ b0: coeff[0], b1: coeff[1], manual: true });
    $("#chart").innerHTML =
      tab === "table"
        ? datasetTable(
            ["Реклама", "Выручка"],
            [xx],
            yy,
            current.fitted,
            current.residuals,
          )
        : plot2d({
            x: xx,
            y: yy,
            lines,
            fitted: $("#resid").checked ? current.fitted : null,
            added: added ? xx.length - 1 : -1,
            xBounds: [0, 20],
            yBounds: [0, 32],
            xLabel: "Расходы на рекламу, усл. ед.",
            yLabel: "Выручка, усл. ед.",
            title: "Сравнение исходной и изменённой выборок",
          }) +
          legend([
            ["", "До добавления"],
            ...(added
              ? [
                  ["manual", "После добавления"],
                  ["point", "Новая точка"],
                ]
              : []),
          ]);
    expression(coeff, ["x"], added ? "После добавления" : "Исходная модель");
    const compare = [
      ["Наблюдения", base.n, current.n],
      ["Свободный член", old[0], coeff[0]],
      ["Наклон", old[1], coeff[1]],
      ["R²", base.r2, current.r2],
      ["SSE", base.sse, current.sse],
      ["SE наклона", base.coefficients[1].se, current.coefficients[1].se],
    ];
    $("#results").innerHTML =
      metrics([
        ["Наклон до", num(old[1])],
        ["Наклон сейчас", num(coeff[1])],
        ["Рычаг новой точки", added ? num(current.leverage.at(-1)) : "—"],
        ["Расстояние Кука", added ? num(current.cooks_d.at(-1)) : "—"],
      ]) +
      block(
        "Сравнение оценок",
        table(
          ["Показатель", "До", "Сейчас"],
          compare.map(([a, b, c]) => [a, num(b), num(c)]),
        ) +
          '<p class="small-note">При добавлении предприятия меняется выборка. Рычаг характеризует положение по X, расстояние Кука учитывает также величину остатка.</p>',
      );
  }
  const update = latest(
    signal,
    async (sig, ok) => {
      const coords = [...at],
        append = enabled;
      const result = append
        ? await post(
            "regression",
            bodyFor(ds, { rows: [...ds.rows, coords] }),
            sig,
          )
        : base;
      if (ok()) {
        current = result;
        snapshot = coords;
        added = append;
        draw();
      }
    },
    chartError,
  );
  function setPoint() {
    enabled = true;
    $("#add").textContent = "Удалить точку";
    update(55);
  }
  bindSlider("px", (v) => {
    at[0] = v;
    $("#preset").value = "custom";
    setPoint();
  });
  bindSlider("py", (v) => {
    at[1] = v;
    $("#preset").value = "custom";
    setPoint();
  });
  $("#preset").onchange = () => {
    const v = { center: [4.5, 20], against: [16, 3], along: [16, 26] }[
      $("#preset").value
    ];
    if (!v) return;
    at = v;
    ["px", "py"].forEach((id, i) => {
      $("#" + id).value = v[i];
      $("#" + id + "-number").value = v[i];
    });
    setPoint();
  };
  $("#resid").onchange = draw;
  $("#add").onclick = () => {
    enabled = !enabled;
    $("#add").textContent = enabled ? "Удалить точку" : "Добавить точку";
    update();
  };
  bindTabs((k) => {
    tab = k;
    draw();
  });
  update();
}
function planeLab(ds, fit, signal) {
  layout(
    plane,
    '<label class="label" for="mode">Плоскость</label><select id="mode"><option value="ols">Оценка МНК</option><option value="manual">Ручная плоскость</option></select><div id="plane-fields" hidden><hr>' +
      slider("p0", "Константа", "b₀", 10, 0, 20, 0.1) +
      slider("p1", "Труд", "b₁", 2, -5, 8, 0.1) +
      slider("p2", "Капитал", "b₂", 3, -5, 8, 0.1) +
      "</div><hr>" +
      slider("camera", "Поворот", "°", -145, -180, 180, 1) +
      slider("zoom", "Масштаб", "", 1, 0.65, 1.25, 0.05) +
      check("resid", "Показать остатки", true) +
      '<button class="btn wide" id="camera-reset">Сбросить камеру</button>',
    "Синтетические данные · 9 предприятий",
  );
  const xs = values(ds, ds.x[0]),
    zs = values(ds, ds.x[1]),
    ys = values(ds, ds.y);
  const optimal = fit.coefficients.map((c) => c.estimate);
  let c = [...optimal],
    requested = [...optimal],
    current = fit,
    tab = "graph",
    sliceX = 2,
    sliceZ = 2;
  let camera = { angle: (-145 * Math.PI) / 180, elevation: 0.39, zoom: 1 },
    drag = null;
  function drawGraph() {
    $("#chart").innerHTML =
      tab === "table"
        ? datasetTable(
            ["Труд", "Капитал", "Выпуск"],
            [xs, zs],
            ys,
            current.fitted,
            current.residuals,
          )
        : planePlot(xs, zs, ys, c, camera, $("#resid").checked, [
            "Труд",
            "Капитал",
            "Выпуск",
          ]) +
          '<p class="plot-info">Поверните плоскость мышью или ползунком.</p>' +
          legend([
            ["dot", "Наблюдения"],
            ["", "Плоскость"],
          ]);
    expression(
      c,
      ["x₁", "x₂"],
      $("#mode").value === "ols" ? "Уравнение МНК" : "Ручная плоскость",
    );
  }
  function drawSlices() {
    $("#slice-z-chart").innerHTML = plot2d({
      x: [1, 3],
      y: [c[0] + c[1] + c[2] * sliceZ, c[0] + 3 * c[1] + c[2] * sliceZ],
      lines: [{ b0: c[0] + c[2] * sliceZ, b1: c[1] }],
      xLabel: "Труд",
      yLabel: "Прогноз выпуска",
      title: "Срез при фиксированном капитале",
      compact: true,
    });
    $("#slice-x-chart").innerHTML = plot2d({
      x: [1, 3],
      y: [c[0] + c[1] * sliceX + c[2], c[0] + c[1] * sliceX + 3 * c[2]],
      lines: [{ b0: c[0] + c[1] * sliceX, b1: c[2] }],
      xLabel: "Капитал",
      yLabel: "Прогноз выпуска",
      title: "Срез при фиксированном труде",
      compact: true,
    });
  }
  function draw() {
    drawGraph();
    $("#results").innerHTML =
      metrics([
        ["Коэффициент труда", num(c[1])],
        ["Коэффициент капитала", num(c[2])],
        ["SSE", num(current.sse)],
        ["R²", num(current.r2)],
      ]) +
      block(
        "Срезы плоскости",
        '<p>Каждая прямая показывает прогноз при фиксированном значении другого ресурса. Наклон среза равен соответствующему коэффициенту плоскости.</p><div class="two-grid"><div>' +
          slider("slice-z", "Капитал", "x₂", sliceZ, 1, 3, 0.1) +
          '<div id="slice-z-chart"></div></div><div>' +
          slider("slice-x", "Труд", "x₁", sliceX, 1, 3, 0.1) +
          '<div id="slice-x-chart"></div></div></div>',
      ) +
      block(
        "Связанные ресурсы",
        '<p>Если труд и капитал меняются почти синхронно, оценить вклад каждого сложнее. <a href="#diagnostic/collinearity">Проверьте это на симуляции мультиколлинеарности.</a></p>',
      );
    bindSlider("slice-x", (v) => {
      sliceX = v;
      drawSlices();
    });
    bindSlider("slice-z", (v) => {
      sliceZ = v;
      drawSlices();
    });
    drawSlices();
  }
  const update = latest(
    signal,
    async (sig, ok) => {
      const isManual = $("#mode").value === "manual",
        coeff = isManual ? [...requested] : [...optimal];
      const result = isManual
        ? await post("manual", bodyFor(ds, { coefficients: coeff }), sig)
        : fit;
      if (ok()) {
        c = coeff;
        current = result;
        draw();
      }
    },
    chartError,
  );
  $("#mode").onchange = () => {
    $("#plane-fields").hidden = $("#mode").value !== "manual";
    update();
  };
  ["p0", "p1", "p2"].forEach((id, i) =>
    bindSlider(id, (v) => {
      requested[i] = v;
      update(50);
    }),
  );
  bindSlider("camera", (v) => {
    camera.angle = (v * Math.PI) / 180;
    drawGraph();
  });
  bindSlider("zoom", (v) => {
    camera.zoom = v;
    drawGraph();
  });
  $("#camera-reset").onclick = () => {
    camera = { angle: (-145 * Math.PI) / 180, elevation: 0.39, zoom: 1 };
    for (const [id, v] of [
      ["camera", -145],
      ["zoom", 1],
    ]) {
      $("#" + id).value = v;
      $("#" + id + "-number").value = v;
    }
    drawGraph();
  };
  $("#chart").onpointerdown = (e) => {
    if (!e.target.closest(".plane")) return;
    drag = { x: e.clientX, y: e.clientY, a: camera.angle, b: camera.elevation };
    $("#chart").setPointerCapture(e.pointerId);
  };
  $("#chart").onpointermove = (e) => {
    if (!drag) return;
    camera.angle = drag.a + (e.clientX - drag.x) * 0.012;
    camera.elevation = Math.max(
      -0.9,
      Math.min(1.2, drag.b + (e.clientY - drag.y) * 0.008),
    );
    const degrees = Math.round(
      (((((camera.angle * 180) / Math.PI + 180) % 360) + 360) % 360) - 180,
    );
    $("#camera").value = degrees;
    $("#camera-number").value = degrees;
    drawGraph();
  };
  $("#chart").onlostpointercapture = () => {
    drag = null;
  };
  $("#resid").onchange = drawGraph;
  bindTabs((k) => {
    tab = k;
    drawGraph();
  });
  draw();
}
