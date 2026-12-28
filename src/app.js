import { setTimeout as delay } from "node:timers/promises";
import { captureException, setTag, setUser } from "@metriquee/node";
import { metriquee, metriqueeErrorHandler } from "@metriquee/node/express";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import express from "express";
import pino from "pino";
import "./health.js";
import { addOrder, allOrders, getOrder, removeOrder } from "./orders.js";

const port = Number(process.env.PORT ?? 5081);
const log = pino({ name: "sample" }); // the category of its logs in the dashboard
const tracer = trace.getTracer("sample-checkout");

class PaymentDeclinedError extends Error {
  name = "PaymentDeclinedError";
}
class TimeoutError extends Error {
  name = "TimeoutError";
}

const app = express();
app.use(metriquee()); // before everything else
app.use(express.json({ type: ["application/json", "application/*+json"] }));

app.get("/", (req, res) => {
  res.json({
    name: "Metriquee Node.js sample",
    endpoints: [
      "/api/orders",
      "/api/auth/login",
      "/api/demo/slow",
      "/api/demo/error",
      "/api/demo/nested-error",
      "/api/demo/random",
      "/api/demo/big",
      "/api/demo/checkout",
      "/api/demo/chain",
    ],
  });
});

// ---- Orders: normal traffic, 200/201/204/400/404

app.get("/api/orders", (req, res) => {
  res.json(allOrders());
});

app.get("/api/orders/:id", (req, res) => {
  const order = getOrder(Number(req.params.id));
  if (!order) return res.status(404).json({ error: `Order ${req.params.id} not found` });
  res.json(order);
});

app.post("/api/orders", (req, res) => {
  const { customer, amount } = req.body ?? {};
  if (typeof customer !== "string" || !customer.trim() || !(amount > 0)) {
    return res.status(400).json({ error: "customer is required and amount must be positive" });
  }
  const order = addOrder(customer, amount);
  log.info({ orderId: order.id, amount }, "Order created");
  res.status(201).location(`/api/orders/${order.id}`).json(order);
});

app.delete("/api/orders/:id", (req, res) => {
  res.sendStatus(removeOrder(Number(req.params.id)) ? 204 : 404);
});

// ---- Masking: "password" here and "cardNumber" of an order must arrive at the platform as ***

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body ?? {};
  if (password !== "letmein") {
    log.warn({ email }, "Login failed");
    return res.sendStatus(401);
  }
  res.json({ token: "sample-token", user: email });
});

// ---- Failures and latency

app.get("/api/demo/slow", async (req, res) => {
  const asked = Number(req.query.ms ?? 300 + Math.random() * 1200);
  const delayedMs = Math.min(Math.max(Math.round(asked) || 0, 0), 10_000);
  await delay(delayedMs);
  res.json({ delayedMs });
});

app.get("/api/demo/error", () => {
  throw new Error("Sample failure: payment gateway timeout");
});

app.get("/api/demo/nested-error", () => {
  try {
    JSON.parse("not json");
  } catch (cause) {
    throw new Error("Order import failed", { cause });
  }
});

app.get("/api/demo/random", (req, res) => {
  const roll = Math.floor(Math.random() * 10);
  if (roll === 0) throw new TimeoutError("Random downstream timeout");
  if (roll <= 2) return res.sendStatus(503);
  if (roll === 3) return res.status(400).json({ error: "Random bad request" });
  res.json({ ok: true });
});

app.get("/api/demo/big", (req, res) => {
  res.json({ payload: "x".repeat(20_000) }); // longer than maxBodyBytes: cut in the dashboard
});

// ---- User, tag, a handled error and a span of the app's own

app.post("/api/demo/checkout", (req, res) => {
  const { userId, email, tenant, amount } = req.body ?? {};
  setUser({ id: userId, email });
  setTag("tenant", tenant);

  tracer.startActiveSpan("charge card", (span) => {
    span.setAttributes({ "payment.provider": "sample-pay", "payment.amount": Number(amount) });
    try {
      if (amount > 1000) throw new PaymentDeclinedError(`Card declined for ${Number(amount).toFixed(2)}`);
      res.json({ paid: amount });
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
      captureException(error, { provider: "sample-pay" }); // "handled" on the Exceptions page
      res.status(422).json({ error: error.message });
    } finally {
      span.end();
    }
  });
});

// ---- Distributed tracing: two calls back into this app, one waterfall on the trace page

app.get("/api/demo/chain", async (req, res) => {
  const self = `http://127.0.0.1:${port}`;
  const orders = await (await fetch(`${self}/api/orders`)).json();
  await (await fetch(`${self}/api/demo/slow?ms=40`)).json();
  res.json({ orders: orders.length });
});

// ---- Alert webhook receiver: the last payloads are readable at GET /webhooks/alerts

const received = [];
app.post("/webhooks/alerts", (req, res) => {
  received.push(req.body);
  if (received.length > 50) received.shift();
  log.info("Alert webhook received");
  res.sendStatus(200);
});
app.get("/webhooks/alerts", (req, res) => {
  res.json(received);
});

// After the routes, before the app's own error handler.
app.use(metriqueeErrorHandler());

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status ?? 500;
  res.status(status).json({ error: status < 500 ? error.message : "Internal server error" });
});

const server = app.listen(port, (error) => {
  if (error) throw error;
  log.info(`Listening on http://localhost:${port}`);
});

// Finish the open requests, then end. The SDK sends what is left when the process ends.
for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => server.close());
