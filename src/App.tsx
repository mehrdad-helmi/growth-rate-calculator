import { useMemo, useState } from "react";
import "./App.css";

type Point = {
  x: number;
  y: number;
};

type DragTarget = "p1" | "p2" | "p3" | "p4" | null;

type TableRow = {
  month: number;
  startProgress: number;
  endProgress: number;
  monthlyGrowthPercent: number;
  monthlyGramSale: number;
  cumulativeGramSale: number;
  monthlyProfitUsd: number;
  cumulativeProfitUsd: number;
  monthlyProfitToman: number;
  cumulativeProfitToman: number;
};

const SVG_WIDTH = 1100;
const SVG_HEIGHT = 700;
const PADDING = 80;

const startPoint: Point = { x: 0, y: 0 };
const finishPoint: Point = { x: 1, y: 1 };

const MAX_SIMULATION_MONTHS = 1200;
const CURVE_SAMPLE_COUNT = 1600;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function factorial(n: number): number {
  if (n <= 1) return 1;
  return n * factorial(n - 1);
}

function binomialCoefficient(n: number, k: number): number {
  return factorial(n) / (factorial(k) * factorial(n - k));
}

function bezier(points: Point[], t: number): Point {
  const n = points.length - 1;

  return points.reduce(
    (acc, point, i) => {
      const coefficient =
        binomialCoefficient(n, i) * (1 - t) ** (n - i) * t ** i;

      return {
        x: acc.x + coefficient * point.x,
        y: acc.y + coefficient * point.y,
      };
    },
    { x: 0, y: 0 }
  );
}

function toSvgPoint(point: Point): Point {
  return {
    x: PADDING + point.x * (SVG_WIDTH - PADDING * 2),
    y: SVG_HEIGHT - PADDING - point.y * (SVG_HEIGHT - PADDING * 2),
  };
}

function fromSvgPoint(point: Point): Point {
  return {
    x: clamp((point.x - PADDING) / (SVG_WIDTH - PADDING * 2), 0, 1),
    y: clamp((SVG_HEIGHT - PADDING - point.y) / (SVG_HEIGHT - PADDING * 2), 0, 1),
  };
}

function normalizedSaleToGramSale({
  normalizedSale,
  initialMonthlyGramSale,
  finishMonthlyGramSale,
}: {
  normalizedSale: number;
  initialMonthlyGramSale: number;
  finishMonthlyGramSale: number;
}) {
  return (
    initialMonthlyGramSale +
    normalizedSale * (finishMonthlyGramSale - initialMonthlyGramSale)
  );
}

function findCurvePointByProgress(
  curveSamples: Point[],
  cumulativeProgress: number
): Point {
  let bestPoint = curveSamples[0];
  let bestDifference = Infinity;

  for (const point of curveSamples) {
    const difference = Math.abs(point.y - cumulativeProgress);

    if (difference < bestDifference) {
      bestDifference = difference;
      bestPoint = point;
    }
  }

  return bestPoint;
}

function formatPercent(value: number): string {
  return `${Number(value.toFixed(2)).toLocaleString()}%`;
}

function formatGram(value: number): string {
  return `${Number(value.toFixed(2)).toLocaleString()} gr`;
}

function formatUsd(value: number): string {
  return `$${Number(value.toFixed(2)).toLocaleString()}`;
}

function formatToman(value: number): string {
  return `${Math.round(value).toLocaleString()} toman`;
}

export default function App() {
  const [p1, setP1] = useState<Point>({ x: 0.15, y: 0.05 });
  const [p2, setP2] = useState<Point>({ x: 0.35, y: 0.2 });
  const [p3, setP3] = useState<Point>({ x: 0.65, y: 0.75 });
  const [p4, setP4] = useState<Point>({ x: 0.85, y: 0.95 });

  const [initialMonthlyGramSale, setInitialMonthlyGramSale] = useState(200);
  const [finishSaleGrowthFactor, setFinishSaleGrowthFactor] = useState(5);
  const [totalCumulativeGramSale, setTotalCumulativeGramSale] = useState(10000);

  const [profitPerGramUsd, setProfitPerGramUsd] = useState(60);
  const [usdToTomanRate, setUsdToTomanRate] = useState(60000);

  const [dragTarget, setDragTarget] = useState<DragTarget>(null);

  const finishMonthlyGramSale =
    initialMonthlyGramSale * finishSaleGrowthFactor;

  const bezierPoints = useMemo(
    () => [startPoint, p1, p2, p3, p4, finishPoint],
    [p1, p2, p3, p4]
  );

  const curveSamples = useMemo(() => {
    return Array.from({ length: CURVE_SAMPLE_COUNT + 1 }, (_, index) => {
      const t = index / CURVE_SAMPLE_COUNT;
      return bezier(bezierPoints, t);
    });
  }, [bezierPoints]);

  const pathData = curveSamples
    .filter((_, index) => index % 4 === 0)
    .map((point, index) => {
      const svgPoint = toSvgPoint(point);
      return `${index === 0 ? "M" : "L"} ${svgPoint.x} ${svgPoint.y}`;
    })
    .join(" ");

  const tableValues = useMemo<TableRow[]>(() => {
    const rows: TableRow[] = [];

    if (
      initialMonthlyGramSale <= 0 ||
      totalCumulativeGramSale <= 0 ||
      finishSaleGrowthFactor <= 0
    ) {
      return rows;
    }

    let month = 1;
    let cumulativeGramSale = 0;
    let cumulativeProfitUsd = 0;
    let cumulativeProfitToman = 0;
    let previousMonthlyGramSale = initialMonthlyGramSale;

    while (
      cumulativeGramSale < totalCumulativeGramSale &&
      month <= MAX_SIMULATION_MONTHS
    ) {
      const startProgress = clamp(
        cumulativeGramSale / totalCumulativeGramSale,
        0,
        1
      );

      const curvePoint = findCurvePointByProgress(curveSamples, startProgress);

      const rawMonthlyGramSale = normalizedSaleToGramSale({
        normalizedSale: clamp(curvePoint.x, 0, 1),
        initialMonthlyGramSale,
        finishMonthlyGramSale,
      });

      const monthlyGramSale =
        month === 1
          ? initialMonthlyGramSale
          : Math.max(rawMonthlyGramSale, previousMonthlyGramSale);

      const remainingGramSale = totalCumulativeGramSale - cumulativeGramSale;
      const actualMonthlyGramSale = Math.min(monthlyGramSale, remainingGramSale);

      const monthlyGrowthPercent =
        month === 1
          ? 0
          : ((actualMonthlyGramSale - previousMonthlyGramSale) /
              previousMonthlyGramSale) *
            100;

      const monthlyProfitUsd = actualMonthlyGramSale * profitPerGramUsd;
      const monthlyProfitToman = monthlyProfitUsd * usdToTomanRate;

      cumulativeGramSale += actualMonthlyGramSale;
      cumulativeProfitUsd += monthlyProfitUsd;
      cumulativeProfitToman += monthlyProfitToman;

      const endProgress = clamp(
        cumulativeGramSale / totalCumulativeGramSale,
        0,
        1
      );

      rows.push({
        month,
        startProgress,
        endProgress,
        monthlyGrowthPercent,
        monthlyGramSale: actualMonthlyGramSale,
        cumulativeGramSale,
        monthlyProfitUsd,
        cumulativeProfitUsd,
        monthlyProfitToman,
        cumulativeProfitToman,
      });

      previousMonthlyGramSale = actualMonthlyGramSale;
      month++;
    }

    return rows;
  }, [
    curveSamples,
    initialMonthlyGramSale,
    finishMonthlyGramSale,
    finishSaleGrowthFactor,
    totalCumulativeGramSale,
    profitPerGramUsd,
    usdToTomanRate,
  ]);

  const finalRow = tableValues[tableValues.length - 1];

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!dragTarget) return;

    const rect = event.currentTarget.getBoundingClientRect();

    const svgPoint = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };

    const nextPoint = fromSvgPoint(svgPoint);

    if (dragTarget === "p1") setP1(nextPoint);
    if (dragTarget === "p2") setP2(nextPoint);
    if (dragTarget === "p3") setP3(nextPoint);
    if (dragTarget === "p4") setP4(nextPoint);
  }

  function renderHandle(
    point: Point,
    label: string,
    target: DragTarget,
    draggable: boolean
  ) {
    const svgPoint = toSvgPoint(point);

    return (
      <g
        className={draggable ? "handle draggable" : "handle fixed"}
        onPointerDown={(event) => {
          if (!draggable) return;

          event.currentTarget.setPointerCapture(event.pointerId);
          setDragTarget(target);
        }}
        onPointerUp={() => setDragTarget(null)}
      >
        <circle cx={svgPoint.x} cy={svgPoint.y} r="10" />
        <text x={svgPoint.x + 12} y={svgPoint.y - 12}>
          {label}
        </text>
      </g>
    );
  }

  return (
    <main className="app">
      <h1>Monthly Gram Sale Curve Distributor</h1>

      <section className="panel">
        <div className="form-grid">
          <label>
            Initial monthly sale
            <input
              type="number"
              min={0}
              value={initialMonthlyGramSale}
              onChange={(event) =>
                setInitialMonthlyGramSale(Number(event.target.value))
              }
            />
          </label>

          <label>
            Finish sale growth factor
            <input
              type="number"
              min={1}
              step={0.1}
              value={finishSaleGrowthFactor}
              onChange={(event) =>
                setFinishSaleGrowthFactor(Number(event.target.value))
              }
            />
          </label>

          <label>
            Finish monthly sale
            <input type="text" value={formatGram(finishMonthlyGramSale)} readOnly />
          </label>

          <label>
            Total cumulative gram sale
            <input
              type="number"
              min={0}
              value={totalCumulativeGramSale}
              onChange={(event) =>
                setTotalCumulativeGramSale(Number(event.target.value))
              }
            />
          </label>

          <label>
            Profit per gram / USD
            <input
              type="number"
              min={0}
              value={profitPerGramUsd}
              onChange={(event) => setProfitPerGramUsd(Number(event.target.value))}
            />
          </label>

          <label>
            USD to Toman rate
            <input
              type="number"
              min={0}
              value={usdToTomanRate}
              onChange={(event) => setUsdToTomanRate(Number(event.target.value))}
            />
          </label>

          <PointInput label="Handle 1" point={p1} onChange={setP1} />
          <PointInput label="Handle 2" point={p2} onChange={setP2} />
          <PointInput label="Handle 3" point={p3} onChange={setP3} />
          <PointInput label="Handle 4" point={p4} onChange={setP4} />
        </div>
      </section>

      <section className="summary">
        {finalRow ? (
          <>
            <strong>
              It takes {finalRow.month} months to reach{" "}
              {formatGram(totalCumulativeGramSale)} total cumulative gram sale.
            </strong>

            <p>
              Start monthly sale: {formatGram(initialMonthlyGramSale)} | Finish
              monthly sale: {formatGram(finishMonthlyGramSale)}
            </p>

            <p>
              Final cumulative sale: {formatGram(finalRow.cumulativeGramSale)} |
              Total profit: {formatUsd(finalRow.cumulativeProfitUsd)} |{" "}
              {formatToman(finalRow.cumulativeProfitToman)}
            </p>
          </>
        ) : (
          <strong>No values to calculate.</strong>
        )}

        <p>
          X axis is monthly sale in grams. Y axis is cumulative progress through
          the total target.
        </p>
      </section>

      <section className="editor">
        <svg
          width={SVG_WIDTH}
          height={SVG_HEIGHT}
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDragTarget(null)}
        >
          <rect
            className="canvas-bg"
            x="0"
            y="0"
            width={SVG_WIDTH}
            height={SVG_HEIGHT}
          />

          <line
            className="axis"
            x1={PADDING}
            y1={SVG_HEIGHT - PADDING}
            x2={SVG_WIDTH - PADDING}
            y2={SVG_HEIGHT - PADDING}
          />

          <line
            className="axis"
            x1={PADDING}
            y1={PADDING}
            x2={PADDING}
            y2={SVG_HEIGHT - PADDING}
          />

          <text
            className="axis-label"
            x={SVG_WIDTH / 2 - 80}
            y={SVG_HEIGHT - 24}
          >
            Monthly sale in grams
          </text>

          <text className="axis-label" x={14} y={SVG_HEIGHT / 2}>
            Cumulative %
          </text>

          <text
            className="axis-label"
            x={PADDING}
            y={SVG_HEIGHT - PADDING + 28}
          >
            {formatGram(initialMonthlyGramSale)}
          </text>

          <text
            className="axis-label"
            x={SVG_WIDTH - PADDING - 120}
            y={SVG_HEIGHT - PADDING + 28}
          >
            {formatGram(finishMonthlyGramSale)}
          </text>

          <text className="axis-label" x={PADDING - 52} y={PADDING + 4}>
            100%
          </text>

          <text
            className="axis-label"
            x={PADDING - 38}
            y={SVG_HEIGHT - PADDING + 4}
          >
            0%
          </text>

          {bezierPoints.slice(0, -1).map((point, index) => {
            const current = toSvgPoint(point);
            const next = toSvgPoint(bezierPoints[index + 1]);

            return (
              <line
                key={index}
                className="control-line"
                x1={current.x}
                y1={current.y}
                x2={next.x}
                y2={next.y}
              />
            );
          })}

          <path className="curve" d={pathData} />

          {renderHandle(startPoint, "Start", null, false)}
          {renderHandle(p1, "H1", "p1", true)}
          {renderHandle(p2, "H2", "p2", true)}
          {renderHandle(p3, "H3", "p3", true)}
          {renderHandle(p4, "H4", "p4", true)}
          {renderHandle(finishPoint, "Finish", null, false)}
        </svg>
      </section>

      <section className="table-panel">
        <h2>Monthly Values</h2>

        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Start Progress</th>
              <th>End Progress</th>
              <th>Monthly Growth</th>
              <th>Monthly Gram Sale</th>
              <th>Cumulative Gram Sale</th>
              <th>Monthly Profit USD</th>
              <th>Cumulative Profit USD</th>
              <th>Monthly Profit Toman</th>
              <th>Cumulative Profit Toman</th>
            </tr>
          </thead>

          <tbody>
            {tableValues.map((row) => (
              <tr key={row.month}>
                <td>{row.month}</td>
                <td>{formatPercent(row.startProgress * 100)}</td>
                <td>{formatPercent(row.endProgress * 100)}</td>
                <td>{formatPercent(row.monthlyGrowthPercent)}</td>
                <td>{formatGram(row.monthlyGramSale)}</td>
                <td>{formatGram(row.cumulativeGramSale)}</td>
                <td>{formatUsd(row.monthlyProfitUsd)}</td>
                <td>{formatUsd(row.cumulativeProfitUsd)}</td>
                <td>{formatToman(row.monthlyProfitToman)}</td>
                <td>{formatToman(row.cumulativeProfitToman)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

function PointInput({
  label,
  point,
  onChange,
}: {
  label: string;
  point: Point;
  onChange: (point: Point) => void;
}) {
  return (
    <fieldset>
      <legend>{label}</legend>

      <label>
        X
        <input
          type="number"
          min={0}
          max={1}
          step={0.001}
          value={point.x}
          onChange={(event) =>
            onChange({
              ...point,
              x: clamp(Number(event.target.value), 0, 1),
            })
          }
        />
      </label>

      <label>
        Y
        <input
          type="number"
          min={0}
          max={1}
          step={0.001}
          value={point.y}
          onChange={(event) =>
            onChange({
              ...point,
              y: clamp(Number(event.target.value), 0, 1),
            })
          }
        />
      </label>
    </fieldset>
  );
}