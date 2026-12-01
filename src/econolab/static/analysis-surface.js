// Draw a bounded mesh once per animation frame. Camera motion only changes the projection.
import { extent } from "./vendor/d3-geometry.js";
import { num } from "./view.js";

export function drawSurface(container, surface, observations, axes) {
  const canvas = document.createElement("canvas");
  canvas.className = "model-surface";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Поверхность модели. " + axes.join(", "));
  const angle = document.createElement("input");
  angle.type = "range";
  angle.min = "-180";
  angle.max = "180";
  angle.value = "-142";
  angle.id = "analysis-angle";
  const label = document.createElement("label");
  label.textContent = "Поворот";
  label.htmlFor = angle.id;
  const bar = document.createElement("div");
  bar.className = "surface-controls";
  bar.append(label, angle);
  container.replaceChildren(canvas, bar);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    container.textContent =
      "Браузеру недоступен Canvas. Выберите график остатков или наблюдений и прогноза.";
    return;
  }
  const bounds = [
    extent(surface.x),
    extent(surface.y),
    extent(
      [...surface.z.flat(), ...observations.map((d) => d[2])].filter(
        Number.isFinite,
      ),
    ),
  ];
  const normalize = (v, i) => {
    const [lo, hi] = bounds[i];
    return hi > lo ? 2 * ((v - lo) / (hi - lo)) - 1 : 0;
  };
  const mesh = surface.z.map((row, j) =>
    row.map((v, i) =>
      Number.isFinite(v)
        ? [
            normalize(surface.x[i], 0),
            normalize(surface.y[j], 1),
            normalize(v, 2),
          ]
        : null,
    ),
  );
  const faces = [];
  for (let j = 1; j < mesh.length; j++)
    for (let i = 1; i < mesh[j].length; i++) {
      const vertices = [
        mesh[j - 1][i - 1],
        mesh[j - 1][i],
        mesh[j][i],
        mesh[j][i - 1],
      ];
      if (vertices.every(Boolean))
        faces.push({
          i,
          j,
          color: "hsl(221 48% " + (75 - 8 * vertices[0][2]) + "%)",
        });
    }
  const dots = observations.map((row) => row.map((v, i) => normalize(v, i)));
  let azimuth = (Number(angle.value) * Math.PI) / 180,
    tilt = 0.34,
    raf = 0,
    drag;
  let width, height;
  function draw() {
    raf = 0;
    if (!canvas.isConnected) return;
    const ca = Math.cos(azimuth),
      sa = Math.sin(azimuth);
    const ce = Math.cos(tilt),
      se = Math.sin(tilt);
    function project([x, y, z]) {
      const depth = sa * x + ca * y;
      return [
        ca * x - sa * y,
        depth * se - z * 0.73 * ce,
        depth * ce + z * 0.73 * se,
      ];
    }
    const projectedMesh = mesh.map((row) =>
      row.map((vertex) => vertex && project(vertex)),
    );
    const projectedDots = dots.map(project);
    const floorCorners = [
      [-1, -1, -1],
      [-1, 1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, -1, 1],
    ].map(project);
    const visible = [
      ...projectedMesh.flat().filter(Boolean),
      ...projectedDots,
      ...floorCorners,
    ];
    const [u0, u1] = extent(visible, (p) => p[0]);
    const [v0, v1] = extent(visible, (p) => p[1]);
    const scale = Math.min((width - 86) / (u1 - u0), (height - 48) / (v1 - v0));
    const centerX = (width - scale * (u1 + u0)) / 2;
    const centerY = (height - scale * (v1 + v0)) / 2;
    const screen = ([u, v, depth]) => [
      centerX + scale * u,
      centerY + scale * v,
      depth,
    ];
    const position = (point) => screen(project(point));
    function path(points, color, close) {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (const p of points.slice(1)) ctx.lineTo(p[0], p[1]);
      if (close) {
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.strokeStyle = close ? "#899bb9" : color;
      ctx.stroke();
    }
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 0.7;
    for (let i = -1; i <= 1; i += 0.5) {
      path([position([i, -1, -1]), position([i, 1, -1])], "#dce3ea");
      path([position([-1, i, -1]), position([1, i, -1])], "#dce3ea");
    }
    const screenMesh = projectedMesh.map((row) =>
      row.map((vertex) => vertex && screen(vertex)),
    );
    const objects = faces.map(({ i, j, color }) => {
      const points = [
        screenMesh[j - 1][i - 1],
        screenMesh[j - 1][i],
        screenMesh[j][i],
        screenMesh[j][i - 1],
      ];
      return {
        points,
        color,
        depth: points.reduce((sum, p) => sum + p[2], 0) / 4,
      };
    });
    for (const point of projectedDots) {
      const p = screen(point);
      objects.push({ p, depth: p[2] });
    }
    objects.sort((a, b) => a.depth - b.depth);
    for (const object of objects) {
      if (object.points) {
        ctx.globalAlpha = 0.76;
        path(object.points, object.color, true);
      } else {
        ctx.globalAlpha = 0.91;
        ctx.beginPath();
        ctx.arc(
          object.p[0],
          object.p[1],
          dots.length > 120 ? 2.4 : 3.7,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = "#203857";
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    const origin = position([-1, -1, -1]);
    const ends = [
      [1, -1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
    ].map(position);
    ctx.font = "12px system-ui";
    ctx.textAlign = "center";
    ends.forEach((end, i) => {
      path([origin, end], "#54677c");
      ctx.fillStyle = "#273953";
      const text = ["X₁", "X₂", "Y"][i] + " · " + num(bounds[i][1], 2);
      const half = ctx.measureText(text).width / 2 + 2;
      ctx.fillText(
        text,
        Math.max(half, Math.min(width - half, end[0])),
        Math.max(14, Math.min(height - 2, end[1] + (i === 2 ? -8 : 15))),
      );
      const middle = (bounds[i][0] + bounds[i][1]) / 2;
      ctx.fillText(
        num(middle, 2),
        (origin[0] + end[0]) / 2 + (i === 2 ? -17 : 0),
        (origin[1] + end[1]) / 2 + 12,
      );
    });
  }
  const queue = () => {
    if (!raf) raf = requestAnimationFrame(draw);
  };
  function resize() {
    width = Math.max(160, canvas.clientWidth);
    height = Math.max(215, Math.min(365, width * 0.57));
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.height = height + "px";
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    queue();
  }
  const resizeObserver = new ResizeObserver(() => {
    if (canvas.clientWidth !== width) resize();
  });
  resizeObserver.observe(canvas);
  angle.oninput = () => {
    azimuth = (Number(angle.value) * Math.PI) / 180;
    queue();
  };
  canvas.onpointerdown = (e) => {
    drag = { x: e.clientX, y: e.clientY, azimuth, tilt };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    azimuth = drag.azimuth + (e.clientX - drag.x) * 0.013;
    tilt = Math.max(
      0.08,
      Math.min(1.3, drag.tilt + (e.clientY - drag.y) * 0.009),
    );
    angle.value = String(
      (((((azimuth * 180) / Math.PI + 180) % 360) + 360) % 360) - 180,
    );
    queue();
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  resize();
  return () => {
    cancelAnimationFrame(raf);
    resizeObserver.disconnect();
  };
}
