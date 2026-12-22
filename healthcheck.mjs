import { get } from "node:http";

const probe = get(
  {
    hostname: "127.0.0.1",
    port: Number(process.env.PORT || 3001),
    path: "/healthz",
    headers: { Host: new URL(process.env.SILKPORT_SITE_URL).host },
  },
  (response) => {
    let body = "";
    response.on("data", (chunk) => {
      body += chunk;
    });
    response.on("end", () => {
      process.exit(
        response.statusCode === 200 && body === '{"ok":true}' ? 0 : 1,
      );
    });
  },
);
probe.on("error", () => process.exit(1));
probe.setTimeout(3500, () => probe.destroy());
