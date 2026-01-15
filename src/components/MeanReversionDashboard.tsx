"use client";

import { useEffect, useMemo, useState } from "react";
import type { TooltipProps } from "recharts";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  AreaChart,
  Area,
  ReferenceLine,
} from "recharts";
import { sampleSeries } from "@/data/samplePriceSeries";
import {
  MeanReversionParams,
  generateMeanRevertingSeries,
  simulateMeanReversion,
} from "@/lib/meanReversion";

const defaultStrategyParams: MeanReversionParams = {
  lookback: 30,
  entryZ: 2,
  exitZ: 0.5,
  transactionCost: 0.0005,
  stopLossPct: 0.02,
  takeProfitPct: 0.04,
  capital: 100_000,
  positionSize: 0.25,
};

const defaultSeriesParams = {
  seed: 42,
  length: 504,
  theta: 2.8,
  mu: 1.015,
  sigma: 0.18,
};

type SeriesMode = "sample" | "synthetic";

const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const equityTooltipFormatter: TooltipProps<number, string>["formatter"] = (
  value,
  name,
) => {
  if (name === "Equity" && typeof value === "number") {
    return [`$${numberFormatter.format(value)}`, "Equity"];
  }

  if (typeof value === "number") {
    return [numberFormatter.format(value), String(name ?? "")];
  }

  return [value ?? "", String(name ?? "")];
};

const zScoreTooltipFormatter: TooltipProps<number, string>["formatter"] = (
  value,
  name,
) => [numberFormatter.format(Number(value)), String(name ?? "")];

export function MeanReversionDashboard() {
  const [strategyParams, setStrategyParams] = useState(defaultStrategyParams);
  const [seriesMode, setSeriesMode] = useState<SeriesMode>("sample");
  const [seriesParams, setSeriesParams] = useState(defaultSeriesParams);
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const prices = useMemo(() => {
    if (seriesMode === "sample") {
      return sampleSeries;
    }
    return generateMeanRevertingSeries(seriesParams);
  }, [seriesMode, seriesParams]);

  const simulation = useMemo(() => {
    return simulateMeanReversion(prices, strategyParams);
  }, [prices, strategyParams]);

  const chartData = useMemo(() => {
    return prices.map((price, index) => {
      const mean = simulation.rollingMean[index];
      const zScore = simulation.zScores[index];
      return {
        index,
        Price: price,
        Equity: simulation.equity[index],
        Mean: Number.isFinite(mean) ? mean : null,
        "Z-Score": Number.isFinite(zScore) ? zScore : null,
      };
    });
  }, [prices, simulation.equity, simulation.rollingMean, simulation.zScores]);

  const winRateDisplay = `${percentFormatter.format(
    simulation.winRatePct,
  )}%`;
  const profitFactorDisplay =
    simulation.profitFactor === Number.POSITIVE_INFINITY
      ? "∞"
      : numberFormatter.format(simulation.profitFactor);

  return (
    <div className="flex flex-col gap-10">
      <section className="rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <header className="mb-6 flex flex-col gap-2">
          <h1 className="text-3xl font-semibold text-zinc-900">
            Mean Reversion Strategy Workbench
          </h1>
          <p className="text-sm text-zinc-600">
            Configure a z-score mean reversion strategy, simulate its performance,
            and review the resulting trade analytics.
          </p>
        </header>
        <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col gap-6">
            <h2 className="text-lg font-medium text-zinc-800">
              Strategy Parameters
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="flex flex-col text-sm font-medium text-zinc-700">
                Lookback Window
                <input
                  type="number"
                  min={5}
                  max={150}
                  value={strategyParams.lookback}
                  onChange={(event) =>
                    setStrategyParams((prev) => ({
                      ...prev,
                      lookback: Math.min(
                        Math.max(
                          Math.floor(Number(event.target.value) || prev.lookback),
                          5,
                        ),
                        300,
                      ),
                    }))
                  }
                  className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </label>
              <label className="flex flex-col text-sm font-medium text-zinc-700">
                Entry Z-Score
                <input
                  type="number"
                  min={0.5}
                  step={0.1}
                  value={strategyParams.entryZ}
                  onChange={(event) =>
                    setStrategyParams((prev) => {
                      const raw = Number(event.target.value);
                      if (!Number.isFinite(raw)) {
                        return prev;
                      }
                      const nextEntry = Math.min(Math.max(raw, 0.5), 5);
                      const nextExit = Math.min(prev.exitZ, nextEntry - 0.1);
                      return {
                        ...prev,
                        entryZ: nextEntry,
                        exitZ: nextExit > 0 ? nextExit : prev.exitZ,
                      };
                    })
                  }
                  className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </label>
              <label className="flex flex-col text-sm font-medium text-zinc-700">
                Exit Z-Score
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={strategyParams.exitZ}
                  onChange={(event) =>
                    setStrategyParams((prev) => {
                      const raw = Number(event.target.value);
                      if (!Number.isFinite(raw)) {
                        return prev;
                      }
                      const capped = Math.min(
                        Math.max(raw, 0.1),
                        Math.max(prev.entryZ - 0.1, 0.1),
                      );
                      return {
                        ...prev,
                        exitZ: capped,
                      };
                    })
                  }
                  className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </label>
              <label className="flex flex-col text-sm font-medium text-zinc-700">
                Position Size (% of capital)
                <input
                  type="number"
                  min={5}
                  max={100}
                  step={1}
                  value={Number((strategyParams.positionSize * 100).toFixed(1))}
                  onChange={(event) =>
                    setStrategyParams((prev) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) {
                        return {
                          ...prev,
                          positionSize: Math.min(Math.max(value, 1), 100) / 100,
                        };
                      }
                      return prev;
                    })
                  }
                  className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </label>
              <label className="flex flex-col text-sm font-medium text-zinc-700">
                Stop Loss (%)
                <input
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={Number((strategyParams.stopLossPct * 100).toFixed(2))}
                  onChange={(event) =>
                    setStrategyParams((prev) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) {
                        return {
                          ...prev,
                          stopLossPct:
                            Math.min(Math.max(value, 0.1), 50) / 100,
                        };
                      }
                      return prev;
                    })
                  }
                  className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </label>
              <label className="flex flex-col text-sm font-medium text-zinc-700">
                Take Profit (%)
                <input
                  type="number"
                  min={1}
                  max={40}
                  step={0.5}
                  value={Number((strategyParams.takeProfitPct * 100).toFixed(2))}
                  onChange={(event) =>
                    setStrategyParams((prev) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) {
                        return {
                          ...prev,
                          takeProfitPct:
                            Math.min(Math.max(value, 0.5), 80) / 100,
                        };
                      }
                      return prev;
                    })
                  }
                  className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </label>
              <label className="flex flex-col text-sm font-medium text-zinc-700">
                Transaction Cost (% per side)
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.01}
                  value={Number((strategyParams.transactionCost * 100).toFixed(3))}
                  onChange={(event) =>
                    setStrategyParams((prev) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) {
                        return {
                          ...prev,
                          transactionCost:
                            Math.min(Math.max(value, 0), 1) / 100,
                        };
                      }
                      return prev;
                    })
                  }
                  className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </label>
              <label className="flex flex-col text-sm font-medium text-zinc-700">
                Starting Capital (USD)
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={strategyParams.capital}
                  onChange={(event) =>
                    setStrategyParams((prev) => ({
                      ...prev,
                      capital: Number(event.target.value) || prev.capital,
                    }))
                  }
                  className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </label>
            </div>
          </div>
          <div className="flex flex-col gap-6">
            <h2 className="text-lg font-medium text-zinc-800">Price Series</h2>
            <div className="flex gap-3 text-sm font-medium text-zinc-600">
              <button
                type="button"
                onClick={() => setSeriesMode("sample")}
                className={`rounded-full px-4 py-2 transition ${
                  seriesMode === "sample"
                    ? "bg-emerald-600 text-white shadow"
                    : "bg-zinc-200 text-zinc-700"
                }`}
              >
                Sample Data
              </button>
              <button
                type="button"
                onClick={() => setSeriesMode("synthetic")}
                className={`rounded-full px-4 py-2 transition ${
                  seriesMode === "synthetic"
                    ? "bg-emerald-600 text-white shadow"
                    : "bg-zinc-200 text-zinc-700"
                }`}
              >
                Synthetic OU
              </button>
            </div>
            {seriesMode === "synthetic" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="flex flex-col text-sm font-medium text-zinc-700">
                  Seed
                  <input
                    type="number"
                    value={seriesParams.seed}
                    onChange={(event) =>
                      setSeriesParams((prev) => ({
                        ...prev,
                        seed: Math.max(
                          1,
                          Math.floor(Number(event.target.value) || prev.seed),
                        ),
                      }))
                    }
                    className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                </label>
                <label className="flex flex-col text-sm font-medium text-zinc-700">
                  Length (days)
                  <input
                    type="number"
                    min={100}
                    max={1000}
                    value={seriesParams.length}
                    onChange={(event) =>
                      setSeriesParams((prev) => ({
                        ...prev,
                        length: Math.min(
                          Math.max(Math.floor(Number(event.target.value) || prev.length), 50),
                          1260,
                        ),
                      }))
                    }
                    className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                </label>
                <label className="flex flex-col text-sm font-medium text-zinc-700">
                  Reversion Strength (theta)
                  <input
                    type="number"
                    min={0.5}
                    max={5}
                    step={0.1}
                    value={seriesParams.theta}
                    onChange={(event) =>
                      setSeriesParams((prev) => ({
                        ...prev,
                        theta: Math.min(
                          Math.max(Number(event.target.value) || prev.theta, 0.1),
                          10,
                        ),
                      }))
                    }
                    className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                </label>
                <label className="flex flex-col text-sm font-medium text-zinc-700">
                  Long Run Mean (mu)
                  <input
                    type="number"
                    min={0.95}
                    max={1.1}
                    step={0.001}
                    value={seriesParams.mu}
                    onChange={(event) =>
                      setSeriesParams((prev) => ({
                        ...prev,
                        mu: Math.min(
                          Math.max(Number(event.target.value) || prev.mu, 0.5),
                          2,
                        ),
                      }))
                    }
                    className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                </label>
                <label className="flex flex-col text-sm font-medium text-zinc-700">
                  Volatility (sigma)
                  <input
                    type="number"
                    min={0.05}
                    max={0.5}
                    step={0.01}
                    value={seriesParams.sigma}
                    onChange={(event) =>
                      setSeriesParams((prev) => ({
                        ...prev,
                        sigma: Math.min(
                          Math.max(Number(event.target.value) || prev.sigma, 0.01),
                          1,
                        ),
                      }))
                    }
                    className="mt-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() =>
                      setSeriesParams((prev) => ({
                        ...prev,
                        seed: Math.max(1, Math.floor(Math.random() * 10_000)),
                      }))
                    }
                    className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-300"
                  >
                    Randomize Seed
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            Total Return
          </p>
          <p className="mt-3 text-3xl font-semibold text-emerald-600">
            {percentFormatter.format(simulation.totalReturnPct)}%
          </p>
          <p className="mt-2 text-xs text-zinc-500">
            Final equity {currencyFormatter.format(simulation.finalCapital)}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            CAGR / Sharpe
          </p>
          <p className="mt-3 text-3xl font-semibold text-zinc-900">
            {percentFormatter.format(simulation.cagrPct)}% / {
              numberFormatter.format(simulation.sharpe)
            }
          </p>
          <p className="mt-2 text-xs text-zinc-500">
            Max drawdown {percentFormatter.format(simulation.maxDrawdownPct)}%
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            Win Rate / Profit Factor
          </p>
          <p className="mt-3 text-3xl font-semibold text-zinc-900">
            {winRateDisplay} / {profitFactorDisplay}
          </p>
          <p className="mt-2 text-xs text-zinc-500">
            Avg win {percentFormatter.format(simulation.avgWinningTradePct)}% ·
            Avg loss {percentFormatter.format(simulation.avgLosingTradePct)}%
          </p>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h3 className="mb-4 text-lg font-semibold text-zinc-900">
            Price vs Equity Curve
          </h3>
          <div className="h-80 w-full">
            {hasMounted ? (
              <ResponsiveContainer minWidth={0} minHeight={0}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                  <XAxis dataKey="index" tick={{ fontSize: 12 }} />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 12 }}
                    stroke="#18181b"
                    width={60}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 12 }}
                    stroke="#047857"
                    width={60}
                  />
                  <Tooltip formatter={equityTooltipFormatter} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="Price"
                    yAxisId="left"
                    stroke="#18181b"
                    dot={false}
                    strokeWidth={1.6}
                  />
                  <Line
                    type="monotone"
                    dataKey="Mean"
                    yAxisId="left"
                    stroke="#a855f7"
                    dot={false}
                    strokeDasharray="5 5"
                  />
                  <Line
                    type="monotone"
                    dataKey="Equity"
                    yAxisId="right"
                    stroke="#047857"
                    dot={false}
                    strokeWidth={1.8}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50 text-sm text-zinc-400">
                Booting charts...
              </div>
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h3 className="mb-4 text-lg font-semibold text-zinc-900">
            Z-Score Monitor
          </h3>
          <div className="h-80 w-full">
            {hasMounted ? (
              <ResponsiveContainer minWidth={0} minHeight={0}>
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                  <XAxis dataKey="index" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={60} />
                  <Tooltip formatter={zScoreTooltipFormatter} />
                  <ReferenceLine y={0} stroke="#1f2937" strokeDasharray="4 4" />
                  <ReferenceLine y={strategyParams.entryZ} stroke="#dc2626" strokeDasharray="2 6" />
                  <ReferenceLine y={-strategyParams.entryZ} stroke="#16a34a" strokeDasharray="2 6" />
                  <ReferenceLine y={strategyParams.exitZ} stroke="#d97706" strokeDasharray="1 8" />
                  <ReferenceLine y={-strategyParams.exitZ} stroke="#d97706" strokeDasharray="1 8" />
                  <Area
                    type="monotone"
                    dataKey="Z-Score"
                    stroke="#2563eb"
                    fill="#93c5fd"
                    fillOpacity={0.35}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50 text-sm text-zinc-400">
                Booting charts...
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-zinc-900">Trade Log</h3>
          <span className="text-sm text-zinc-500">
            {simulation.trades.length} trades
          </span>
        </div>
        <div className="overflow-hidden rounded-xl border border-zinc-100">
          <table className="min-w-full divide-y divide-zinc-200 text-sm">
            <thead className="bg-zinc-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-zinc-700">
                  Entry #
                </th>
                <th className="px-4 py-3 text-left font-semibold text-zinc-700">
                  Entry Price ($)
                </th>
                <th className="px-4 py-3 text-left font-semibold text-zinc-700">
                  Exit #
                </th>
                <th className="px-4 py-3 text-left font-semibold text-zinc-700">
                  Exit Price ($)
                </th>
                <th className="px-4 py-3 text-left font-semibold text-zinc-700">
                  Side
                </th>
                <th className="px-4 py-3 text-left font-semibold text-zinc-700">
                  P&amp;L ($)
                </th>
                <th className="px-4 py-3 text-left font-semibold text-zinc-700">
                  Return (%)
                </th>
                <th className="px-4 py-3 text-left font-semibold text-zinc-700">
                  Bars Held
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {simulation.trades.map((trade) => (
                <tr key={`${trade.entryIndex}-${trade.exitIndex}`} className="hover:bg-zinc-50">
                  <td className="px-4 py-3 text-zinc-600">{trade.entryIndex}</td>
                  <td className="px-4 py-3 text-zinc-600">
                    {numberFormatter.format(trade.entryPrice)}
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{trade.exitIndex}</td>
                  <td className="px-4 py-3 text-zinc-600">
                    {numberFormatter.format(trade.exitPrice)}
                  </td>
                  <td className="px-4 py-3 font-medium text-zinc-700">
                    {trade.side === "long" ? "Long" : "Short"}
                  </td>
                  <td
                    className={`px-4 py-3 font-medium ${
                      trade.pnl >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {currencyFormatter.format(trade.pnl)}
                  </td>
                  <td
                    className={`px-4 py-3 font-medium ${
                      trade.returnPct >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {percentFormatter.format(trade.returnPct * 100)}%
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{trade.barsHeld}</td>
                </tr>
              ))}
              {simulation.trades.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-6 text-center text-sm text-zinc-500"
                  >
                    No trades generated with the current configuration. Try
                    tightening the entry threshold or increasing the lookback
                    window.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
