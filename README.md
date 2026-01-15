# Mean Reversion Strategy Workbench

This project delivers a fully client-side Next.js (App Router) dashboard for designing, simulating, and analysing a mean reversion trading strategy. It lets you tweak all core model parameters, generate synthetic Ornstein–Uhlenbeck price paths, or replay a sample mean-reverting series, while monitoring performance metrics, risk profile, and the full trade blotter in real time.

## Key Features

- Interactive strategy controls: lookback horizon, z-score entry/exit bands, stop loss / take profit thresholds, transaction costs, and capital deployment.
- Synthetic market generator: configurable OU process (seed, length, reversion strength, long-run mean, volatility) for stress testing.
- Rich analytics: total return, CAGR, Sharpe, drawdown, hit rate, average wins/losses, and profit factor with Infinity handling.
- Visual insights: dual-axis price vs. equity curve and z-score monitor with threshold overlays, rendered client-side via Recharts.
- Detailed trade log: entry/exit bars, prices, signed side, realised P&L, percent return, and holding period.

## Local Development

```bash
npm install
npm run dev
```

The development server runs at [http://localhost:3000](http://localhost:3000). Hot reloading is enabled by default.

## Production Build

```bash
npm run build
npm run start
```

`npm run build` performs full type-checking and creates an optimised production bundle. `npm run start` launches the production server.

## Deployment

The app is pre-configured for Vercel deployment. A successful production deployment is live at:

```
https://agentic-e3116983.vercel.app
```

To redeploy manually, run:

```bash
vercel deploy --prod --yes --token $VERCEL_TOKEN
```

## Project Structure

```
src/
├─ app/
│  ├─ layout.tsx              # Root layout + metadata
│  └─ page.tsx                # Entry point rendering the dashboard
├─ components/
│  └─ MeanReversionDashboard.tsx  # Main client component + UI
├─ data/
│  └─ samplePriceSeries.ts    # Deterministic sample mean-reverting series
└─ lib/
   ├─ meanReversion.ts        # Simulation engine + OU generator
   └─ random.ts               # Deterministic RNG utilities
```

Feel free to extend the simulator with additional datasets, order routing rules, or persistent storage as next steps.
