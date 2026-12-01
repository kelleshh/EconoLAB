import { esc, num } from "./view.js";
import {
  extent,
  ticks,
  tickStep,
  line as pathLine,
} from "./vendor/d3-geometry.js";

const blue = "#3863ad",
  orange = "#b05b20",
  dot = "#394762";
const minmax = extent;
function scale(values, target) {
  let [lo, hi] = minmax(values);
  // A constant prediction may differ across rows only by a few rounding units.
  const magnitude = Math.max(Math.abs(lo), Math.abs(hi));
  if (hi - lo <= 32 * Number.EPSILON * magnitude) {
    const padding = magnitude ? magnitude * 0.05 : 1;
    lo -= padding;
    hi += padding;
  }
  const step = tickStep(lo, hi, target);
  const low = Math.floor(lo / step) * step,
    high = Math.ceil(hi / step) * step;
  const tickValues = ticks(low, high, Math.round((high - low) / step));
  // A shared origin keeps closely spaced ticks readable at large absolute levels.
  const origin = Math.abs(low) > 10000 * (high - low) ? low : 0;
  const decimals = Math.max(0, Math.min(16, 1 - Math.floor(Math.log10(step))));
  const tickLabel = (tick) => {
    const difference = tick - origin;
    const rounded = Math.abs(difference) < step * 1e-10 ? 0 : difference;
    return rounded && Math.abs(rounded) < 1e-4
      ? rounded.toExponential(2)
      : num(rounded, decimals);
  };
  const title = (name) =>
    origin === 0
      ? name
      : name +
        " − (" +
        Number(origin.toPrecision(16)).toLocaleString("ru-RU", {
          maximumSignificantDigits: 16,
        }) +
        ")";
  return { lo: low, hi: high, ticks: tickValues, tickLabel, title };
}
function tickText(n) {
  const v = Math.abs(n);
  return v && (v >= 1e6 || v < 0.001) ? n.toExponential(1) : num(n, 4);
}
function line(x1, y1, x2, y2, attrs = "") {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${attrs}/>`;
}
function txt(x, y, text, attrs = "") {
  return `<text x="${x}" y="${y}" ${attrs}>${esc(text)}</text>`;
}
function circle(x, y, r, color, title) {
  return `<circle class="pt" cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="white" stroke-width="1"><title>${esc(title)}</title></circle>`;
}
// Each line is supplied by the fitted model. Axis bounds also include its end points.
export function plot2d({
  x,
  y,
  lines = [],
  curve = null,
  ids = null,
  radii = null,
  detail = null,
  fitted = null,
  added = -1,
  xLabel,
  yLabel,
  title,
  xBounds = null,
  yBounds = null,
  bars = false,
  zero = false,
  compact = false,
  width = null,
}) {
  const available =
    width || document.querySelector("#chart")?.clientWidth || window.innerWidth;
  const small = available < 510;
  const w = small ? Math.max(310, Math.min(470, available)) : 690,
    h = compact ? 260 : 350;
  const l = small ? 49 : 60,
    r = w - 23,
    t = 34,
    b = h - 48;
  const xTicks = Math.max(
    2,
    Math.min(compact ? 4 : 7, Math.floor((available - 76) / 95)),
  );
  const xs = scale(xBounds || x, xTicks);
  const lineEnds = lines.flatMap((s) => [
    s.b0 + s.b1 * xs.lo,
    s.b0 + s.b1 * xs.hi,
  ]);
  const ys = scale(
    [
      ...(yBounds || y),
      ...lineEnds,
      ...(fitted || []),
      ...(curve ? curve.y.filter(Number.isFinite) : []),
      ...(bars || zero ? [0] : []),
    ],
    5,
  );
  const px = (v) => l + ((v - xs.lo) / (xs.hi - xs.lo)) * (r - l);
  const py = (v) => b - ((v - ys.lo) / (ys.hi - ys.lo)) * (b - t);
  let svg =
    '<svg class="plot" role="img" viewBox="0 0 ' +
    w +
    " " +
    h +
    '" aria-label="' +
    esc(title) +
    '"><title>' +
    esc(title) +
    "</title>";
  for (const v of ys.ticks)
    svg +=
      line(l, py(v), r, py(v), 'stroke="#dfe4ed"') +
      txt(l - 9, py(v) + 4, ys.tickLabel(v), 'text-anchor="end"');
  for (const v of xs.ticks)
    svg +=
      line(px(v), t, px(v), b, 'stroke="#e8ebf2" stroke-dasharray="3 4"') +
      txt(px(v), b + 21, xs.tickLabel(v), 'text-anchor="middle"');
  svg +=
    line(l, b, r, b, 'stroke="#929caf"') +
    line(l, t, l, b, 'stroke="#929caf"') +
    txt(l, 18, ys.title(yLabel), 'class="axis-title"') +
    txt(
      (r + l) / 2,
      h - 5,
      xs.title(xLabel),
      'class="axis-title" text-anchor="middle"',
    );
  if (zero)
    svg += line(l, py(0), r, py(0), 'stroke="#68748c" stroke-dasharray="5 4"');
  if (fitted)
    x.forEach((v, i) => {
      svg += line(
        px(v),
        py(y[i]),
        px(v),
        py(fitted[i]),
        'stroke="#7f8ba3" stroke-width="1.7" stroke-dasharray="3 3"',
      );
    });
  for (const s of lines) {
    svg += line(
      px(xs.lo),
      py(s.b0 + s.b1 * xs.lo),
      px(xs.hi),
      py(s.b0 + s.b1 * xs.hi),
      'stroke="' +
        (s.manual ? orange : blue) +
        '" stroke-width="3" ' +
        (s.manual ? 'stroke-dasharray="9 6"' : ""),
    );
  }
  if (curve) {
    const path = pathLine()
      .defined((_, i) => Number.isFinite(curve.y[i]))
      .x((v) => px(v))
      .y((_, i) => py(curve.y[i]))(curve.x);
    if (path)
      svg += `<path class="model-curve" d="${path}" fill="none" stroke="${blue}" stroke-width="3"/>`;
  }
  x.forEach((v, i) => {
    const xx = px(v),
      yy = py(y[i]),
      hint =
        (ids ? "Строка " + ids[i] + " · " : "") +
        xLabel +
        " = " +
        num(v) +
        "; " +
        yLabel +
        " = " +
        num(y[i]) +
        (detail ? " · " + detail[i] : "");
    if (bars) {
      const width = Math.min(32, ((r - l) / x.length) * 0.65);
      svg +=
        '<rect x="' +
        (xx - width / 2) +
        '" width="' +
        width +
        '" y="' +
        yy +
        '" height="' +
        Math.max(0, py(0) - yy) +
        '" fill="#8172cc"><title>' +
        esc(hint) +
        "</title></rect>";
    } else if (i === added) {
      svg +=
        '<path d="M' +
        xx +
        " " +
        (yy - 7) +
        'l7 7-7 7-7-7Z" fill="' +
        orange +
        '" stroke="white" stroke-width="1.2"><title>' +
        esc(hint) +
        "</title></path>";
    } else {
      svg += circle(
        xx,
        yy,
        radii?.[i] ?? (x.length > 100 ? 3.3 : 5.8),
        radii ? orange : dot,
        hint,
      );
    }
  });
  return '<div class="graph-wrap">' + svg + "</svg></div>";
}
// Orthographic projection of (x1,x2,y). Common scales put the points and surface in one space.
export function planePlot(xs, zs, ys, c, camera, residuals, axes) {
  const width = 620,
    height = 355;
  const [xl, xh] = minmax(xs),
    [zl, zh] = minmax(zs);
  const level = (x, z) => c[0] + c[1] * x + c[2] * z;
  const corners = [
    [xl, zl],
    [xh, zl],
    [xh, zh],
    [xl, zh],
  ];
  const [yl, yh] = minmax([...ys, ...corners.map(([x, z]) => level(x, z))]);
  const { angle, elevation, zoom } = camera;
  function project(x, z, y) {
    const nx = (2 * (x - xl)) / (xh - xl) - 1,
      nz = (2 * (z - zl)) / (zh - zl) - 1,
      ny = 1.55 * ((y - yl) / (yh - yl) - 0.5);
    const u = nx * Math.cos(angle) - nz * Math.sin(angle),
      depth = nx * Math.sin(angle) + nz * Math.cos(angle);
    return [
      width / 2 + u * 126 * zoom,
      height * 0.5 +
        (depth * Math.sin(elevation) - ny * Math.cos(elevation)) * 98 * zoom,
    ];
  }
  const floor = (x, z) => project(x, z, yl),
    surface = (x, z) => project(x, z, level(x, z));
  const segment = (a, b, attrs) => line(...a, ...b, attrs);
  let svg = `<svg class="plot plane" role="img" aria-label="${esc("Наблюдения и плоскость регрессии. Оси: " + axes.join(", "))}" viewBox="0 0 ${width} ${height}">`;
  for (let i = 0; i <= 4; i++) {
    const x = xl + ((xh - xl) * i) / 4,
      z = zl + ((zh - zl) * i) / 4;
    svg +=
      segment(floor(x, zl), floor(x, zh), 'stroke="#d8deea"') +
      segment(floor(xl, z), floor(xh, z), 'stroke="#d8deea"');
  }
  const markers = xs
    .map((x, i) => ({ x, z: zs[i], y: ys[i] }))
    .sort(
      (a, b) =>
        ((a.x - b.x) / (xh - xl)) * Math.sin(angle) +
        ((a.z - b.z) / (zh - zl)) * Math.cos(angle),
    );
  const point = ({ x, z, y }) =>
    circle(
      ...project(x, z, y),
      4.8,
      dot,
      num(x) + "; " + num(z) + "; " + num(y),
    );
  svg += markers
    .filter((p) => p.y < level(p.x, p.z))
    .map(point)
    .join("");
  svg +=
    '<polygon points="' +
    corners.map(([x, z]) => surface(x, z).join(",")).join(" ") +
    '" fill="#8e9bdb" fill-opacity=".43" stroke="' +
    blue +
    '" stroke-width="1.7"/>';
  for (let i = 1; i < 6; i++) {
    const x = xl + ((xh - xl) * i) / 6,
      z = zl + ((zh - zl) * i) / 6;
    svg +=
      segment(surface(x, zl), surface(x, zh), 'stroke="#8295c4"') +
      segment(surface(xl, z), surface(xh, z), 'stroke="#8295c4"');
  }
  if (residuals)
    markers.forEach(({ x, z, y }) => {
      svg += segment(
        surface(x, z),
        project(x, z, y),
        'stroke="#6d5d90" stroke-dasharray="3 2"',
      );
    });
  svg += markers
    .filter((p) => p.y >= level(p.x, p.z))
    .map(point)
    .join("");
  const origin = floor(xl, zl);
  const axisEnds = [floor(xh, zl), floor(xl, zh), project(xl, zl, yh)];
  const bounds = [
    [xl, xh],
    [zl, zh],
    [yl, yh],
  ];
  for (const [i, end] of axisEnds.entries()) {
    const axis = axes[i].length > 20 ? axes[i].slice(0, 19) + "…" : axes[i];
    const offset = i === 2 ? -12 : 16;
    const middle = [(origin[0] + end[0]) / 2, (origin[1] + end[1]) / 2];
    const tick = (bounds[i][0] + bounds[i][1]) / 2;
    svg += segment(origin, end, 'stroke="#55637b" stroke-width="1.4"');
    svg += txt(
      middle[0] + (i === 2 ? -11 : 0),
      middle[1] + (i === 2 ? 3 : 13),
      tickText(tick),
      'class="axis-tick" text-anchor="' + (i === 2 ? "end" : "middle") + '"',
    );
    svg += txt(
      end[0],
      Math.max(13, Math.min(height - 4, end[1] + offset)),
      axis + " · " + tickText(bounds[i][1]),
      'class="axis-title" text-anchor="middle"',
    );
  }
  return '<div class="graph-wrap">' + svg + "</svg></div>";
}
