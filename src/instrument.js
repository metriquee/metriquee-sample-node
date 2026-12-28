// Loaded before the app (node --import ./src/instrument.js src/app.js), so that the SDK sees every module load.
import { init } from "@metriquee/node";

init({
  connectionString: process.env.METRIQUEE_CONNECTION_STRING,
  // Bodies are off by default. The password and cardNumber in them are masked by the default rules.
  http: { captureRequestBody: true, captureResponseBody: true, maxBodyBytes: 4096 },
  // Shorter than the defaults, so that the dashboard fills quickly.
  metrics: { intervalSeconds: 10 },
  health: { intervalSeconds: 15 },
  batch: { flushIntervalSeconds: 3 },
});
