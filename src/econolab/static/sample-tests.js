import { esc, label, post, table } from "./view.js";

const methods = {
  one_sample_t: [
    "Среднее против заданного значения",
    "Одно измерение на независимую единицу наблюдения. При малой выборке для точного t-вывода важна нормальность распределения.",
  ],
  paired_t: [
    "Средняя разность пар",
    "Два измерения одного объекта в одной строке. Анализируется первая величина минус вторая. Для малых выборок важна нормальность разностей.",
  ],
  welch_t: [
    "Средние независимых групп (Уэлч)",
    "Разместите каждую группу в своём столбце. Для групп разной длины оставьте пустые ячейки и разрешите их исключение. Оценка допускает разные дисперсии.",
  ],
  pearson: [
    "Корреляция Пирсона",
    "Каждая строка содержит пару измерений. Двусторонний тест нулевой линейной корреляции предполагает независимость пар. Точное p-значение предполагает совместную нормальность.",
  ],
  chi_square: [
    "Независимость двух категориальных признаков",
    "Одна строка — один независимый объект. Выберите категории или их числовые коды, например регион и тип занятости. Уровни берутся из исходных значений.",
  ],
};
const format = (value) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("ru-RU", { maximumSignificantDigits: 5 }).format(
        value,
      );

export function mountSampleTests(container, dataset, signal) {
  const names = dataset.numeric_columns;
  if (!names.length && dataset.columns.length < 2) {
    container.textContent =
      "Нужен один числовой столбец для проверки среднего или два категориальных признака для таблицы сопряжённости.";
    return;
  }
  const option = (value, text) =>
    `<option value="${esc(value)}">${esc(text)}</option>`;
  const columnsFor = (keys) =>
    keys.map((key) => option(key, label(dataset, key))).join("");
  container.innerHTML = `<form class="hypothesis-form">
    <label class="label">Проверка<select name="test">${Object.entries(methods)
      .map(([id, [title]]) => option(id, title))
      .join("")}</select></label>
    <p class="small-note test-note"></p>
    <div class="test-fields"><label>Первый столбец<select name="first"></select></label>
    <label>Второй столбец<select name="second"></select></label>
    <label><span class="null-label"></span><input name="null_value" type="number" value="0" step="any" required></label></div>
    <label class="check"><input type="checkbox" name="drop_missing">Исключить пропуски в выбранных столбцах</label>
    <button class="btn primary">Проверить гипотезу</button><div class="test-output" role="status"></div></form>`;
  const form = container.querySelector("form");
  const output = form.querySelector(".test-output");
  const fields = form.elements;
  let pending;
  signal?.addEventListener("abort", () => pending?.abort(), { once: true });
  for (const item of fields.test.options) {
    item.disabled =
      item.value === "chi_square"
        ? dataset.columns.length < 2
        : names.length < (item.value === "one_sample_t" ? 1 : 2);
  }
  fields.test.value = names.length ? "one_sample_t" : "chi_square";
  let previousColumns;
  function configure() {
    const method = fields.test.value;
    const columns = method === "chi_square" ? dataset.columns : names;
    if (previousColumns !== columns) {
      const first = fields.first.value,
        second = fields.second.value;
      fields.first.innerHTML = fields.second.innerHTML = columnsFor(columns);
      if (columns.includes(first)) fields.first.value = first;
      if (columns.includes(second) && first !== second)
        fields.second.value = second;
      else
        fields.second.value =
          columns.find((key) => key !== fields.first.value) || columns[0];
      previousColumns = columns;
    }
    fields.second.disabled = method === "one_sample_t";
    fields.second.parentElement.hidden = fields.second.disabled;
    fields.null_value.disabled = ["pearson", "chi_square"].includes(method);
    fields.null_value.parentElement.hidden = fields.null_value.disabled;
    form.querySelector(".null-label").textContent =
      method === "one_sample_t" ? "Среднее по H₀" : "Разность по H₀";
    form.querySelector(".test-note").textContent = methods[method][1];
  }
  form.oninput = () => {
    pending?.abort();
    output.replaceChildren();
    configure();
  };
  configure();
  form.onsubmit = async (event) => {
    event.preventDefault();
    pending?.abort();
    const task = new AbortController();
    pending = task;
    const test = fields.test.value;
    const first = fields.first.value,
      second = fields.second.disabled ? null : fields.second.value;
    if (second === first) {
      output.textContent = "Укажите два разных столбца.";
      return;
    }
    const columns = second === null ? [first] : [first, second];
    const indexes = columns.map((key) => dataset.columns.indexOf(key));
    output.textContent = "Вычисление…";
    try {
      const result = await post(
        "tests",
        {
          columns,
          rows: dataset.rows.map((row) => indexes.map((i) => row[i])),
          test,
          first,
          second,
          null_value: fields.null_value.disabled
            ? 0
            : fields.null_value.valueAsNumber,
          drop_missing: fields.drop_missing.checked,
        },
        task.signal,
      );
      if (task.signal.aborted || !container.isConnected) return;
      const twoGroups = test === "welch_t";
      const count = twoGroups
        ? `${result.n_first} / ${result.n_second}`
        : String(result.n_first);
      const heading =
        test === "paired_t" || test === "pearson" ? "Полных пар" : "Наблюдений";
      const omitted = twoGroups
        ? `Исключено по группам: ${result.dropped_first} и ${result.dropped_second}.`
        : `Исключено строк: ${result.dropped_first}.`;
      const pValue =
        result.p_value < 0.0001 ? "< 0,0001" : format(result.p_value);
      if (test === "chi_square") {
        const c = result.contingency;
        const counts = (values, expected) =>
          table(
            [first + " / " + second, ...c.column_levels],
            values.map((row, i) => [
              c.row_levels[i],
              ...row.map((v) => (expected ? format(v) : v)),
            ]),
          );
        const conclusion = c.sparse
          ? "В таблице есть редкие сочетания. Асимптотическое p-значение может быть неточным."
          : result.p_value < 0.05
            ? "На уровне 5% гипотеза независимости отвергается."
            : "На уровне 5% оснований отвергнуть независимость недостаточно.";
        output.innerHTML =
          `<h3>${esc(result.title)}</h3><p>${esc(result.null_hypothesis)}</p>` +
          table(
            ["χ²", "Степени свободы", "p", "V Крамера", "Наблюдений"],
            [
              [
                format(result.statistic),
                result.df,
                pValue,
                format(result.estimate),
                count,
              ],
            ],
          ) +
          `<p>${conclusion}</p>` +
          counts(c.observed, false) +
          `<details><summary>Ожидаемые частоты при независимости</summary>${counts(c.expected, true)}</details>
          <p class="small-note">${esc(omitted)} ${esc(result.note)}</p>`;
        return;
      }
      output.innerHTML =
        `<h3>${esc(result.title)}</h3><p>${esc(result.null_hypothesis)}</p>` +
        (test === "pearson"
          ? table(
              ["Корреляция r", "p (двуст.)", heading],
              [[format(result.estimate), pValue, count]],
            )
          : table(
              [
                result.estimate_label,
                result.distribution,
                "Степени свободы",
                "p (двуст.)",
                heading,
              ],
              [
                [
                  format(result.estimate),
                  format(result.statistic),
                  format(result.df),
                  pValue,
                  count,
                ],
              ],
            )) +
        `<p>${result.p_value < 0.05 ? "На уровне 5% нулевая гипотеза отвергается." : "На уровне 5% данных недостаточно, чтобы отвергнуть нулевую гипотезу."}</p>
        <p class="small-note">${esc(omitted)} ${esc(result.note)}</p>`;
    } catch (error) {
      if (!task.signal.aborted)
        output.textContent =
          error instanceof TypeError
            ? "Нет связи с сервером. Повторите проверку."
            : error.message;
    }
  };
}
