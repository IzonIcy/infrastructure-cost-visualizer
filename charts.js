// Palette the painters below use.
const modelColors = {
  "on-demand": "#35566d",
  reserved: "#a55a32",
  spot: "#6f8265",
};

const categorySwatches = [
  ["#35566d", "#54718a"],
  ["#a55a32", "#c17a52"],
  ["#6f8265", "#90a384"],
  ["#7f6475", "#a37d98"],
  ["#907242", "#b6935f"],
];

// Canvas painting for the category bars, the commitment donut, and the
// forecast line. Each painter is handed the element it draws into, so none of
// them reads the page's element map and they can be exercised with a stub
// canvas. Loaded as a classic script, before app.js.

function getCanvasSurface(canvas) {
  const dpr = window.devicePixelRatio || 1;
  // clientWidth/Height exclude the CSS border; getBoundingClientRect does
  // not. canvas has border: 1px, so the backing store was 2px oversized in
  // both axes and the drawing was clipped along the right and bottom.
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);

  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  return { ctx, width, height };
}

function drawCategoryBars(listEl, categoryMap, currency) {
  listEl.innerHTML = "";
  const entries = [...categoryMap.entries()].sort((a, b) => b[1] - a[1]);

  if (!entries.length) {
    listEl.textContent = "No category data yet.";
    return;
  }

  const maxValue = entries[0][1] || 1;

  entries.forEach(([category, cost], index) => {
    const row = document.createElement("div");
    row.className = "bar-row";

    const label = document.createElement("span");
    label.textContent = category;

    const track = document.createElement("div");
    track.className = "bar-track";

    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${(cost / maxValue) * 100}%`;
    const [start, end] = categorySwatches[index % categorySwatches.length];
    fill.style.background = `linear-gradient(90deg, ${start}, ${end})`;

    const value = document.createElement("span");
    value.className = "bar-value";
    value.textContent = formatCurrency(
      fromBaseCurrency(cost, currency),
      currency,
    );

    track.appendChild(fill);
    row.append(label, track, value);
    listEl.appendChild(row);
  });
}

function drawDonut(canvas, legendEl, modelMap, currency) {
  const { ctx, width, height } = getCanvasSurface(canvas);
  const entries = [...modelMap.entries()];
  const total = entries.reduce((sum, [, value]) => sum + value, 0);

  legendEl.innerHTML = "";

  if (!total) {
    ctx.fillStyle = "#55656c";
    ctx.font = "16px IBM Plex Sans";
    ctx.fillText("No commitment mix yet", 20, 34);
    return;
  }

  const cx = width / 2;
  const cy = height / 2;
  const radius = 88;
  const innerRadius = 54;
  let start = -Math.PI / 2;

  entries.forEach(([model, value]) => {
    const angle = (value / total) * Math.PI * 2;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, start, start + angle);
    ctx.closePath();
    ctx.fillStyle = modelColors[model];
    ctx.fill();
    start += angle;

    const item = document.createElement("div");
    item.className = "legend-item";

    const dot = document.createElement("span");
    dot.className = "legend-dot";
    dot.style.background = modelColors[model];

    const label = document.createElement("span");
    label.textContent = `${formatModelLabel(model)} · ${Math.round((value / total) * 100)}% · ${formatCurrency(
      fromBaseCurrency(value, currency),
      currency,
    )}`;

    item.append(dot, label);
    legendEl.appendChild(item);
  });

  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = "#fffdf9";
  ctx.fill();

  const totalText = formatCurrency(fromBaseCurrency(total, currency), currency);
  ctx.fillStyle = "#33424a";
  ctx.font = "600 14px IBM Plex Mono";
  ctx.fillText(totalText, cx - ctx.measureText(totalText).width / 2, cy + 4);
}

function drawForecast(canvas, points, currency) {
  const { ctx, width, height } = getCanvasSurface(canvas);
  const pad = { top: 26, right: 26, bottom: 34, left: 52 };
  const chartWidth = width - pad.left - pad.right;
  const chartHeight = height - pad.top - pad.bottom;

  const maxY = Math.max(...points, 1);
  const minY = Math.min(...points, 0);
  const domain = maxY - minY || 1;
  const yFor = (value) =>
    pad.top + chartHeight - ((value - minY) / domain) * chartHeight;

  ctx.strokeStyle = "rgba(95, 108, 114, 0.26)";
  ctx.lineWidth = 1;
  for (let step = 0; step <= 4; step += 1) {
    const y = pad.top + (chartHeight * step) / 4;
    const value = maxY - ((maxY - minY) * step) / 4;

    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = "#647177";
    ctx.font = "11px IBM Plex Mono";
    ctx.fillText(
      formatCurrency(fromBaseCurrency(value, currency), currency),
      8,
      y + 4,
    );
  }

  ctx.beginPath();
  points.forEach((value, index) => {
    const x = pad.left + (chartWidth * index) / 11;
    const y = yFor(value);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  const areaGradient = ctx.createLinearGradient(
    0,
    pad.top,
    0,
    pad.top + chartHeight,
  );
  areaGradient.addColorStop(0, "rgba(53, 86, 109, 0.2)");
  areaGradient.addColorStop(1, "rgba(53, 86, 109, 0.02)");
  ctx.lineTo(pad.left + chartWidth, pad.top + chartHeight);
  ctx.lineTo(pad.left, pad.top + chartHeight);
  ctx.closePath();
  ctx.fillStyle = areaGradient;
  ctx.fill();

  ctx.beginPath();
  points.forEach((value, index) => {
    const x = pad.left + (chartWidth * index) / 11;
    const y = yFor(value);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#35566d";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  points.forEach((value, index) => {
    const x = pad.left + (chartWidth * index) / 11;
    const y = yFor(value);

    ctx.beginPath();
    ctx.arc(x, y, 3.1, 0, Math.PI * 2);
    ctx.fillStyle = "#a55a32";
    ctx.fill();

    if (index === 0 || index === 11) {
      const marker = index === 0 ? "Now" : "12 mo";
      const markerValue = formatCurrency(
        fromBaseCurrency(value, currency),
        currency,
      );
      ctx.fillStyle = "#4d595f";
      ctx.font = "12px IBM Plex Sans";
      ctx.fillText(marker, x - 14, height - 12);
      ctx.fillStyle = "#3f4b52";
      ctx.font = "11px IBM Plex Mono";
      ctx.fillText(markerValue, x - 28, y - 10);
    }
  });
}

// Loaded as a classic script in the browser, required by tests in node.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    modelColors,
    categorySwatches,
    getCanvasSurface,
    drawCategoryBars,
    drawDonut,
    drawForecast,
  };
}
