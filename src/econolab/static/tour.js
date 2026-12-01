// Preferences contain presentation choices only. The lab also runs without browser storage.
export function readPreference(key) {
  try {
    return localStorage.getItem("econolab." + key);
  } catch {
    return null;
  }
}
export function savePreference(key, value) {
  try {
    localStorage.setItem("econolab." + key, value);
  } catch {
    /* private browsing */
  }
}

const steps = [
  [
    "#source",
    "Выберите данные",
    "Начните с готового примера из коллекции или откройте свой CSV.",
  ],
  [
    "#model-spec",
    "Задайте форму связи",
    "Выберите, что объяснять и какими переменными. Форма модели определяет смысл её коэффициентов.",
  ],
  [
    "#report-tabs",
    "Изучите результат",
    "Сопоставьте график с оценками коэффициентов. В диагностике проверьте, где модель расходится с наблюдениями.",
  ],
];

export function showTour() {
  if (document.querySelector(".tour-dialog")) return;
  const available = steps.filter(
    ([selector]) => document.querySelector(selector)?.getClientRects().length,
  );
  if (!available.length) return;
  const dialog = document.createElement("dialog");
  dialog.className = "tour-dialog";
  dialog.setAttribute("aria-labelledby", "tour-title");
  dialog.innerHTML = `<div class="tour-ring"></div><section class="tour-note">
    <div id="tour-step"></div><h2 id="tour-title"></h2><p class="tour-description"></p>
    <div class="buttons"><button type="button" class="tour-skip">Пропустить</button><button type="button" class="btn primary tour-next"></button></div></section>`;
  document.body.append(dialog);
  const note = dialog.querySelector(".tour-note");
  const ring = dialog.querySelector(".tour-ring");
  const next = dialog.querySelector(".tour-next");
  const description = dialog.querySelector(".tour-description");
  let index = 0,
    typing,
    current;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  function finish() {
    clearInterval(typing);
    savePreference("tour", "done");
    controller.abort();
    dialog.close();
    dialog.remove();
  }
  function position() {
    const { top, left, width, height, bottom } =
      current.getBoundingClientRect();
    const pad = 5;
    Object.assign(ring.style, {
      top: top - pad + "px",
      left: left - pad + "px",
      width: width + 2 * pad + "px",
      height: height + 2 * pad + "px",
    });
    const roomBelow = innerHeight - bottom - 12;
    const y =
      roomBelow >= note.offsetHeight
        ? bottom + 12
        : top - note.offsetHeight - 12;
    note.style.top =
      Math.max(8, Math.min(y, innerHeight - note.offsetHeight - 8)) + "px";
    note.style.left =
      Math.max(8, Math.min(left, innerWidth - note.offsetWidth - 8)) + "px";
  }
  function display() {
    clearInterval(typing);
    const [selector, title, copy] = available[index];
    current = document.querySelector(selector);
    if (!current) {
      finish();
      return;
    }
    current.scrollIntoView({ block: "center", behavior: "instant" });
    dialog.querySelector("#tour-step").textContent =
      `Шаг ${index + 1} из ${available.length}`;
    dialog.querySelector("h2").textContent = title;
    // Keep the whole accessible description available while the visible copy types in.
    description.replaceChildren();
    const full = document.createElement("span");
    full.className = "sr-only";
    full.textContent = copy;
    const visible = document.createElement("span");
    visible.setAttribute("aria-hidden", "true");
    description.append(full, visible);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      visible.textContent = copy;
    else {
      let letters = 0;
      typing = setInterval(() => {
        letters += 3;
        visible.textContent = copy.slice(0, letters);
        if (letters >= copy.length) clearInterval(typing);
      }, 18);
    }
    next.textContent = index === available.length - 1 ? "Готово" : "Далее";
    position();
  }
  dialog.querySelector(".tour-skip").onclick = finish;
  next.onclick = () => (++index < available.length ? display() : finish());
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    finish();
  });
  window.addEventListener("resize", position, options);
  window.addEventListener("scroll", position, options);
  window.addEventListener("hashchange", finish, options);
  dialog.showModal();
  display();
  next.focus({ preventScroll: true });
}
