import { $, esc, icon } from "./view.js";
import { readPreference, savePreference, showTour } from "./tour.js";

const menus = [
  [
    "Анализ данных",
    [
      ["data", "Анализатор данных", "Выборка и модель"],
      ["diagnostic", "Диагностика", "Диагностика модели"],
    ],
  ],
  [
    "Лаборатория",
    [
      ["manual", "Собери регрессию руками", "Парная регрессия"],
      ["point", "Одна точка меняет всё", "Влияние точки"],
      ["plane", "Регрессия в пространстве", "Множественная регрессия"],
    ],
  ],
  [
    "Материалы",
    [
      ["theory", "Теория", "Теория"],
      ["cases", "Учебные кейсы", "Учебные кейсы"],
      ["quizzes", "Тесты по темам", "Тесты по темам"],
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
            '" title="' +
            name +
            '" aria-label="' +
            name +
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
const collapseButton = $("#collapse-nav");
function setCompact(compact) {
  document.body.classList.toggle("compact-nav", compact);
  collapseButton.setAttribute("aria-expanded", String(!compact));
  const label = compact ? "Развернуть меню" : "Свернуть меню";
  collapseButton.setAttribute("aria-label", label);
  collapseButton.title = label;
}
setCompact(readPreference("compact") === "yes");
collapseButton.onclick = () => {
  const compact = !document.body.classList.contains("compact-nav");
  setCompact(compact);
  savePreference("compact", compact ? "yes" : "no");
};
let requestTour = !location.hash && readPreference("tour") !== "done";
$("#tour-start").onclick = () => {
  requestTour = true;
  if ($("#source")) {
    requestTour = false;
    showTour();
  } else if (location.hash.split("/")[0] !== "#data") {
    location.hash = "data";
  }
};
let controller;
async function load() {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  const [key, section] = (location.hash.slice(1) || "data").split("/");
  const entry = menus
    .flatMap(([group, items]) =>
      items.map(([id, name, short]) => ({ group, id, name, short })),
    )
    .find((x) => x.id === key);
  const route = entry?.id || (key === "help" ? "help" : "data");
  const name =
    entry?.name || (route === "help" ? "Справка" : "Анализатор данных");
  document.title = name + " · EconoLAB";
  $("#section-name").textContent =
    entry?.group || (route === "help" ? "Материалы" : "Анализ данных");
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
    if (["manual", "point", "plane"].includes(route)) {
      const { lab } = await import("./labs.js");
      if (!signal.aborted) await lab(route, signal, load);
    } else if (route === "data") {
      const { analyzer } = await import("./analyzer.js");
      if (!signal.aborted) await analyzer(signal, load, section);
      if (requestTour && !signal.aborted && $("#source")) {
        requestTour = false;
        showTour();
      }
    } else if (route === "diagnostic") {
      const { diagnostic } = await import("./diagnostic.js");
      if (!signal.aborted) diagnostic(signal, load, section);
    } else if (route === "quizzes") {
      const { quizzes } = await import("./quizzes.js");
      if (!signal.aborted) quizzes();
    } else {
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
