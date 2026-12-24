# Cloud Spend Planning Desk

Interactive dashboard for estimating cloud infrastructure costs. No signup, no build step — just open the HTML.

## Quick Start

- Open: just open `index.html` in a browser (zero build step)
- Dev server: `pnpm dev` or `node server/index.js`
- Deploy: Vercel (connected to `infrastructure-cost-visualizer.vercel.app`)

## Project Structure

```
├── index.html       # Main dashboard markup and script tags
├── app.js           # DOM wiring and worksheet state
├── calc.js          # Cost math, FX rates, inference formulas
├── charts.js        # Canvas charts
├── compare.js       # Share links and scenario comparison
├── csv.js           # CSV import and export
├── format.js        # Display formatting
├── inference.js     # Inference panel
├── normalize.js     # Ledger row rules
├── scenarios.js     # Save and load against the backend
├── shareState.js    # Share-link encoding
├── server/          # Optional Express backend
├── tests/           # Vitest tests
├── docs/images/     # README screenshot
├── eslint.config.js # ESLint config
├── package.json     # Node deps and scripts
└── mise.toml        # Pinned Node version
```

## Key Notes

- Pure client-side HTML/JS — works by just opening the file
- Optional Node backend in `server/`
- The backend writes `data/scenarios.json`, which is gitignored
- Deployed on Vercel
