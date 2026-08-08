"use strict";

const SVG_NS = "http://www.w3.org/2000/svg";

const state = {
  data: null,
  query: "",
  topic: "all",
  status: "all",
  sort: "closing",
};

const nodes = {
  grid: document.querySelector("#market-grid"),
  empty: document.querySelector("#market-empty"),
  resultCount: document.querySelector("#result-count"),
  search: document.querySelector("#market-search"),
  topic: document.querySelector("#topic-filter"),
  sort: document.querySelector("#sort-filter"),
  status: document.querySelector("#status-filter"),
  clear: document.querySelector("#clear-filters"),
  template: document.querySelector("#market-card-template"),
};

function element(tag, className, text) {
  const value = document.createElement(tag);
  if (className) value.className = className;
  if (text !== undefined) value.textContent = text;
  return value;
}

function svgElement(tag, attributes = {}) {
  const value = document.createElementNS(SVG_NS, tag);
  Object.entries(attributes).forEach(([key, attribute]) => value.setAttribute(key, String(attribute)));
  return value;
}

function safeUrl(value) {
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    if (parsed.hostname === "reddit.com" || parsed.hostname.endsWith(".reddit.com")) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

function formatProbability(value) {
  return Number.isFinite(value) ? `${Math.round(value * 100)}%` : "—";
}

function formatDate(value) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatTimestamp(value) {
  if (!value) return "Awaiting forecast";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `Updated ${new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date)}`;
}

function statusLabel(value) {
  return {
    open: "Open",
    monitoring: "Monitoring",
    needs_review: "Needs review",
    resolved: "Resolved",
  }[value] || "Open";
}

function renderLoading() {
  nodes.grid.replaceChildren();
  for (let index = 0; index < 4; index += 1) {
    nodes.grid.append(element("article", "market-card loading-card"));
  }
}

function renderList(container, values, emptyText) {
  container.replaceChildren();
  const items = Array.isArray(values) && values.length ? values : [emptyText];
  items.forEach((value) => container.append(element("li", "", String(value))));
}

function renderSparkline(container, history) {
  container.replaceChildren();
  const values = (Array.isArray(history) ? history : [])
    .map((item) => Number(item.probability_yes))
    .filter((value) => Number.isFinite(value) && value >= 0 && value <= 1);
  if (!values.length) return;

  const width = 156;
  const height = 58;
  const inset = 4;
  const x = (index) => values.length === 1
    ? width / 2
    : inset + (index / (values.length - 1)) * (width - inset * 2);
  const y = (value) => inset + (1 - value) * (height - inset * 2);
  const points = values.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  const svg = svgElement("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": "Probability history" });
  if (values.length > 1) {
    svg.append(svgElement("polygon", {
      class: "spark-area",
      points: `${inset},${height - inset} ${points} ${width - inset},${height - inset}`,
    }));
    svg.append(svgElement("polyline", { class: "spark-line", points }));
  }
  values.forEach((value, index) => {
    svg.append(svgElement("circle", { class: "spark-dot", cx: x(index), cy: y(value), r: 3.5 }));
  });
  container.append(svg);
}

function renderEvidence(container, market) {
  container.replaceChildren();
  const seen = new Set();
  const evidence = [];

  (market.evidence || []).forEach((item) => {
    const url = safeUrl(item.url);
    if (url && !seen.has(url)) {
      seen.add(url);
      evidence.push({
        url,
        title: item.claim || item.publisher || "Supporting evidence",
        meta: `${item.publisher || "Public source"}${item.source_type ? ` · ${item.source_type}` : ""}`,
        primary: Boolean(item.is_primary),
      });
    }
  });

  (market.latest_forecast?.source_urls || []).forEach((item) => {
    const url = safeUrl(item);
    if (url && !seen.has(url)) {
      seen.add(url);
      evidence.push({ url, title: "Forecast source", meta: new URL(url).hostname, primary: false });
    }
  });

  if (!evidence.length) {
    container.append(element("p", "", "No public evidence links are available yet."));
    return;
  }

  evidence.forEach((item) => {
    const link = element("a", "evidence-item");
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.append(element("strong", "", item.title));
    link.append(element("span", item.primary ? "primary-label" : "", `${item.meta}${item.primary ? " · Primary" : ""}`));
    container.append(link);
  });
}

function appendMeta(container, label, value) {
  const item = element("span");
  item.append(document.createTextNode(`${label} `));
  item.append(element("strong", "", value));
  container.append(item);
}

function renderMarketCard(market) {
  const card = nodes.template.content.firstElementChild.cloneNode(true);
  const forecast = market.latest_forecast;
  const probability = forecast ? Number(forecast.probability_yes) : null;

  card.dataset.marketId = market.id;
  card.querySelector(".topic-chip").textContent = market.topic || "Other";
  const status = card.querySelector(".status-chip");
  status.textContent = statusLabel(market.status);
  status.classList.add(market.status || "open");
  card.querySelector(".market-question").textContent = market.question;
  card.querySelector(".market-background").textContent = market.background || market.audience_case || "Public evidence is being reviewed.";

  const ring = card.querySelector(".probability-ring");
  ring.style.setProperty("--probability", Number.isFinite(probability) ? Math.round(probability * 100) : 0);
  ring.setAttribute("aria-label", Number.isFinite(probability) ? `Yes probability ${formatProbability(probability)}` : "No forecast yet");
  ring.querySelector("span").textContent = Number.isFinite(probability) ? "YES" : "—";
  card.querySelector(".probability-value").textContent = formatProbability(probability);
  card.querySelector(".probability-time").textContent = formatTimestamp(forecast?.observed_at);
  renderSparkline(card.querySelector(".sparkline"), market.forecast_history);

  const meta = card.querySelector(".market-meta");
  appendMeta(meta, market.status === "resolved" ? "Determined" : "Closes", formatDate(market.status === "resolved" ? market.resolution_time : market.close_time));
  if (Number.isFinite(market.quality_score)) appendMeta(meta, "Quality", `${market.quality_score}/100`);
  if (Array.isArray(market.communities) && market.communities.length) appendMeta(meta, "Signal", market.communities.join(", "));

  const forecastDetail = card.querySelector(".forecast-detail");
  if (forecast) {
    card.querySelector(".forecast-rationale").textContent = forecast.rationale || "No rationale supplied.";
    renderList(card.querySelector(".yes-factors"), forecast.factors_for_yes, "No supporting factor recorded.");
    renderList(card.querySelector(".no-factors"), forecast.factors_for_no, "No opposing factor recorded.");
    card.querySelector(".uncertainty-note").textContent = forecast.uncertainty_note || "No additional uncertainty note.";
  } else {
    forecastDetail.hidden = true;
  }

  renderEvidence(card.querySelector(".evidence-list"), market);
  card.querySelector(".yes-rule").textContent = market.rules?.yes || "Not specified.";
  card.querySelector(".no-rule").textContent = market.rules?.no || "Not specified.";
  card.querySelector(".cancellation-rule").textContent = market.rules?.cancellation || "Not specified.";
  renderList(card.querySelector(".edge-cases"), market.rules?.edge_cases, "No special edge cases recorded.");

  const outcomeSection = card.querySelector(".outcome-detail");
  if (market.outcome) {
    const box = element("div", "outcome-box");
    const result = element("div");
    result.append(element("span", "probability-label", "Final outcome"));
    result.append(element("strong", "", market.outcome.value));
    box.append(result);
    const source = safeUrl(market.outcome.source_url);
    if (source) {
      const link = element("a", "", "Resolution evidence ↗");
      link.href = source;
      link.target = "_blank";
      link.rel = "noreferrer";
      box.append(link);
    }
    if (Number.isFinite(market.brier_score)) {
      box.append(element("span", "probability-label", `Brier ${Number(market.brier_score).toFixed(3)}`));
    }
    card.querySelector(".outcome-content").append(box);
  } else {
    outcomeSection.hidden = true;
  }

  return card;
}

function searchableText(market) {
  return [
    market.question,
    market.topic,
    market.background,
    market.audience_case,
    ...(market.communities || []),
    ...(market.evidence || []).flatMap((item) => [item.publisher, item.claim, item.source_type]),
  ].filter(Boolean).join(" ").toLowerCase();
}

function marketTime(market, key) {
  const value = key === "newest" ? market.latest_forecast?.observed_at : market.close_time;
  const time = new Date(value || 0).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function visibleMarkets() {
  const query = state.query.trim().toLowerCase();
  const markets = state.data.markets.filter((market) => {
    const topicMatch = state.topic === "all" || market.topic === state.topic;
    const statusMatch = state.status === "all"
      || (state.status === "resolved" && market.status === "resolved")
      || (state.status === "open" && market.status !== "resolved");
    return topicMatch && statusMatch && (!query || searchableText(market).includes(query));
  });

  return markets.sort((left, right) => {
    if (state.sort === "probability-high" || state.sort === "probability-low") {
      const leftProbability = Number(left.latest_forecast?.probability_yes ?? -1);
      const rightProbability = Number(right.latest_forecast?.probability_yes ?? -1);
      return state.sort === "probability-high"
        ? rightProbability - leftProbability
        : leftProbability - rightProbability;
    }
    if (state.sort === "newest") return marketTime(right, "newest") - marketTime(left, "newest");
    const leftResolved = left.status === "resolved" ? 1 : 0;
    const rightResolved = right.status === "resolved" ? 1 : 0;
    return leftResolved - rightResolved || marketTime(left, "closing") - marketTime(right, "closing");
  });
}

function renderMarkets() {
  const markets = visibleMarkets();
  nodes.grid.replaceChildren(...markets.map(renderMarketCard));
  nodes.grid.setAttribute("aria-busy", "false");
  nodes.grid.hidden = markets.length === 0;
  nodes.empty.hidden = markets.length !== 0;
  nodes.resultCount.textContent = `${markets.length} of ${state.data.markets.length} market${markets.length === 1 ? "" : "s"}`;
}

function renderSummary(data) {
  const summary = data.summary;
  const stats = document.querySelectorAll("#hero-stats strong");
  [summary.markets, summary.forecasted, summary.resolved].forEach((value, index) => {
    stats[index].textContent = String(value);
  });
  const mode = document.querySelector("#data-mode");
  mode.textContent = data.site.mode === "demo" ? "Demo data" : "Paper markets";
  mode.classList.toggle("demo", data.site.mode === "demo");
  const coverage = Number(data.calibration.forecast_coverage || 0);
  document.querySelector("#coverage-value").textContent = formatProbability(coverage);
  document.querySelector("#coverage-meter").style.width = `${Math.max(0, Math.min(100, coverage * 100))}%`;
  document.querySelector("#last-updated").textContent = `Public export generated ${formatTimestamp(data.generated_at).replace("Updated ", "")}`;
  document.querySelector("#site-disclaimer").textContent = data.site.disclaimer;
}

function brierDescription(score) {
  if (!Number.isFinite(score)) return "Waiting for scored markets.";
  if (score <= 0.1) return "Strong early accuracy; more resolved markets will make this estimate sturdier.";
  if (score <= 0.25) return "Better than the 0.25 score from predicting 50% on every binary market.";
  return "Below the 50% baseline so far; review forecast errors as the sample grows.";
}

function renderCalibration(data) {
  const calibration = data.calibration;
  const hasScore = calibration.mean_brier_score !== null && Number.isFinite(Number(calibration.mean_brier_score));
  const score = hasScore ? Number(calibration.mean_brier_score) : null;
  document.querySelector("#brier-score").textContent = hasScore ? score.toFixed(3) : "—";
  document.querySelector("#brier-description").textContent = brierDescription(hasScore ? score : null);
  document.querySelector("#brier-marker").style.left = `${hasScore ? Math.max(0, Math.min(100, score * 100)) : 0}%`;
  document.querySelector("#scored-markets").textContent = String(calibration.scored_markets || 0);
  document.querySelector("#forecast-coverage").textContent = formatProbability(Number(calibration.forecast_coverage || 0));

  const chart = document.querySelector("#calibration-chart");
  const empty = document.querySelector("#calibration-empty");
  const bins = (calibration.bins || []).filter((bin) => bin.count > 0);
  chart.replaceChildren();
  chart.hidden = bins.length === 0;
  empty.hidden = bins.length !== 0;
  if (!bins.length) return;

  const width = 620;
  const height = 280;
  const margins = { left: 48, right: 18, top: 14, bottom: 38 };
  const plotWidth = width - margins.left - margins.right;
  const plotHeight = height - margins.top - margins.bottom;
  const x = (value) => margins.left + value * plotWidth;
  const y = (value) => margins.top + (1 - value) * plotHeight;
  const svg = svgElement("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": "Calibration chart comparing forecast probabilities to observed Yes outcomes" });

  [0, 0.25, 0.5, 0.75, 1].forEach((value) => {
    svg.append(svgElement("line", { class: "chart-grid", x1: x(value), x2: x(value), y1: y(0), y2: y(1) }));
    svg.append(svgElement("line", { class: "chart-grid", x1: x(0), x2: x(1), y1: y(value), y2: y(value) }));
    const xLabel = svgElement("text", { class: "chart-axis-label", x: x(value), y: height - 14, "text-anchor": "middle" });
    xLabel.textContent = `${Math.round(value * 100)}%`;
    svg.append(xLabel);
    const yLabel = svgElement("text", { class: "chart-axis-label", x: margins.left - 10, y: y(value) + 3, "text-anchor": "end" });
    yLabel.textContent = `${Math.round(value * 100)}%`;
    svg.append(yLabel);
  });
  svg.append(svgElement("line", { class: "chart-perfect", x1: x(0), y1: y(0), x2: x(1), y2: y(1) }));
  bins.forEach((bin) => {
    const point = svgElement("circle", {
      class: "chart-forecast",
      cx: x(Number(bin.mean_probability_yes)),
      cy: y(Number(bin.observed_yes_rate)),
      r: 6 + Math.min(5, Number(bin.count)),
    });
    const title = svgElement("title");
    title.textContent = `${bin.label}: forecast ${formatProbability(Number(bin.mean_probability_yes))}, observed ${formatProbability(Number(bin.observed_yes_rate))}, n=${bin.count}`;
    point.append(title);
    svg.append(point);
  });
  chart.append(svg);
}

function populateTopics(data) {
  data.topics.forEach((topic) => {
    const option = element("option", "", topic);
    option.value = topic;
    nodes.topic.append(option);
  });
}

function bindFilters() {
  nodes.search.addEventListener("input", () => {
    state.query = nodes.search.value;
    renderMarkets();
  });
  nodes.topic.addEventListener("change", () => {
    state.topic = nodes.topic.value;
    renderMarkets();
  });
  nodes.sort.addEventListener("change", () => {
    state.sort = nodes.sort.value;
    renderMarkets();
  });
  nodes.status.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-status]");
    if (!button) return;
    state.status = button.dataset.status;
    nodes.status.querySelectorAll("button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    renderMarkets();
  });
  nodes.clear.addEventListener("click", () => {
    state.query = "";
    state.topic = "all";
    state.status = "all";
    state.sort = "closing";
    nodes.search.value = "";
    nodes.topic.value = "all";
    nodes.sort.value = "closing";
    nodes.status.querySelectorAll("button").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.status === "all")));
    renderMarkets();
  });
}

function validatePayload(data) {
  if (!data || data.schema_version !== 1 || !Array.isArray(data.markets) || !Array.isArray(data.topics)) {
    throw new Error("Unsupported public data format");
  }
  return data;
}

function renderError(error) {
  nodes.grid.replaceChildren();
  nodes.grid.hidden = false;
  nodes.grid.setAttribute("aria-busy", "false");
  const card = element("article", "market-card");
  card.append(element("p", "eyebrow", "Data unavailable"));
  card.append(element("h3", "market-question", "The market board could not be loaded."));
  card.append(element("p", "market-background", "Please refresh the page or check the public repository for the latest export."));
  nodes.grid.append(card);
  nodes.resultCount.textContent = "Unable to load markets";
  console.error(error);
}

async function start() {
  renderLoading();
  bindFilters();
  try {
    const response = await fetch("./data/markets.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Market data request failed: ${response.status}`);
    state.data = validatePayload(await response.json());
    populateTopics(state.data);
    renderSummary(state.data);
    renderMarkets();
    renderCalibration(state.data);
  } catch (error) {
    renderError(error);
  }
}

start();
