import sample from "./sample.json";
const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Lima",
}).format(new Date());
const day = (offset) =>
  new Date(Date.parse(today) - offset * 86400000).toISOString().slice(0, 10);
const items = sample.rows.map(
  ([sku, name, category, price, stock, minimum]) => ({
    sku,
    name,
    category,
    price,
    stock,
    minimum,
  }),
);
const lookup = (sku) => items.find((p) => p.sku === sku);
const movements = sample.history.map(([sku, delta, offset], id) => ({
  id,
  sku,
  name: lookup(sku).name,
  delta,
  created: day(offset) + "T00:00:00-05:00",
}));
const ids = new Map();
function report(days) {
  const products = items.map((p) => ({
    ...p,
    value: (p.price * p.stock).toFixed(2),
    state:
      p.stock === 0
        ? "Agotado"
        : p.stock <= p.minimum
          ? "Stock bajo"
          : "Óptimo",
    buy: p.stock <= p.minimum ? 2 * p.minimum - p.stock : 0,
  }));
  products.sort(
    (a, b) =>
      a.stock / a.minimum - b.stock / b.minimum ||
      a.name.localeCompare(b.name, "es"),
  );
  const series = Array.from({ length: days }, (_, i) => ({
    day: day(days - i - 1),
    incoming: 0,
    outgoing: 0,
  }));
  const dates = new Map(series.map((s) => [s.day, s]));
  const moves = movements.filter((m) => dates.has(m.created.slice(0, 10)));
  for (const m of moves)
    dates.get(m.created.slice(0, 10))[m.delta > 0 ? "incoming" : "outgoing"] +=
      Math.abs(m.delta);
  return { moves, products, series };
}
// Only the public demo calls this adapter. Nothing is written outside this tab.
export async function demoRequest(url, options) {
  if (!options) return Response.json(report(Number(url.split("=")[1])));
  const { sku, kind, units, request_id } = JSON.parse(options.body);
  const item = lookup(sku);
  const delta = kind === "Entrada" ? units : -units;
  if (!item || !Number.isInteger(units) || units < 1 || units > 1000000)
    throw Error("Revisa la cantidad.");
  if (ids.has(request_id)) return Response.json({ stock: item.stock });
  if (item.stock + delta < 0) throw Error("Stock insuficiente");
  item.stock += delta;
  ids.set(request_id, true);
  const created = new Date(Date.now() - 18000000)
    .toISOString()
    .replace("Z", "-05:00");
  movements.unshift({
    id: movements.length,
    sku,
    name: item.name,
    delta,
    created,
  });
  return Response.json({ stock: item.stock });
}
