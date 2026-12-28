# Metriquee Node.js sample

A small Express app instrumented with [`@metriquee/node`](https://github.com/metriquee/metriquee-node), used to
exercise the whole platform end to end: SDK → ingest API → RabbitMQ → worker → Mongo/Elasticsearch → query API →
dashboard. The .NET counterpart is [metriquee-sample](https://github.com/metriquee/metriquee-sample).

The SDK is **not** taken from npm. It is built from the sibling `../metriquee-node` checkout, so the sample always runs
your current SDK code. That is why `@metriquee/node` is missing from `package.json`.

```
Metriquee/                  (main folder)
├── metriquee-node/         SDK source
├── metriquee-self-hosted/  platform (docker compose stack + dashboard)
└── metriquee-sample-node/  this repo
```

## What it does

`src/instrument.js` starts the SDK before anything else is loaded (`node --import`), `src/app.js` is the app.

| Endpoint                               | Purpose                                                                                                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET/POST/DELETE /api/orders[/{id}]`   | Normal CRUD traffic, 201/204/400/404                                                                                                                                |
| `POST /api/auth/login`                 | Body masking: `password` and `cardNumber` must show as `***`; a wrong password (anything but `letmein`) logs a warning with pino                                    |
| `GET /api/demo/slow?ms=`               | Latency (p95/p99)                                                                                                                                                   |
| `GET /api/demo/error`, `/nested-error` | Errors thrown in a handler (the second with a `cause`)                                                                                                              |
| `GET /api/demo/random`                 | Mixed 200/400/503/error                                                                                                                                             |
| `GET /api/demo/big`                    | 20 KB response, body truncation                                                                                                                                     |
| `POST /api/demo/checkout`              | User and `tenant` tag on the request; an amount over 1000 sends a handled error (`captureException`) and answers 422. Also an own OpenTelemetry span, `charge card` |
| `GET /api/demo/chain`                  | Distributed tracing: two `fetch` calls back into the app; the trace page shows the request, both client spans and the server spans they caused as one waterfall     |

Two health checks (`order-store`, `flaky-dependency`) report Healthy/Degraded/Unhealthy.

## Run in Docker

1. Start the platform: `cd ../metriquee-self-hosted/infrastructure; ./dev-env.ps1; docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`
   (`dev-env.ps1` writes a `.env` with random passwords once; the stack has no default passwords).
2. Open http://localhost:8380, create the operator account, **Register app**, copy the API key.
3. Start the sample on the stack network:

   ```powershell
   Set-Content .env "METRIQUEE_API_KEY=<key from the dashboard>"   # .env is git-ignored
   docker compose up -d --build
   ```

4. Generate traffic: `node traffic.js` (20 rounds against http://localhost:5081; `node traffic.js 5 http://host:port`
   for something else), then watch the dashboard.
5. Alerts: add a webhook channel with URL `http://metriquee-sample-node:8080/webhooks/alerts`; received payloads are
   listed at http://localhost:5081/webhooks/alerts.

The platform's end-to-end test (`metriquee-self-hosted/tests/e2e/run.mjs`) runs this sample against a throwaway stack;
it sets `METRIQUEE_NETWORK` to that stack's network (default `metriquee-platform_metriquee-net`).

## Run locally

Needs Node.js 22.18 or newer (building the SDK asks for more than the 22.15 the SDK itself needs).

```powershell
npm install
npm run sdk      # build ../metriquee-node and install it here; again after every SDK change or npm install
Set-Content .env "METRIQUEE_CONNECTION_STRING=http://<key>@localhost:8380/ingest"
npm start        # http://localhost:5081
```

Without a connection string the app runs and sends nothing.

## License

[Apache-2.0](LICENSE)
