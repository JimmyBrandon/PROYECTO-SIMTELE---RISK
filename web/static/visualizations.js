(() => {
  const cabinColors = {
    detencion: "#22C55E",
    deterioro: "#F43F5E",
    oscilaciones: "#A78BFA",
    sensores: "#F5B544",
  };

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const fmt = (value, digits = 2) => number(value).toLocaleString("es-BO", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });

  function points(series) {
    return (series?.data || []).filter((point) => Array.isArray(point)
      && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])))
      .map((point) => [Number(point[0]), Number(point[1])]);
  }

  function interpolate(data, at) {
    if (!data?.length) return 0;
    if (at <= data[0][0]) return data[0][1];
    if (at >= data[data.length - 1][0]) return data[data.length - 1][1];
    let low = 0;
    let high = data.length - 1;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (data[middle][0] <= at) low = middle;
      else high = middle;
    }
    const [x0, y0] = data[low];
    const [x1, y1] = data[high];
    const ratio = x1 === x0 ? 0 : (at - x0) / (x1 - x0);
    return y0 + (y1 - y0) * ratio;
  }

  function identifyModule(result, container) {
    const declared = result?.case_code || result?.case || container?.closest("#view")?.dataset.module;
    if (["detencion", "deterioro", "oscilaciones", "sensores"].includes(declared)) return declared;
    const title = String(result?.case_title || result?.case_name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (title.includes("detencion")) return "detencion";
    if (title.includes("deterioro")) return "deterioro";
    if (title.includes("oscilacion")) return "oscilaciones";
    if (title.includes("sensor")) return "sensores";
    return null;
  }

  function cabinDrawing(color) {
    return `
      <g class="visual-cabin" id="visual-cabin" transform="translate(0 0)">
        <line x1="0" y1="-58" x2="0" y2="-27" stroke="#252B33" stroke-width="4" stroke-linecap="round"/>
        <circle cx="0" cy="-60" r="6" fill="#D7DCE1" stroke="#252B33" stroke-width="3"/>
        <path d="M-33 -27 Q-33 -35 -25 -35 H25 Q33 -35 33 -27 V8 Q33 18 23 18 H-23 Q-33 18 -33 8 Z" fill="${color}" stroke="#E8EEF7" stroke-width="2.5"/>
        <path d="M-25 -25 H-4 V-4 H-25 Z M4 -25 H25 V-4 H4 Z" fill="#D5DAE0" stroke="#65707C" stroke-width="1" opacity=".98"/>
        <path d="M-27 4 H27" stroke="${color}" stroke-width="2.5" opacity=".96"/>
        <path d="M-12 18 L-8 25 H8 L12 18 Z" fill="#090D13" stroke="#090D13" stroke-width="1"/>
      </g>`;
  }

  function cableScene(color, { station = true, hills = true } = {}) {
    return `
      <defs>
        <linearGradient id="scene-sky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#edf8fa"/><stop offset="1" stop-color="#d6e9ed"/></linearGradient>
        <linearGradient id="scene-ground" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#d6ede5"/><stop offset="1" stop-color="#b8d8cc"/></linearGradient>
      </defs>
      <rect width="840" height="260" rx="18" fill="url(#scene-sky)"/>
      ${hills ? '<path d="M0 218 L120 146 L203 197 L321 110 L445 202 L568 132 L706 215 L840 153 V260 H0Z" fill="#b8d4d2" opacity=".68"/><path d="M0 235 L105 190 L213 222 L343 165 L475 236 L620 184 L756 228 L840 194 V260 H0Z" fill="url(#scene-ground)"/>' : ''}
      <path d="M0 85 L840 55" stroke="#fff" stroke-width="9" opacity=".65"/>
      <path d="M0 85 L840 55" stroke="#647b88" stroke-width="3"/>
      <g fill="none" stroke="#6e8791" stroke-width="7" stroke-linecap="round">
        <path d="M198 79 V214 M185 91 H211"/><path d="M525 66 V185 M512 78 H538"/>
      </g>
      ${station ? '<g><path d="M744 48 V178 H812 V45" fill="#dce9e8" stroke="#78919a" stroke-width="3"/><path d="M735 48 H821" stroke="#486775" stroke-width="7"/><path d="M757 178 V204 M800 178 V204" stroke="#68808a" stroke-width="5"/><text x="778" y="223" text-anchor="middle" class="visual-svg-label">ESTACIÓN</text></g>' : ''}
      <path d="M52 232 H790" stroke="#ffffff" stroke-width="2" opacity=".75"/>`;
  }

  function sceneFor(module, result) {
    const charts = result?.charts || [];
    const params = result?.parameters || {};
    const color = cabinColors[module];

    if (module === "detencion") {
      const velocity = points(charts[0]?.series?.find((series) => String(series.name).includes("Analítica · constante")) || charts[0]?.series?.[0]);
      const distance = points(charts[1]?.series?.find((series) => String(series.name).includes("Analítica · constante")) || charts[1]?.series?.[0]);
      if (!velocity.length || !distance.length) return null;
      const v0 = number(params.v0, velocity[0][1]);
      const reaction = Math.max(0, number(params.tr));
      const deceleration = Math.max(0.0001, number(params.a, 1));
      const brakingDuration = velocity[velocity.length - 1][0];
      const totalDuration = reaction + brakingDuration;
      const totalDistance = Math.max(distance[distance.length - 1][1], 0.001);
      const svg = `<svg class="visual-svg visual-cable-svg" viewBox="0 0 840 260" role="img" aria-label="Cabina animada durante el tiempo de reacción y el frenado">
        ${cableScene(color)}
        <text x="35" y="30" class="visual-svg-kicker">RECORRIDO Y FRENADO</text>
        <g id="visual-cabin-placement" transform="translate(0 0)">${cabinDrawing(color)}</g>
        <g transform="translate(45 242)"><circle r="5" fill="${color}"/><text x="12" y="4" class="visual-svg-label">Desplazamiento de la cabina</text></g>
      </svg>`;
      return {
        title: "Detención de emergencia",
        subtitle: "Recorre la fase de reacción y observa cómo disminuye la velocidad hasta detenerse.",
        unit: "s",
        end: Math.max(totalDuration, 0.001),
        svg,
        caption: "La posición y la velocidad se vinculan con el modelo principal de detención.",
        update(time, root) {
          const brakingTime = clamp(time - reaction, 0, brakingDuration);
          const speed = time <= reaction ? v0 : Math.max(0, interpolate(velocity, brakingTime));
          const traveled = time <= reaction ? v0 * time : interpolate(distance, brakingTime);
          const progress = clamp(traveled / totalDistance, 0, 1);
          const x = 70 + progress * 635;
          const cableY = 83 - progress * 25;
          root.querySelector("#visual-cabin-placement")?.setAttribute("transform", `translate(${x} ${cableY + 60})`);
          const phase = time >= totalDuration - 1e-6 ? "Detenida" : time < reaction ? "Reacción" : "Frenado";
          return { value: `${fmt(speed, 2)} m/s`, detail: phase };
        },
      };
    }

    if (module === "deterioro") {
      const curve = charts[0]?.series?.find((series) => String(series.name).toLowerCase().includes("d(t)")) || charts[0]?.series?.[0];
      const data = points(curve);
      if (!data.length) return null;
      const thresholdSeries = charts[0]?.series?.find((series) => String(series.name).toLowerCase().includes("umbral"));
      const threshold = points(thresholdSeries)[0]?.[1] ?? number(params.threshold, data[data.length - 1][1]);
      const crossingIndex = data.findIndex((point) => point[1] >= threshold);
      const crossingTime = crossingIndex > 0
        ? data[crossingIndex - 1][0] + (threshold - data[crossingIndex - 1][1])
          * (data[crossingIndex][0] - data[crossingIndex - 1][0])
          / Math.max(data[crossingIndex][1] - data[crossingIndex - 1][1], 1e-12)
        : data[data.length - 1][0];
      const maximumIndicator = Math.max(threshold, ...data.map((point) => point[1]), 0.001) * 1.08;
      const barTop = 75;
      const barBottom = 204;
      const scaleY = (value) => barBottom - clamp(value / maximumIndicator, 0, 1) * (barBottom - barTop);
      const svg = `<svg class="visual-svg visual-cable-svg" viewBox="0 0 840 260" role="img" aria-label="Cabina roja con ventanas grises y evolución del indicador de deterioro">
        ${cableScene(color, { station: false })}
        <text x="35" y="30" class="visual-svg-kicker">AVANCE DEL ESCENARIO</text>
        <g id="visual-cabin-placement" transform="translate(0 0)">${cabinDrawing(color)}</g>
        <g class="visual-gauge">
          <rect x="658" y="43" width="153" height="178" rx="13" fill="#ffffff" stroke="#d6e1e6"/>
          <text x="734" y="65" text-anchor="middle" class="visual-svg-kicker">INDICADOR D(t)</text>
          <rect x="681" y="${barTop}" width="28" height="${barBottom - barTop}" rx="14" fill="#edf1f4"/>
          <rect id="visual-gauge-fill" x="681" y="${barBottom}" width="28" height="0" rx="14" fill="${color}"/>
          <line x1="671" x2="721" y1="${scaleY(threshold)}" y2="${scaleY(threshold)}" stroke="#F43F5E" stroke-width="2" stroke-dasharray="4 3"/>
          <text x="731" y="${scaleY(threshold) + 4}" class="visual-gauge-caption">Umbral</text>
          <text id="visual-gauge-value" x="734" y="197" text-anchor="middle" class="visual-svg-value">${fmt(data[0][1], 3)}</text>
          <text x="734" y="213" text-anchor="middle" class="visual-gauge-caption">u.</text>
        </g>
        <text x="55" y="242" class="visual-svg-label">La cabina acompaña el avance visual del tiempo</text>
      </svg>`;
      return {
        title: "Evolución del indicador de deterioro",
        subtitle: "Sigue el escenario hasta su umbral, con una guía roja como referencia visual.",
        unit: String(params.time_unit || "años simulados"),
        end: Math.max(crossingTime, 0.001),
        svg,
        caption: "La cabina acompaña la animación; el indicador reproduce la curva D(t) calculada.",
        update(time, root) {
          const value = interpolate(data, time);
          const progress = clamp((time - data[0][0]) / Math.max(crossingTime - data[0][0], 1e-9), 0, 1);
          const x = 72 + progress * 520;
          const cableY = 83 - progress * 19;
          root.querySelector("#visual-cabin-placement")?.setAttribute("transform", `translate(${x} ${cableY + 60})`);
          const y = scaleY(value);
          const fill = root.querySelector("#visual-gauge-fill");
          fill?.setAttribute("y", String(y));
          fill?.setAttribute("height", String(Math.max(0, barBottom - y)));
          if (value >= threshold) fill?.setAttribute("fill", "#F43F5E");
          else fill?.setAttribute("fill", color);
          const gauge = root.querySelector("#visual-gauge-value");
          if (gauge) gauge.textContent = fmt(value, 3);
          return { value: `${fmt(value, 3)} u.`, detail: value >= threshold ? "Umbral alcanzado" : "Indicador D(t)" };
        },
      };
    }

    if (module === "oscilaciones") {
      const reference = charts[0]?.series?.find((series) => String(series.name).toLowerCase().includes("referencia")) || charts[0]?.series?.[0];
      const data = points(reference);
      if (!data.length) return null;
      const maxAmplitude = Math.max(...data.map((point) => Math.abs(point[1])), 1e-6);
      const svg = `<svg class="visual-svg visual-cable-svg" viewBox="0 0 840 260" role="img" aria-label="Cabina morada con ventanas grises que oscila según la trayectoria calculada">
        <defs><linearGradient id="osc-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#edf8fa"/><stop offset="1" stop-color="#d9e9ed"/></linearGradient></defs>
        <rect width="840" height="260" rx="18" fill="url(#osc-sky)"/>
        <path d="M0 215 L132 163 L252 210 L375 139 L497 210 L625 152 L740 211 L840 176 V260 H0Z" fill="#c8dcda"/>
        <path d="M0 232 L125 195 L255 233 L385 182 L532 231 L674 188 L840 227 V260 H0Z" fill="#b6d7cb"/>
        <path d="M0 71 L840 44" stroke="#fff" stroke-width="10" opacity=".72"/>
        <path d="M0 71 L840 44" stroke="#667f8a" stroke-width="3"/>
        <path d="M160 65 V197 M148 77 H172 M682 49 V176 M670 61 H694" stroke="#6d8790" stroke-width="7" stroke-linecap="round"/>
        <text x="35" y="30" class="visual-svg-kicker">RESPUESTA LATERAL DE LA CABINA</text>
        <line id="visual-sway-hanger" x1="420" y1="58" x2="420" y2="145" stroke="#304b5c" stroke-width="4" stroke-linecap="round"/>
        <g id="visual-cabin-placement" transform="translate(0 0)">${cabinDrawing(color)}</g>
        <path d="M322 186 Q420 153 518 186" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="5 6" opacity=".72"/>
        <text x="420" y="236" text-anchor="middle" class="visual-svg-label">Desplazamiento calculado · modelo masa-resorte-amortiguador</text>
      </svg>`;
      return {
        title: "Oscilación lateral de la cabina",
        subtitle: "El balanceo sigue el desplazamiento calculado para el instante seleccionado.",
        unit: "s",
        end: Math.max(data[data.length - 1][0], 0.001),
        svg,
        caption: "Cabina con acentos morados asociada al módulo de oscilaciones; usa el control para recorrer x(t).",
        update(time, root) {
          const displacement = interpolate(data, time);
          const offset = clamp(displacement / maxAmplitude, -1, 1) * 104;
          const cabinX = 420 + offset;
          root.querySelector("#visual-cabin-placement")?.setAttribute("transform", `translate(${cabinX} 118)`);
          const hanger = root.querySelector("#visual-sway-hanger");
          hanger?.setAttribute("x2", String(cabinX));
          hanger?.setAttribute("y2", "58");
          return { value: `${fmt(displacement, 4)} m`, detail: "Desplazamiento x(t)" };
        },
      };
    }

    if (module === "sensores") {
      const chart = charts[0];
      const series = chart?.series || [];
      const normalized = series.map((item) => ({ ...item, data: points(item) })).filter((item) => item.data.length > 1);
      const allPoints = normalized.flatMap((item) => item.data);
      if (!allPoints.length) return null;
      let xMin = Math.min(...allPoints.map((point) => point[0]));
      let xMax = Math.max(...allPoints.map((point) => point[0]));
      let yMin = Math.min(...allPoints.map((point) => point[1]));
      let yMax = Math.max(...allPoints.map((point) => point[1]));
      if (xMin === xMax) xMax = xMin + 1;
      if (yMin === yMax) { yMin -= 1; yMax += 1; }
      const yPadding = (yMax - yMin) * 0.08;
      yMin -= yPadding;
      yMax += yPadding;
      const plot = { left: 62, top: 24, width: 738, height: 177 };
      const sx = (value) => plot.left + (value - xMin) / (xMax - xMin) * plot.width;
      const sy = (value) => plot.top + (yMax - value) / (yMax - yMin) * plot.height;
      const yTicks = Array.from({ length: 5 }, (_, index) => yMin + (yMax - yMin) * index / 4);
      const colors = normalized.map((item) => {
        const name = String(item.name).toLowerCase();
        if (name.includes("muestra")) return "#F5B544";
        if (name.includes("referencia")) return "#8FA3C0";
        if (name.includes("lagrange")) return "#0EA5E9";
        if (name.includes("newton")) return "#A78BFA";
        if (name.includes("spline")) return color;
        return "#34D399";
      });
      const lines = normalized.map((item, index) => {
        if (String(item.name).toLowerCase().includes("muestra")) return "";
        const coords = item.data.map(([x, y]) => `${sx(x).toFixed(2)},${sy(y).toFixed(2)}`).join(" ");
        const dash = String(item.name).toLowerCase().includes("referencia") ? ' stroke-dasharray="7 5"' : "";
        return `<polyline points="${coords}" fill="none" stroke="${colors[index]}" stroke-width="${String(item.name).toLowerCase().includes("spline") ? 3.5 : 2.2}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`;
      }).join("");
      const sampleIndex = normalized.findIndex((item) => String(item.name).toLowerCase().includes("muestra"));
      const sampleDots = sampleIndex < 0 ? "" : normalized[sampleIndex].data.map(([x, y]) =>
        `<circle cx="${sx(x).toFixed(2)}" cy="${sy(y).toFixed(2)}" r="4.2" fill="${colors[sampleIndex]}" stroke="#fff" stroke-width="1.5"/>`).join("");
      const selectedIndex = normalized.findIndex((item) => String(item.name).toLowerCase().includes("spline"));
      const markerIndex = selectedIndex >= 0 ? selectedIndex : normalized.findIndex((item) => !String(item.name).toLowerCase().includes("muestra"));
      const markerSeries = normalized[markerIndex >= 0 ? markerIndex : 0];
      const grid = yTicks.map((tick) => `<line x1="${plot.left}" x2="${plot.left + plot.width}" y1="${sy(tick)}" y2="${sy(tick)}" stroke="#dce7eb"/><text x="${plot.left - 9}" y="${sy(tick) + 4}" text-anchor="end" class="visual-chart-tick">${fmt(tick, 2)}</text>`).join("");
      const svg = `<svg class="visual-svg visual-sensor-svg" viewBox="0 0 840 260" role="img" aria-label="Curvas de interpolación con cursor animado y muestras destacadas">
        <rect width="840" height="260" rx="18" fill="#f7fbfc"/>
        ${grid}
        <path d="M${plot.left} ${plot.top} V${plot.top + plot.height} H${plot.left + plot.width}" fill="none" stroke="#728895" stroke-width="1.4"/>
        ${lines}${sampleDots}
        <line id="visual-sensor-cursor" x1="${plot.left}" x2="${plot.left}" y1="${plot.top}" y2="${plot.top + plot.height}" stroke="${color}" stroke-width="2.4" stroke-dasharray="4 4" opacity=".95"/>
        <circle id="visual-sensor-marker" cx="${plot.left}" cy="${plot.top}" r="7" fill="${colors[markerIndex >= 0 ? markerIndex : 0]}" stroke="#fff" stroke-width="3"/>
        <text x="${plot.left + plot.width / 2}" y="243" text-anchor="middle" class="visual-svg-label">Tiempo (s)</text>
        <text x="19" y="112" text-anchor="middle" class="visual-svg-label" transform="rotate(-90 19 112)">Lectura (mm)</text>
      </svg>`;
      const legend = normalized.map((item, index) => `<span class="visual-legend-item"><i style="--legend-color:${colors[index]}"></i>${esc(item.name)}</span>`).join("");
      return {
        title: "Reconstrucción de las lecturas",
        subtitle: "El cursor recorre las muestras y las curvas calculadas por Lagrange, Newton y spline.",
        start: xMin,
        unit: "s",
        end: Math.max(xMax - xMin, 0.001),
        svg,
        caption: "El punto móvil destaca el valor interpolado en el instante seleccionado.",
        legend,
        update(time, root) {
          const x = clamp(time, xMin, xMax);
          const value = interpolate(markerSeries?.data || [], x);
          const px = sx(x);
          const py = sy(value);
          const cursor = root.querySelector("#visual-sensor-cursor");
          cursor?.setAttribute("x1", String(px));
          cursor?.setAttribute("x2", String(px));
          const marker = root.querySelector("#visual-sensor-marker");
          marker?.setAttribute("cx", String(px));
          marker?.setAttribute("cy", String(py));
          return { value: `${fmt(value, 3)} mm`, detail: markerSeries?.name || "Lectura reconstruida" };
        },
      };
    }
    return null;
  }

  function chartCursorController(container, result, module) {
    const layout = container.querySelector(".results-layout");
    if (layout) layout.style.setProperty("--chart-accent", cabinColors[module]);
    const charts = result?.charts || [];
    const cursors = [...container.querySelectorAll(".results-layout .chart-card")].map((card, index) => {
      const chart = charts[index];
      const canvas = card.querySelector("canvas");
      if (!chart || !canvas) return null;
      const series = (chart.series || []).map((item) => ({ ...item, data: points(item) })).filter((item) => item.data.length);
      const allPoints = series.flatMap((item) => item.data);
      if (!allPoints.length) return null;
      const preferredNames = module === "sensores"
        ? ["spline", "lagrange", "newton", "referencia"]
        : ["d(t)", "analítica", "referencia", "spline", "lagrange", "newton"];
      const preferred = preferredNames.map((term) => series.find((item) => String(item.name).toLowerCase().includes(term))).find(Boolean);
      const markerSeries = preferred || series.reduce((best, item) => item.data.length > best.data.length ? item : best, series[0]);
      let xMin = Math.min(...allPoints.map((point) => point[0]));
      let xMax = Math.max(...allPoints.map((point) => point[0]));
      let yMin = Math.min(...allPoints.map((point) => point[1]));
      let yMax = Math.max(...allPoints.map((point) => point[1]));
      if (xMin === xMax) xMax = xMin + 1;
      if (yMin === yMax) { yMin -= 1; yMax += 1; }
      const yPadding = (yMax - yMin) * 0.1;
      yMin -= yPadding;
      yMax += yPadding;
      const count = (chart.series || []).length;
      const legendRows = Math.max(1, Math.ceil(count / Math.min(2, Math.max(1, count))));
      const padding = { left: 72, right: 18, top: 19 + legendRows * 13, bottom: 43 };
      const line = document.createElement("span");
      line.className = "chart-playback-cursor";
      line.setAttribute("aria-hidden", "true");
      const marker = document.createElement("i");
      line.append(marker);
      card.append(line);
      return { canvas, chart, markerSeries, xMin, xMax, yMin, yMax, padding, line, marker };
    });

    return (time, fraction) => cursors.forEach((cursor) => {
      if (!cursor) return;
      const { canvas, chart, markerSeries, xMin, xMax, yMin, yMax, padding, line, marker } = cursor;
      const timeAxis = /tiempo|año/i.test(String(chart.x_label || ""));
      const chartTime = module === "detencion" ? Math.max(0, time - number(result.parameters?.tr)) : time;
      const x = timeAxis ? chartTime : xMin + fraction * (xMax - xMin);
      const boundedX = clamp(x, xMin, xMax);
      const value = interpolate(markerSeries.data, boundedX);
      const ratioX = (boundedX - xMin) / (xMax - xMin);
      const ratioY = (yMax - value) / (yMax - yMin);
      const logicalWidth = canvas.width / (window.devicePixelRatio || 1);
      const logicalHeight = canvas.height / (window.devicePixelRatio || 1);
      const scaleX = canvas.clientWidth / Math.max(logicalWidth, 1);
      const scaleY = canvas.clientHeight / Math.max(logicalHeight, 1);
      const plotWidth = logicalWidth - padding.left - padding.right;
      const plotHeight = logicalHeight - padding.top - padding.bottom;
      line.style.left = `${canvas.offsetLeft + (padding.left + ratioX * plotWidth) * scaleX}px`;
      line.style.top = `${canvas.offsetTop + padding.top * scaleY}px`;
      line.style.height = `${plotHeight * scaleY}px`;
      marker.style.top = `${ratioY * plotHeight * scaleY}px`;
    });
  }

  function mount(root, visual, updateCharts) {
    const range = root.querySelector(".visual-range");
    const play = root.querySelector(".visual-play");
    const reset = root.querySelector(".visual-reset");
    const timeOutput = root.querySelector(".visual-time");
    const valueOutput = root.querySelector(".visual-value");
    const detailOutput = root.querySelector(".visual-detail");
    let fraction = 0;
    let playing = false;
    let frameId = 0;
    let lastTime = 0;

    const pause = () => {
      playing = false;
      lastTime = 0;
      if (frameId) cancelAnimationFrame(frameId);
      frameId = 0;
      play.textContent = "▶ Reproducir";
      play.setAttribute("aria-pressed", "false");
      root.classList.remove("is-playing");
    };

    const render = () => {
      const time = number(visual.start) + fraction * visual.end;
      range.value = String(Math.round(fraction * 1000));
      const reading = visual.update(time, root);
      timeOutput.textContent = `${fmt(time, 3)} ${visual.unit}`;
      valueOutput.textContent = reading.value;
      detailOutput.textContent = reading.detail;
      updateCharts?.(time, fraction);
    };

    const tick = (timestamp) => {
      if (!playing) return;
      if (!lastTime) lastTime = timestamp;
      fraction = Math.min(1, fraction + (timestamp - lastTime) / 9000);
      lastTime = timestamp;
      render();
      if (fraction >= 1) pause();
      else frameId = requestAnimationFrame(tick);
    };

    range.addEventListener("input", () => {
      pause();
      fraction = Number(range.value) / 1000;
      render();
    });
    play.addEventListener("click", () => {
      if (playing) { pause(); return; }
      if (fraction >= 1) fraction = 0;
      playing = true;
      play.textContent = "Ⅱ Pausar";
      play.setAttribute("aria-pressed", "true");
      root.classList.add("is-playing");
      frameId = requestAnimationFrame(tick);
    });
    reset.addEventListener("click", () => {
      pause();
      fraction = 0;
      render();
      range.focus();
    });

    document.addEventListener("visibilitychange", pause);
    window.addEventListener("resize", render);
    render();
    return () => {
      pause();
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("resize", render);
    };
  }

  let disposeActive = () => {};
  window.addEventListener("simtele:result-rendered", (event) => {
    disposeActive();
    const { result, container } = event.detail || {};
    if (!result || !container) return;
    const module = identifyModule(result, container);
    if (!module) return;
    const visual = sceneFor(module, result);
    const charts = container.querySelector(".results-layout");
    if (!visual || !charts) return;
    const updateCharts = chartCursorController(container, result, module);

    const root = document.createElement("section");
    root.className = `sim-visual sim-visual--${module}`;
    root.setAttribute("aria-label", `Animación interactiva: ${visual.title}`);
    root.innerHTML = `
      <div class="sim-visual__heading">
        <div class="sim-visual__copy">
          <span class="sim-visual__eyebrow">VISTA DINÁMICA · M${({ detencion: 1, deterioro: 2, oscilaciones: 3, sensores: 4 })[module]}</span>
          <h3>${esc(visual.title)}</h3>
          <p>${esc(visual.subtitle)}</p>
        </div>
        <div class="sim-visual__reading" aria-live="off">
          <span class="visual-detail"></span>
          <strong class="visual-value"></strong>
        </div>
      </div>
      <div class="sim-visual__stage">${visual.svg}</div>
      ${visual.legend ? `<div class="sim-visual__legend">${visual.legend}</div>` : ""}
      <div class="sim-visual__controls">
        <div class="sim-visual__buttons">
          <button type="button" class="visual-play" aria-pressed="false">▶ Reproducir</button>
          <button type="button" class="visual-reset">↺ Reiniciar</button>
        </div>
        <label class="sim-visual__scrubber"><span>Recorrido</span><input class="visual-range" type="range" min="0" max="1000" step="1" value="0" aria-label="Avanzar por la animación de la simulación"><output class="visual-time"></output></label>
      </div>
      <p class="sim-visual__caption">${esc(visual.caption)}</p>`;
    charts.insertAdjacentElement("beforebegin", root);
    disposeActive = mount(root, visual, updateCharts);
  });
  window.addEventListener("hashchange", () => {
    disposeActive();
    disposeActive = () => {};
  });
})();
