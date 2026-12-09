# Market News Trader

Market News Trader is an independent local-news analysis dashboard with rule-based recommendations and paper-trading simulation. It has no broker connection and does not place real orders.

## Setup

The app uses a local SQLite database; no database server is required. From the repository root, copy the backend environment example:

```bash
cp -n apps/market-news-trader/market-news-trader-backend/.local.env.example apps/market-news-trader/market-news-trader-backend/.local.env
```

Start Ollama and install a model, for example with `ollama pull <model-name>`. Set `OLLAMA_MODEL` in the backend `.local.env` to that installed model name. The default Ollama URL is `http://localhost:11434`.

To retrieve market quotes and validate signal tickers, put your Finnhub key in `apps/market-news-trader/market-news-trader-backend/.env.local` as `FINNHUB_API_KEY=...`. This file is ignored by Git. Without the key, news summaries and analyses still work, but signals cannot be checked against Finnhub's symbol directory, recommendations are withheld, and quote-dependent paper trades are unavailable. Finnhub's symbol search is cached locally for six hours; only exact symbol matches may proceed to recommendation generation or paper-trade execution.

Finnhub quote and symbol-search calls share an in-memory limiter: requests are evenly paced at no more than 55 per minute. A `429` pauses all Finnhub calls using the response's `Retry-After` value, or a bounded exponential cooldown if that header is missing. A rate-limited watchlist refresh stops the remaining batch; the limiter resets when the backend process restarts and is local to this single app instance.

To manually verify whether Finnhub returns a recent quote for `SSNLF`, run this integration test from the repository root:

```bash
yarn nx run market-news-trader-backend:test-finnhub-ssnlf
```

It loads the key from the backend `.env.local`, makes a live Finnhub request, and only prints the returned quote. The test uses an in-memory persistence mock, so it does not modify the SQLite database. It is excluded from normal test execution; failures such as an unavailable or stale quote indicate that Finnhub did not provide a usable recent quote for this symbol.

The SQLite database is created at `libs/market-news-trader/persistence/market-news-trader.db` by default.

After updating the app, apply pending schema migrations before starting the backend:

```bash
yarn nx run market-news-trader-persistence:prisma-deploy
```

## Configuration

Backend settings are read from `apps/market-news-trader/market-news-trader-backend/.local.env`. Defaults and accepted ranges are:

| Variable                                 | Default                        | Description                                                                                                             |
| ---------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `MARKET_NEWS_TRADER_DATABASE_URL`        | `file:./market-news-trader.db` | SQLite database URL.                                                                                                    |
| `OLLAMA_BASE_URL`                        | `http://localhost:11434`       | Local Ollama server URL.                                                                                                |
| `OLLAMA_MODEL`                           | —                              | Installed Ollama model to use; required for analysis.                                                                   |
| `PAPER_STARTING_CASH`                    | `10000`                        | Virtual starting balance in USD. Must be positive.                                                                      |
| `PAPER_ORDER_PERCENT`                    | `5`                            | Percentage of available cash used for each simulated buy (`0.01`–`100`).                                                |
| `PAPER_MAX_POSITION_PERCENT`             | `20`                           | Maximum current market value per ticker as a percentage of starting capital (`0.01`–`100`).                             |
| `MIN_RECOMMENDATION_CONFIDENCE`          | `0.75`                         | Minimum signal confidence for a recommendation (`0`–`1`).                                                               |
| `EVENT_CORROBORATION_HOURS`              | `24`                           | How long an event waits for an independent publisher (`1`–`168` hours).                                                 |
| `EVENT_MATCH_CONFIDENCE`                 | `0.85`                         | Minimum Ollama confidence to attach an article to an existing event (`0`–`1`).                                          |
| `EVENT_MATCH_LOOKBACK_DAYS`              | `7`                            | How far back to compare events for the same ticker (`1`–`30` days).                                                     |
| `INGESTION_INTERVAL_MINUTES`             | `10`                           | Feed ingestion interval in minutes (`1`–`60`).                                                                          |
| `PORT`                                   | `3105`                         | Backend port.                                                                                                           |
| `MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED` | `false`                        | Set to `true` locally to also write JSON Lines logs to `tmp/market-news-trader.log`; always disabled in Docker Compose. |
| `FINNHUB_API_KEY`                        | —                              | Optional quote API key; keep it in the ignored `.env.local` file, not `.local.env`.                                     |
| `MARKET_NEWS_TRADER_ADMIN_PASSWORD`      | —                              | Optional local Basic Auth password (at least 12 characters); container deployment requires it. Username is `admin`.     |

## Run

From the repository root, start the backend and dashboard in separate terminals:

```bash
yarn nx serve market-news-trader-backend
yarn nx serve market-news-trader-web
```

- Dashboard: <http://127.0.0.1:4210>
- Backend API and Swagger UI: <http://127.0.0.1:3105/api>

## Container deployment

The `market-news-trader-app` Nx project packages the production web build and backend into one image. The backend serves the dashboard at `/` and keeps the API and Swagger UI under `/api`; SQLite migrations run automatically on container startup and its database is stored in a persistent Docker volume. Compose publishes the app only on the configured LAN address and does not use Traefik or HTTPS.

For GitLab deployment, define `MARKET_NEWS_TRADER_BIND_ADDRESS` as the server's LAN IPv4 address (`192.168.178.84`), `MARKET_NEWS_TRADER_OLLAMA_HOST` as the remote Ollama URL reachable from the container, `MARKET_NEWS_TRADER_OLLAMA_MODEL`, `MARKET_NEWS_TRADER_FINNHUB_API_KEY`, and `MARKET_NEWS_TRADER_ADMIN_PASSWORD`. Mark the Finnhub key and admin password as masked and protected. Compose maps the Ollama variables to the backend's `OLLAMA_BASE_URL` and `OLLAMA_MODEL` settings; the password is used as the Basic Auth credential for the fixed username `admin`.

For a manual deployment, export the same variables before building and deploying. Keep the Finnhub key and admin password out of the repository:

```bash
export DOCKER_IMAGE_NAME=market-news-trader-app
export MARKET_NEWS_TRADER_BIND_ADDRESS=192.168.178.84
export MARKET_NEWS_TRADER_OLLAMA_HOST='http://<ollama-lan-address>:11434'
export MARKET_NEWS_TRADER_OLLAMA_MODEL='your-installed-model-name'
export MARKET_NEWS_TRADER_FINNHUB_API_KEY='your-api-key'
export MARKET_NEWS_TRADER_ADMIN_PASSWORD='choose-a-strong-password'
yarn nx package market-news-trader-app
yarn nx deploy market-news-trader-app
```

Open `http://192.168.178.84:3105` from a device on your LAN and sign in as `admin`. `/api/health` is left unauthenticated for the container health check; the dashboard, API, and Swagger UI require Basic Auth. Basic Auth over plain HTTP does not encrypt credentials, so use it only on a trusted LAN, do not configure router port forwarding, and restrict port `3105` to trusted LAN clients in the host firewall where applicable. Keep the server's LAN address reserved so it does not change.

## Use

1. Add RSS feed sources and US ticker symbols to the dashboard.
2. The backend runs an ingestion cycle immediately on startup and then at the configured interval. Use **News jetzt abrufen** to trigger one manually. Every cycle sends a short Ollama chat ping with thinking disabled; logs include elapsed time and, when provided, generated-token and inference-time metrics. If it fails, the cycle logs diagnostic details and skips article analysis while continuing feed ingestion.
3. The dashboard retrieves prices for enabled watchlist tickers and refreshes them about every five minutes. The backend also checks prices during ingestion cycles.
4. A recommendation requires a watched ticker, a non-neutral signal, and confidence at or above `MIN_RECOMMENDATION_CONFIDENCE`. Ollama compares qualifying reports with events for that ticker from the last seven days. The same event is traded at most once: two different publisher domains confirming the same direction trigger one simulated trade; multiple feeds from the same domain do not count as independent sources. A report that is still unconfirmed after `EVENT_CORROBORATION_HOURS` is eligible as a single-source signal. Conflicting directions mark the event as blocked and do not trigger another trade. Uncertain event matches are left unprocessed rather than treated as a new event.
5. The event status and source links appear under **Signal-Abgleich**. Events waiting for confirmation are finalized during the next ingestion/paper-trade cycle after their deadline. Each simulated buy uses up to 5% of available cash by default, but never exceeds the remaining per-ticker allocation: by default, the current market value of a position is capped at 20% of the portfolio's initial capital. Configure `PAPER_ORDER_PERCENT` and `PAPER_MAX_POSITION_PERCENT` to change these limits. A qualifying sell closes the existing position for that ticker.
6. If you add a ticker after its article has already been analyzed, use **Ältere Signale prüfen**. This checks completed historical analyses against the current watchlist and threshold; it does not rerun the news analysis or place real orders. It can also retry a signal whose event match was previously uncertain.
7. **Portfolio-Zeitverlauf** plots the saved total portfolio value; each position, including closed ones, shows its P/L history and realized, unrealized, and combined gain/loss since purchase in currency and percent. Portfolio P/L is total value minus starting capital, with the percentage measured against starting capital. Position percentages use the cost basis of sold shares for realized P/L, the current cost basis for unrealized P/L, and total purchase cost for combined P/L. Snapshots are collected after trades and quote-refresh cycles, so the graph starts with the first recorded snapshot after the schema migration. If any open position lacks a recent quote, that cycle is omitted rather than plotting an estimated value.

Backend and HTTP request logs are always printed to the terminal. File logging is off by default; to enable JSON Lines output locally, set `MARKET_NEWS_TRADER_FILE_LOGGER_ENABLED=true` in the backend `.local.env`. Docker Compose explicitly disables file logging.
