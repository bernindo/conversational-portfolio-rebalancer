# Conversational Portfolio Rebalancer

An interactive, deterministic recruiter demo of a wealth-management rebalancing workflow. A natural-language mandate is parsed into explicit constraints; transparent portfolio math then produces trades, pre/post analytics, tax-lot estimates, compliance checks and execution notes.

## Run locally

```bash
python3 -m http.server 4173
```

Open `http://127.0.0.1:4173`.

No API key, package install or build step is required.

## What to try

- `Reduce Technology to at most 25%, keep portfolio beta at or below 0.95, cap every position at 8%, limit turnover to 12%, minimize realized gains, and do not sell NVDA.`
- `Cap every position at 7%, increase Quality exposure, and keep turnover below 10%.`
- An intentionally conflicting case: `Keep beta below 0.70, do not sell NVDA, and limit turnover to 2%.`

Use **View input data** to inspect or replace the portfolio and market-data JSON. Use **Export JSON** to download the complete proposal.

## Data and model boundary

- Prices: dated market-data snapshot for 27 November 2026.
- Portfolio holdings and tax lots: synthetic.
- Betas, expected returns, volatility, factor scores and correlations: illustrative model inputs.
- The app does not route orders and is not investment advice.

## Resume bullet

> Designed and built a conversational portfolio rebalancing assistant integrating dated market data with a deterministic constraint engine; generates explainable trade lists, tax-lot estimates, execution notes and pre-trade risk analytics for a 25-position portfolio.
