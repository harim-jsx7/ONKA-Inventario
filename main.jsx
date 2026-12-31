import { demoRequest } from "./demo.js";
const publicDemo = import.meta.env.MODE === "demo";
const request = publicDemo ? demoRequest : window.fetch.bind(window);
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Warehouse,
  LayoutDashboard,
  Package,
  ArrowLeftRight,
  CalendarDays,
  ChevronDown,
  Plus,
  Download,
  TriangleAlert,
  Boxes,
  Wallet,
  Search,
  X,
  ArrowRight,
  Box,
  ShieldCheck,
  Droplets,
  PackageX,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
const num = (n) => Number(n).toLocaleString("es-PE");
const money = (n) =>
  "S/ " +
  Number(n).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const date = (s) =>
  new Date(s + "T12:00")
    .toLocaleDateString("es-PE", { day: "numeric", month: "short" })
    .replace(".", "");
const states = ["Óptimo", "Stock bajo", "Agotado"];
const colors = ["#238673", "#e49a29", "#c32c39"];
const tabs = ["Resumen", "Productos", "Movimientos"];
const icon = [LayoutDashboard, Package, ArrowLeftRight];
function Trend({ data }) {
  const [pt, set] = useState(null);
  const max =
    Math.ceil(
      Math.max(1, ...data.flatMap((d) => [d.incoming, d.outgoing])) / 100,
    ) * 100;
  const x = (i) => (i * 600) / (data.length - 1);
  const y = (a) => 180 - (180 * a) / max;
  const line = (k) =>
    data
      .map((d, i) =>
        i
          ? "C" +
            [
              x(i - 0.5),
              y(data[i - 1][k]),
              x(i - 0.5),
              y(d[k]),
              x(i),
              y(d[k]),
            ].join(" ")
          : "M0 " + y(d[k]),
      )
      .join(" ");
  return (
    <section className="trend">
      <div className="row">
        <h2>Flujo de inventario</h2>
        <div className="legend">
          <i />
          Entradas
          <i />
          Salidas
        </div>
      </div>
      <div
        className="plot"
        onPointerLeave={() => set(null)}
        onPointerMove={(e) => {
          let r = e.currentTarget.getBoundingClientRect();
          set(
            Math.max(
              0,
              Math.min(
                data.length - 1,
                Math.round(
                  ((e.clientX - r.left) / r.width) * (data.length - 1),
                ),
              ),
            ),
          );
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="gridline" key={i} style={{ top: i * 25 + "%" }}>
            <span>{max - (i * max) / 4}</span>
          </div>
        ))}
        <svg
          aria-label="Unidades recibidas y despachadas por día"
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="fill" x2="0" y2="1">
              <stop stopColor="#cb3444" stopOpacity=".17" />
              <stop offset="1" stopColor="#cb3444" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={line("incoming") + " L600 180H0Z"} fill="url(#fill)" />
          {["outgoing", "incoming"].map((k, i) => (
            <path
              key={k}
              d={line(k)}
              fill="none"
              stroke={i ? "#be2533" : "#343845"}
              strokeWidth="2.3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {Array.from({ length: 7 }, (_, j) =>
          Math.round((j * (data.length - 1)) / 6),
        ).map((i) => (
          <span key={i} className="tick" style={{ left: x(i) / 6 + "%" }}>
            {date(data[i].day)}
          </span>
        ))}
        {data[pt] && (
          <div
            className="tip"
            style={{ left: "clamp(55px," + x(pt) / 6 + "%,100% - 55px)" }}
          >
            <b>{date(data[pt].day)}</b>
            <br />
            Entradas {data[pt].incoming}
            <br />
            Salidas {data[pt].outgoing}
          </div>
        )}
      </div>
    </section>
  );
}
function Editor({ products, initial, close, done }) {
  const ref = useRef(),
    id = useRef(crypto.randomUUID());
  const [sku, choose] = useState(initial || products[0].sku),
    [kind, type] = useState("Entrada"),
    [qty, amount] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const p = products.find((i) => i.sku === sku);
  const after = p.stock + (kind === "Entrada" ? 1 : -1) * Number(qty);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function save(e) {
    e.preventDefault();
    wait(true);
    try {
      const r = await request("/api/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku,
          kind,
          units: Number(qty),
          request_id: id.current,
        }),
      });
      if (!r.ok) throw Error((await r.json()).detail);
      done(kind + " registrada · " + p.name);
    } catch (err) {
      fail(err.message);
      wait(false);
    }
  }
  return (
    <dialog ref={ref} onCancel={(e) => (busy ? e.preventDefault() : close())}>
      <form onSubmit={save}>
        <div className="row">
          <h2>Registrar movimiento</h2>
          <button
            type="button"
            aria-label="Cerrar"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <div className="switch">
          {["Entrada", "Salida"].map((k) => (
            <button
              type="button"
              key={k}
              className={kind === k ? "primary" : ""}
              onClick={() => type(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <label>
          Producto
          <select value={sku} onChange={(e) => choose(e.target.value)}>
            {products.map((a) => (
              <option key={a.sku} value={a.sku}>
                {a.name} · {a.sku}
              </option>
            ))}
          </select>
        </label>
        <label>
          Unidades
          <input
            type="number"
            min="1"
            max="1000000"
            required
            value={qty}
            onChange={(e) => amount(e.target.value)}
          />
        </label>
        <p>
          {after < 0
            ? "Stock insuficiente. Disponible: " + p.stock
            : "Stock actual " + p.stock + " → Stock final " + after}
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy || after < 0}>
          Guardar movimiento
        </button>
      </form>
    </dialog>
  );
}
function download(rows) {
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + rows.map((r) => r.join(";")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "ONKA-inventario.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function App() {
  const [page, setPage] = useState(0),
    [days, period] = useState(30),
    [data, set] = useState(null),
    [editor, edit] = useState(null),
    [query, search] = useState(""),
    [filter, select] = useState(""),
    [notice, msg] = useState(""),
    [update, reload] = useState(0),
    [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    fail(false);
    request("/api/report?days=" + days)
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => active && set(d))
      .catch(() => active && fail(true));
    return () => {
      active = false;
    };
  }, [days, update]);
  useEffect(() => {
    let t = setTimeout(() => msg(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  function go(i, s = "") {
    setPage(i);
    select(s);
    search("");
    window.scrollTo(0, 0);
  }
  if (failed)
    return (
      <main>
        No pudimos leer el inventario.{" "}
        <button onClick={() => reload(update + 1)}>Reintentar</button>
      </main>
    );
  if (!data) return <main>Cargando inventario…</main>;
  const { series, products, moves } = data;
  const counts = states.map(
    (s) => products.filter((p) => p.state === s).length,
  );
  const list = (page === 2 ? moves : products).filter(
    (p) =>
      (page !== 0 || p.buy) &&
      (!filter || filter === p.state) &&
      (p.name + " " + p.sku).toLowerCase().includes(query.toLowerCase()),
  );
  const cards = [
    [
      Wallet,
      "Valor del inventario",
      money(products.reduce((a, p) => a + Number(p.value), 0)),
    ],
    [
      Boxes,
      "Unidades en stock",
      num(products.reduce((a, p) => a + p.stock, 0)),
    ],
    [TriangleAlert, "Con stock bajo", counts[1]],
    [PackageX, "Productos agotados", counts[2]],
  ];
  return (
    <>
      <header>
        <nav>
          <img src={import.meta.env.BASE_URL + "onka.png"} alt="ONKA" />
          <div className="tabs">
            {tabs.map((t, i) => {
              const I = icon[i];
              return (
                <button
                  key={t}
                  aria-current={i === page ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <I />
                  {t}
                </button>
              );
            })}
          </div>
          {publicDemo ? (
            <button
              className="demo reset"
              title="Los cambios duran hasta recargar la pestaña"
              onClick={() => window.location.reload()}
            >
              Reiniciar demo
            </button>
          ) : (
            <span className="demo">Demo</span>
          )}
          <b className="avatar">HB</b>
        </nav>
      </header>
      <main>
        <div className="row heading">
          <div>
            <h1>
              {["Resumen de inventario", "Productos", "Movimientos"][page]}
            </h1>
            <div className="sub">
              <Warehouse /> Almacén central · Lima
            </div>
          </div>
          <div className="actions">
            {page !== 1 && (
              <label className="period">
                <CalendarDays />
                Últimos {days} días
                <ChevronDown />
                <select
                  aria-label="Período"
                  value={days}
                  onChange={(e) => period(Number(e.target.value))}
                >
                  {[7, 30, 90].map((d) => (
                    <option key={d} value={d}>
                      Últimos {d} días
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button className="primary" onClick={() => edit("")}>
              <Plus />
              Registrar movimiento
            </button>
          </div>
        </div>
        {!page && (
          <>
            <div className="cards">
              {cards.map(([I, title, value], i) => (
                <button
                  key={title}
                  onClick={() => go(1, i > 1 ? states[i - 1] : "")}
                >
                  <span>
                    <I />
                  </span>
                  <div>
                    {title}
                    <strong>{value}</strong>
                  </div>
                </button>
              ))}
            </div>
            <div className="charts">
              <Trend key={days} data={series} />
              <section>
                <h2>Estado del stock</h2>
                <div className="ring">
                  <svg viewBox="0 0 120 120">
                    {counts.map((c, i) => (
                      <circle
                        key={i}
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke={colors[i]}
                        strokeWidth="13"
                        pathLength={products.length}
                        strokeDasharray={
                          Math.max(0, c - 0.12) + " " + products.length
                        }
                        strokeDashoffset={
                          -counts.slice(0, i).reduce((a, b) => a + b, 0)
                        }
                      />
                    ))}
                  </svg>
                  <strong>{products.length}</strong>Productos
                </div>
                {states.map((s, i) => (
                  <button
                    className="row state"
                    key={s}
                    onClick={() => go(1, s)}
                  >
                    <i style={{ background: colors[i] }} />
                    {s}
                    <b>{counts[i]}</b>
                    <span>
                      {Math.round((counts[i] / products.length) * 100)}%
                    </span>
                  </button>
                ))}
              </section>
            </div>
          </>
        )}
        <section className={"table mode" + page}>
          <div className="row">
            <h2>
              {
                [
                  "Prioridad de reposición",
                  "Catálogo de productos",
                  "Historial de movimientos",
                ][page]
              }
            </h2>
            {!page ? (
              <button className="link" onClick={() => go(1)}>
                Ver productos <ArrowRight />
              </button>
            ) : (
              <button
                onClick={() =>
                  download(
                    page === 2
                      ? [
                          ["Fecha", "SKU", "Producto", "Cambio"],
                          ...list.map((p) => [
                            p.created,
                            p.sku,
                            p.name,
                            p.delta,
                          ]),
                        ]
                      : [
                          [
                            "SKU",
                            "Producto",
                            "Costo",
                            "Stock",
                            "Mínimo",
                            "Estado",
                            "Compra",
                          ],
                          ...list.map((p) => [
                            p.sku,
                            p.name,
                            p.price,
                            p.stock,
                            p.minimum,
                            p.state,
                            p.buy,
                          ]),
                        ],
                  )
                }
              >
                <Download />
                Exportar CSV
              </button>
            )}
          </div>
          {!page ? (
            <p>Compra sugerida para alcanzar el doble del stock mínimo.</p>
          ) : (
            <div className="filters">
              <label>
                <Search />
                <input
                  type="search"
                  aria-label="Buscar"
                  placeholder="Buscar por producto o SKU"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {page === 1 && (
                <select
                  aria-label="Estado"
                  value={filter}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">Todos los estados</option>
                  {states.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              )}
            </div>
          )}
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {(page === 2
                    ? ["Producto", "Fecha y hora", "Movimiento", "Unidades"]
                    : [
                        "Producto",
                        "Categoría",
                        "Stock actual",
                        "Mínimo",
                        "Estado",
                        page ? "Valor" : "Compra sugerida",
                        "",
                      ]
                  ).map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const I =
                    p.category === "Embalaje"
                      ? Box
                      : p.category === "Protección"
                        ? ShieldCheck
                        : Droplets;
                  return (
                    <tr key={p.id || p.sku}>
                      <td>
                        <div className="product">
                          {page !== 2 && <I />}
                          <div>
                            {p.name}
                            <small>{p.sku}</small>
                          </div>
                        </div>
                      </td>
                      {page === 2 ? (
                        <>
                          <td>
                            {new Date(p.created).toLocaleString("es-PE", {
                              timeZone: "America/Lima",
                            })}
                          </td>
                          <td>{p.delta > 0 ? "Entrada" : "Salida"}</td>
                          <td>
                            {p.delta > 0 ? "+" : ""}
                            {p.delta}
                          </td>
                        </>
                      ) : (
                        <>
                          <td>{p.category}</td>
                          <td>
                            <b>{num(p.stock)}</b>
                          </td>
                          <td>{p.minimum}</td>
                          <td>
                            <span
                              className={"badge b" + states.indexOf(p.state)}
                            >
                              {p.state}
                            </span>
                          </td>
                          <td>{page ? money(p.value) : p.buy + " uds."}</td>
                          <td>
                            <button
                              aria-label={"Registrar para " + p.name}
                              onClick={() => edit(p.sku)}
                            >
                              <Plus />
                            </button>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!list.length && (
            <p>
              {page
                ? "Sin resultados para esta búsqueda."
                : "Todos los productos superan el mínimo."}
            </p>
          )}
        </section>
        <footer>
          ONKA · Datos ficticios{" "}
          {publicDemo &&
            " · Simulación en esta pestaña. Al recargar se reinician los cambios."}
        </footer>
      </main>
      {editor !== null && (
        <Editor
          initial={editor}
          products={products}
          close={() => edit(null)}
          done={(m) => {
            edit(null);
            reload(update + 1);
            msg(m);
          }}
        />
      )}
      {notice && <aside role="status">{notice}</aside>}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
