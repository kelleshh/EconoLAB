import { $, esc, icon } from "./view.js";
import { lab } from "./labs.js";
import { diagnostic } from "./diagnostic.js";

const menus = [
  [
    "Лаборатория",
    [
      ["manual", "Собери регрессию руками", "Парная регрессия"],
      ["point", "Одна точка меняет всё", "Влияние точки"],
      ["plane", "Регрессия в пространстве", "Множественная регрессия"],
    ],
  ],
  [
    "Анализ данных",
    [
      ["data", "Анализатор данных", "Выборка и модель"],
      ["diagnostic", "Диагностика", "Диагностика модели"],
    ],
  ],
  [
    "Материалы",
    [
      ["theory", "Теория", "Теория"],
      ["cases", "Учебные кейсы", "Учебные кейсы"],
    ],
  ],
];
$("#navigation").innerHTML = menus
  .map(
    ([group, items]) =>
      '<div class="nav-group"><p class="nav-title">' +
      group +
      "</p>" +
      items
        .map(
          ([key, name]) =>
            '<a class="nav-link" href="#' +
            key +
            '">' +
            icon(key) +
            "<span>" +
            name +
            "</span></a>",
        )
        .join("") +
      "</div>",
  )
  .join("");
$(".crumb-icon").innerHTML = icon("lab");
$("#nav-toggle").onclick = () => {
  const open = $("#navigation").classList.toggle("open");
  $("#nav-toggle").setAttribute("aria-expanded", String(open));
};
$(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  $("#content").focus();
  $("#content").scrollIntoView({ block: "start" });
});
let controller;
async function load() {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  const [key = "manual", section] = (location.hash.slice(1) || "manual").split(
    "/",
  );
  const entry = menus
    .flatMap(([group, items]) =>
      items.map(([id, name, short]) => ({ group, id, name, short })),
    )
    .find((x) => x.id === key);
  const route = entry?.id || (key === "help" ? "help" : "manual");
  const name =
    entry?.name || (route === "help" ? "Справка" : "Собери регрессию руками");
  document.title = name + " · EconoLAB";
  $("#section-name").textContent =
    entry?.group || (route === "help" ? "Материалы" : "Лаборатория");
  $("#crumb").textContent = entry?.short || name;
  document.querySelectorAll(".nav-link, .help").forEach((link) => {
    if (link.hash === "#" + route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $("#navigation").classList.remove("open");
  $("#nav-toggle").setAttribute("aria-expanded", "false");
  $("#content").innerHTML = '<p role="status" class="status">Загрузка…</p>';
  window.scrollTo(0, 0);
  try {
    if (["manual", "point", "plane"].includes(route))
      await lab(route, signal, load);
    else if (route === "data") {
      const { analyzer } = await import("./analyzer.js");
      if (!signal.aborted) await analyzer(signal, load);
    } else if (route === "diagnostic") diagnostic(signal, load, section);
    else {
      const { reading } = await import("./reading.js");
      if (!signal.aborted) $("#content").innerHTML = reading(route);
    }
  } catch (e) {
    if (signal.aborted) return;
    const message =
      e instanceof TypeError
        ? "Не удалось получить данные. Проверьте соединение с сервером."
        : e.message;
    $("#content").innerHTML =
      '<div class="error" role="alert">' +
      esc(message) +
      '</div><button class="btn" id="retry">Повторить</button>';
    $("#retry").onclick = load;
  }
}
window.addEventListener("hashchange", load);
load();
