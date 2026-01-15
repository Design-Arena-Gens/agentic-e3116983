import { gaussianRandom } from "./random";

export interface PriceSeriesParams {
  seed: number;
  length: number;
  theta: number;
  mu: number;
  sigma: number;
  dt?: number;
}

export interface MeanReversionParams {
  lookback: number;
  entryZ: number;
  exitZ: number;
  transactionCost: number; // in percent (e.g. 0.0005 for 5 bps)
  stopLossPct: number; // e.g. 0.02 for 2%
  takeProfitPct: number; // e.g. 0.04 for 4%
  capital: number;
  positionSize: number; // fraction of capital to deploy per trade
}

export interface Trade {
  entryIndex: number;
  exitIndex: number;
  entryPrice: number;
  exitPrice: number;
  side: "long" | "short";
  pnl: number;
  returnPct: number;
  barsHeld: number;
}

export interface SimulationStats {
  totalReturnPct: number;
  cagrPct: number;
  sharpe: number;
  maxDrawdownPct: number;
  trades: Trade[];
  winRatePct: number;
  avgWinningTradePct: number;
  avgLosingTradePct: number;
  profitFactor: number;
  finalCapital: number;
  equity: number[];
  zScores: number[];
  rollingMean: number[];
  rollingStd: number[];
}

export function generateMeanRevertingSeries({
  seed,
  length,
  theta,
  mu,
  sigma,
  dt = 1 / 252,
}: PriceSeriesParams): number[] {
  const randn = gaussianRandom(seed);
  const prices: number[] = new Array(length);
  let x = mu;
  for (let i = 0; i < length; i++) {
    const shock = randn();
    x += theta * (mu - x) * dt + sigma * Math.sqrt(dt) * shock;
    prices[i] = Math.max(1, x * 100 + 100); // shift to a realistic price level
  }
  return prices;
}

export function simulateMeanReversion(
  prices: number[],
  params: MeanReversionParams,
): SimulationStats {
  const {
    lookback,
    entryZ,
    exitZ,
    transactionCost,
    stopLossPct,
    takeProfitPct,
    capital: initialCapital,
    positionSize,
  } = params;

  let capital = initialCapital;
  let position: -1 | 0 | 1 = 0;
  let entryPrice = 0;
  let quantity = 0;
  let entryIndex = -1;

  const rollingMean: number[] = [];
  const rollingStd: number[] = [];
  const zScores: number[] = [];
  const equity: number[] = [];
  const trades: Trade[] = [];

  const priceWindow: number[] = [];

  const returns: number[] = [];

  for (let i = 0; i < prices.length; i++) {
    const price = prices[i];
    priceWindow.push(price);
    if (priceWindow.length > lookback) {
      priceWindow.shift();
    }

    if (priceWindow.length === lookback) {
      const mean = priceWindow.reduce((sum, p) => sum + p, 0) / lookback;
      const variance =
        priceWindow.reduce((sum, p) => sum + (p - mean) ** 2, 0) / lookback;
      const std = Math.sqrt(Math.max(variance, 1e-8));
      rollingMean.push(mean);
      rollingStd.push(std);
      zScores.push((price - mean) / std);
    } else {
      rollingMean.push(NaN);
      rollingStd.push(NaN);
      zScores.push(NaN);
    }

    if (position !== 0 && priceWindow.length === lookback) {
      const openPnl =
        position * quantity * (price - entryPrice);
      equity.push(capital + openPnl);
    } else {
      equity.push(capital);
    }

    if (position !== 0) {
      const stopTriggered =
        position === 1
          ? price <= entryPrice * (1 - stopLossPct)
          : price >= entryPrice * (1 + stopLossPct);
      const takeProfitTriggered =
        position === 1
          ? price >= entryPrice * (1 + takeProfitPct)
          : price <= entryPrice * (1 - takeProfitPct);

      const z = zScores[i];
      const meanRevertExit =
        position === 1 ? z >= -exitZ : z <= exitZ;

      if (
        priceWindow.length === lookback &&
        (stopTriggered || takeProfitTriggered || meanRevertExit)
      ) {
        const tradeNotional = entryPrice * quantity;
        const pnl = position * quantity * (price - entryPrice);
        capital += pnl;
        capital -= tradeNotional * transactionCost;
        trades.push({
          entryIndex,
          exitIndex: i,
          entryPrice,
          exitPrice: price,
          side: position === 1 ? "long" : "short",
          pnl,
          returnPct: pnl / tradeNotional,
          barsHeld: i - entryIndex,
        });
        position = 0;
        quantity = 0;
        entryPrice = 0;
        entryIndex = -1;
        equity[i] = capital;
      }
    }

    const z = zScores[i];
    if (
      position === 0 &&
      priceWindow.length === lookback &&
      Number.isFinite(z)
    ) {
      if (z <= -entryZ) {
        const tradeNotional = capital * positionSize;
        if (tradeNotional > 0) {
          quantity = tradeNotional / price;
          capital -= tradeNotional * transactionCost;
          position = 1;
          entryPrice = price;
          entryIndex = i;
        }
      } else if (z >= entryZ) {
        const tradeNotional = capital * positionSize;
        if (tradeNotional > 0) {
          quantity = tradeNotional / price;
          capital -= tradeNotional * transactionCost;
          position = -1;
          entryPrice = price;
          entryIndex = i;
        }
      }
    }

    if (i > 0) {
      const prevEquity = equity[i - 1];
      const currentEquity = equity[i];
      const ret = prevEquity > 0 ? currentEquity / prevEquity - 1 : 0;
      returns.push(ret);
    } else {
      returns.push(0);
    }
  }

  // Force exit at end of series if a position remains open
  const lastIndex = prices.length - 1;
  if (position !== 0 && lastIndex >= 0) {
    const price = prices[lastIndex];
    const tradeNotional = entryPrice * quantity;
    const pnl = position * quantity * (price - entryPrice);
    capital += pnl;
    capital -= tradeNotional * transactionCost;
    trades.push({
      entryIndex,
      exitIndex: lastIndex,
      entryPrice,
      exitPrice: price,
      side: position === 1 ? "long" : "short",
      pnl,
      returnPct: pnl / tradeNotional,
      barsHeld: lastIndex - entryIndex,
    });
    position = 0;
    equity[lastIndex] = capital;
    if (lastIndex > 0) {
      const prevEquity = equity[lastIndex - 1];
      returns[lastIndex] =
        prevEquity > 0 ? equity[lastIndex] / prevEquity - 1 : 0;
    }
  }

  const totalReturnPct = ((capital - initialCapital) / initialCapital) * 100;

  const dailyReturns = returns
    .slice(1)
    .filter((r) => Number.isFinite(r));
  const avgDaily =
    dailyReturns.reduce((sum, r) => sum + r, 0) /
    Math.max(dailyReturns.length, 1);
  const variance =
    dailyReturns.reduce((sum, r) => sum + (r - avgDaily) ** 2, 0) /
    Math.max(dailyReturns.length, 1);
  const volatility = Math.sqrt(variance);
  const sharpe = volatility > 0 ? (avgDaily / volatility) * Math.sqrt(252) : 0;

  const years = prices.length / 252;
  const cagrPct =
    years > 0
      ? ((capital / initialCapital) ** (1 / years) - 1) * 100
      : totalReturnPct;

  let peak = equity[0] ?? initialCapital;
  let maxDrawdown = 0;
  for (const value of equity) {
    if (value > peak) {
      peak = value;
    }
    const drawdown = peak > 0 ? (value - peak) / peak : 0;
    if (drawdown < maxDrawdown) {
      maxDrawdown = drawdown;
    }
  }
  const maxDrawdownPct = Math.abs(maxDrawdown) * 100;

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const winRatePct = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
  const avgWinningTradePct =
    wins.length > 0
      ? (wins.reduce((sum, t) => sum + t.returnPct, 0) / wins.length) * 100
      : 0;
  const avgLosingTradePct =
    losses.length > 0
      ? (losses.reduce((sum, t) => sum + t.returnPct, 0) / losses.length) * 100
      : 0;
  const grossProfit = wins.reduce((sum, t) => sum + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((sum, t) => sum + t.pnl, 0));
  const profitFactor =
    grossLoss > 0
      ? grossProfit / grossLoss
      : wins.length > 0
        ? Number.POSITIVE_INFINITY
        : 0;

  return {
    totalReturnPct,
    cagrPct,
    sharpe,
    maxDrawdownPct,
    trades,
    winRatePct,
    avgWinningTradePct,
    avgLosingTradePct,
    profitFactor,
    finalCapital: capital,
    equity,
    zScores,
    rollingMean,
    rollingStd,
  };
}
