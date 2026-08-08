import { readFile } from "node:fs/promises";

const dataPath = new URL("../data/markets.json", import.meta.url);
const indexPath = new URL("../index.html", import.meta.url);
const raw = await readFile(dataPath, "utf8");
const data = JSON.parse(raw);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function walk(value, visit, path = "root") {
  visit(value, path);
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, visit, `${path}[${index}]`));
  } else if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, item]) => walk(item, visit, `${path}.${key}`));
  }
}

assert(data.schema_version === 1, "schema_version must be 1");
assert(data.site && ["demo", "paper"].includes(data.site.mode), "site.mode must be demo or paper");
assert(Array.isArray(data.markets), "markets must be an array");
assert(Array.isArray(data.topics), "topics must be an array");
assert(data.evaluation_trace && Array.isArray(data.evaluation_trace.records), "evaluation_trace.records must be an array");
assert(data.summary?.markets === data.markets.length, "summary market count does not match market data");

const forbiddenKeys = new Set([
  "posts",
  "title",
  "body_excerpt",
  "canonical_url",
  "permalink",
  "provenance_report",
  "research_run_id",
  "raw_report",
  "note"
]);

walk(data, (value, path) => {
  const finalKey = path.split(".").at(-1)?.replace(/\[\d+\]$/, "");
  assert(!forbiddenKeys.has(finalKey), `private field found at ${path}`);
  if (typeof value !== "string") return;
  assert(!/\/Users\/|\/home\/|[A-Za-z]:\\/.test(value), `local file path found at ${path}`);
  if (/^https?:\/\//i.test(value)) {
    const parsed = new URL(value);
    assert(parsed.protocol === "https:" || parsed.hostname === "localhost", `non-HTTPS URL found at ${path}`);
    const isReddit = parsed.hostname === "reddit.com" || parsed.hostname.endsWith(".reddit.com");
    if (isReddit) {
      const marketSource = /^root\.markets\[\d+\]\.reddit_threads\[\d+\]\.url$/.test(path);
      const traceSource = /^root\.evaluation_trace\.records\[\d+\]\.reddit_threads\[\d+\]\.url$/.test(path);
      assert(marketSource || traceSource, `Reddit URL outside discovery provenance at ${path}`);
      assert(parsed.pathname.includes("/comments/"), `Reddit URL is not a thread permalink at ${path}`);
    }
  }
});

const ids = new Set();
for (const [index, market] of data.markets.entries()) {
  const prefix = `markets[${index}]`;
  assert(typeof market.id === "string" && market.id.length > 0, `${prefix}.id is required`);
  assert(!ids.has(market.id), `${prefix}.id is duplicated`);
  ids.add(market.id);
  assert(typeof market.question === "string" && market.question.endsWith("?"), `${prefix}.question must be a question`);
  assert(typeof market.topic === "string" && data.topics.includes(market.topic), `${prefix}.topic must appear in topics`);
  assert(Array.isArray(market.reddit_threads) && market.reddit_threads.length > 0, `${prefix}.reddit_threads must contain an original thread`);
  for (const thread of market.reddit_threads) {
    assert(typeof thread.url === "string" && typeof thread.subreddit === "string" && thread.subreddit.length > 0, `${prefix}.reddit_threads contains an invalid item`);
  }
  assert(["open", "monitoring", "needs_review", "resolved"].includes(market.status), `${prefix}.status is invalid`);
  assert(market.rules && typeof market.rules.yes === "string" && typeof market.rules.no === "string", `${prefix}.rules are incomplete`);
  if (market.latest_forecast) {
    const probability = market.latest_forecast.probability_yes;
    assert(Number.isFinite(probability) && probability >= 0 && probability <= 1, `${prefix} probability must be between 0 and 1`);
  }
  if (market.status === "resolved") assert(market.outcome, `${prefix} is resolved without an outcome`);
}

const traceIds = new Set();
const dispositions = ["accepted", "rejected", "quarantined", "in_review"];
for (const [index, record] of data.evaluation_trace.records.entries()) {
  const prefix = `evaluation_trace.records[${index}]`;
  assert(typeof record.id === "string" && record.id.length > 0, `${prefix}.id is required`);
  assert(!traceIds.has(record.id), `${prefix}.id is duplicated`);
  traceIds.add(record.id);
  assert(dispositions.includes(record.disposition), `${prefix}.disposition is invalid`);
  assert(typeof record.decision_stage === "string" && record.decision_stage.length > 0, `${prefix}.decision_stage is required`);
  assert(Array.isArray(record.reddit_threads), `${prefix}.reddit_threads must be an array`);
  if (record.disposition !== "quarantined") {
    assert(record.reddit_threads.length > 0, `${prefix}.reddit_threads must preserve an original seed link`);
  }
  for (const thread of record.reddit_threads) {
    assert(typeof thread.url === "string" && typeof thread.subreddit === "string" && thread.subreddit.length > 0, `${prefix}.reddit_threads contains an invalid item`);
  }
  assert(record.engagement && Number.isFinite(record.engagement.max_upvotes), `${prefix}.engagement is incomplete`);
  if (record.seed_evaluation) {
    assert(Number.isFinite(record.seed_evaluation.total), `${prefix}.seed_evaluation.total is required`);
    assert(record.seed_evaluation.scores && typeof record.seed_evaluation.scores === "object", `${prefix}.seed_evaluation.scores is required`);
  }
  if (record.disposition === "accepted") {
    assert(typeof record.market_question === "string" && record.market_question.endsWith("?"), `${prefix}.market_question is required for accepted seeds`);
    assert(record.final_evaluation && Number.isFinite(record.final_evaluation.total), `${prefix}.final_evaluation is required for accepted seeds`);
  }
}

const traceSummary = data.evaluation_trace.summary;
assert(traceSummary?.seeds === data.evaluation_trace.records.length, "evaluation trace seed count does not match records");
for (const disposition of dispositions) {
  const count = data.evaluation_trace.records.filter((record) => record.disposition === disposition).length;
  assert(traceSummary?.[disposition] === count, `evaluation trace ${disposition} count does not match records`);
}

const index = await readFile(indexPath, "utf8");
for (const asset of ["./styles.css", "./app.js"]) {
  assert(index.includes(asset), `index.html does not reference ${asset}`);
}

console.log(`Validated ${data.markets.length} public market records and ${data.evaluation_trace.records.length} evaluation trace records.`);
