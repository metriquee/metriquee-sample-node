// A mix of requests, so that every page of the dashboard has data: orders, 4xx, 5xx, errors, slow calls, bodies.
//   node traffic.js [rounds] [address]
const rounds = Number(process.argv[2] ?? 20);
const address = process.argv[3] ?? "http://localhost:5081";

async function send(method, path, body) {
  try {
    const response = await fetch(address + path, {
      method,
      headers: body && { "content-type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    await response.arrayBuffer();
    return response.status;
  } catch {
    return "---"; // no answer
  }
}

for (let i = 1; i <= rounds; i++) {
  const email = "dev@example.com";
  const requests = [
    ["GET", "/api/orders"],
    ["GET", "/api/orders/1"],
    ["GET", "/api/orders/999"],
    ["POST", "/api/orders", { customer: `Customer ${i}`, amount: 10 * i, cardNumber: "4111111111111111" }],
    ["POST", "/api/orders", { customer: "", amount: 0 }],
    ["POST", "/api/auth/login", { email, password: `wrong-${i}` }],
    ["POST", "/api/auth/login", { email, password: "letmein" }],
    ["GET", "/api/demo/random"],
    ["GET", `/api/demo/slow?ms=${100 + Math.floor(Math.random() * 1100)}`],
  ];
  if (i % 3 === 0) requests.push(["GET", "/api/demo/chain"]);
  if (i % 4 === 0) requests.push(["GET", "/api/demo/error"]);
  if (i % 7 === 0) requests.push(["GET", "/api/demo/nested-error"]);
  if (i % 10 === 0) requests.push(["GET", "/api/demo/big"]);
  if (i % 5 === 0) {
    const amount = 400 * (i % 4); // over 1000 is declined
    requests.push([
      "POST",
      "/api/demo/checkout",
      { userId: `u-${i}`, email: `user${i}@example.com`, tenant: "acme", amount },
    ]);
  }

  const statuses = [];
  for (const request of requests) statuses.push(await send(...request));
  console.log(`round ${String(i).padStart(3)}: ${statuses.join(" ")}`);
}
