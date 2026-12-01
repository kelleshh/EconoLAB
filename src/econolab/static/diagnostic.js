import {
  $,
  api,
  bindSlider,
  bindTabs,
  block,
  bodyFor,
  chartCard,
  chartError,
  controlTitle,
  heading,
  latest,
  legend,
  metrics,
  num,
  post,
  slider,
  table,
  task,
  values,
} from "./view.js";
import { plot2d } from "./plots.js";

function pValue(v) {
  return v === null ? "не вычисляется" : v < 0.001 ? "< 0,001" : num(v);
}
function compareInference(ds, ordinary, robust) {
  const rows = ordinary.coefficients.map((c, i) => {
    const hc = robust.coefficients[i];
    return [
      i === 0 ? "Константа" : ds.labels[c.name],
      num(c.estimate),
      num(c.se),
      num(hc.se),
      num(c.ci_low) + " … " + num(c.ci_high),
      num(hc.ci_low) + " … " + num(hc.ci_high),
    ];
  });
  return block(
    "Стандартные ошибки и доверительные интервалы",
    table(
      [
        "Параметр",
        "Оценка",
        "SE обычная",
        "SE HC3",
        "95% ДИ обычный",
        "95% ДИ HC3",
      ],
      rows,
    ) +
      '<p class="small-note">Обе колонки используют одну оценку МНК. Для HC3 интервал с t-критическим значением приближённый.</p>',
  );
}
export function diagnostic(signal, reset, initial = "heteroskedasticity") {
  $("#content").innerHTML =
    heading(
      "Диагностика",
      "Наблюдайте, как разброс ошибок и связь регрессоров влияют на выводы модели.",
    ) +
    '<div class="segmented" id="experiments" aria-label="Вид эксперимента"><button data-experiment="heteroskedasticity">Гетероскедастичность</button><button data-experiment="collinearity">Мультиколлинеарность</button></div><div id="experiment"></div>';
  $("#reset").onclick = reset;
  let runController;
  signal.addEventListener("abort", () => runController?.abort(), {
    once: true,
  });
  function setup(mode) {
    runController?.abort();
    runController = new AbortController();
    const hetero = mode === "heteroskedasticity";
    document
      .querySelectorAll("[data-experiment]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.experiment === mode)),
      );
    $("#experiment").innerHTML =
      task(
        hetero
          ? "Увеличьте разброс ошибок при больших X. Что произойдёт с обычной и устойчивой стандартными ошибками наклона?"
          : "Приближайте корреляцию ресурсов к единице. Проследите за VIF и точностью оценки отдельных коэффициентов.",
      ) +
      '<div class="workspace">' +
      chartCard(
        hetero ? "Остатки против прогноза" : "Связь регрессоров",
        hetero
          ? "Синтетические данные · 150 наблюдений"
          : "Синтетические данные · 100 наблюдений",
        hetero
          ? [
              ["graph", "Остатки"],
              ["scatter", "Данные"],
            ]
          : [
              ["graph", "Ресурсы"],
              ["residuals", "Остатки"],
            ],
      ) +
      '<aside class="card controls">' +
      controlTitle("Параметры") +
      (hetero
        ? slider("a", "Рост разброса", "a", 0.5, 0, 1, 0.01)
        : slider("rho", "Корреляция", "ρ", 0, -1, 1, 0.01)) +
      '<hr><p class="small-note">' +
      (hetero
        ? "Y = 5 + 2X + (1 + aX)z. При a = 0 дисперсия ошибки одинакова на всём диапазоне X."
        : "Параметр ρ задаёт корреляцию в генеральной совокупности. В выборке коэффициент корреляции может отличаться.") +
      '</p><p class="small-note">Исходные случайные числа фиксированы. Seed = 42.</p></aside></div><div id="results"></div>';
    let parameter = hetero ? 0.5 : 0,
      tab = "graph",
      data,
      classical,
      hc3;
    function draw() {
      if (!classical) return;
      let graph;
      if (tab === "residuals" || (tab === "graph" && hetero))
        graph = plot2d({
          x: classical.fitted,
          y: classical.residuals,
          zero: true,
          xLabel: "Прогноз ŷ",
          yLabel: "Остаток e",
          title: "Остатки в зависимости от прогноза",
        });
      else if (hetero)
        graph = plot2d({
          x: values(data, data.x[0]),
          y: values(data, data.y),
          lines: [
            {
              b0: classical.coefficients[0].estimate,
              b1: classical.coefficients[1].estimate,
            },
          ],
          xLabel: "Фактор X",
          yLabel: "Отклик Y",
          title: "Отклик и линия МНК",
        });
      else
        graph = plot2d({
          x: values(data, data.x[0]),
          y: values(data, data.x[1]),
          xLabel: "Труд, x₁",
          yLabel: "Капитал, x₂",
          title: "Выборочная связь двух ресурсов",
        });
      $("#chart").innerHTML =
        graph +
        legend([
          ["dot", "Наблюдения"],
          ...(hetero && tab === "scatter" ? [["", "МНК"]] : []),
        ]);
      $("#formula").innerHTML =
        '<span class="mini">' +
        (hetero ? "Дисперсия при заданном X" : "Модель выпуска") +
        '</span><span class="expression">' +
        (hetero ? "Var(u | X) = (1 + aX)²" : "y = 10 + 2x₁ + 3x₂ + ε") +
        "</span>";
      const bp = classical.breusch_pagan;
      if (hetero) {
        let interpretation = "Тест для этой выборки не определён.";
        if (bp.p_value !== null)
          interpretation =
            bp.p_value < 0.05
              ? "На уровне 5% отвергается гипотеза постоянной дисперсии."
              : "На уровне 5% данных недостаточно, чтобы отвергнуть гипотезу постоянной дисперсии.";
        $("#results").innerHTML =
          metrics([
            ["SE наклона", num(classical.coefficients[1].se)],
            ["SE наклона, HC3", num(hc3.coefficients[1].se)],
            ["LM", num(bp.lm)],
            ["p-значение LM", pValue(bp.p_value)],
          ]) +
          compareInference(data, classical, hc3) +
          block(
            "Тест Бройша — Пагана",
            "<p>Применена студентизированная версия Кёнкера. " +
              interpretation +
              " Один тест описывает конкретную выборку. При изменении a его p-значение может меняться немонотонно.</p>",
          );
      } else {
        $("#results").innerHTML =
          metrics([
            ["Выборочная корреляция", num(classical.correlation[0][1])],
            ["VIF труда", num(classical.vif[0].value)],
            ["Ранг матрицы X", num(classical.rank)],
            ["R²", num(classical.r2)],
          ]) +
          compareInference(data, classical, hc3) +
          block(
            "Связь регрессоров",
            table(
              ["Ресурс", "VIF", "Обычная SE"],
              classical.vif.map((item, i) => [
                data.labels[item.name],
                num(item.value),
                num(classical.coefficients[i + 1].se),
              ]),
            ) +
              '<p class="small-note">У ресурсов остаётся мало независимой вариации при сильной корреляции. Рост VIF означает большую дисперсию оценки при прочих равных. При |ρ| = 1 раздельные эффекты не определены.</p>',
          );
      }
    }
    const update = latest(
      runController.signal,
      async (sig, ok) => {
        const key = hetero ? "a" : "rho",
          ds = await api("simulations/" + mode + "?" + key + "=" + parameter, {
            signal: sig,
          });
        const [ols, robust] = await Promise.all([
          post("regression", bodyFor(ds), sig),
          post("regression", bodyFor(ds, { covariance: "HC3" }), sig),
        ]);
        if (ok()) {
          data = ds;
          classical = ols;
          hc3 = robust;
          draw();
        }
      },
      (e) => {
        classical = null;
        chartError(e);
      },
    );
    bindSlider(hetero ? "a" : "rho", (v) => {
      parameter = v;
      update(70);
    });
    bindTabs((t) => {
      tab = t;
      draw();
    });
    update();
  }
  document
    .querySelectorAll("[data-experiment]")
    .forEach((b) => (b.onclick = () => setup(b.dataset.experiment)));
  setup(initial === "collinearity" ? initial : "heteroskedasticity");
}
