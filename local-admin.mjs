import { once } from "node:events";
import { execFile } from "node:child_process";
import { configuration } from "./config.mjs";

const { production, host, port } = configuration();
if (production || host !== "127.0.0.1" || port !== 3001)
  throw Error("Launcher khusus GoDigiBuy lokal di 127.0.0.1:3001.");
const { server } = await import("./server.mjs");
if (!server.listening) await once(server, "listening");
const url = "http://127.0.0.1:3001";
const response = await fetch(url + "/api", { redirect: "error", signal: AbortSignal.timeout(5000) });
const data = await response.json();
if (!response.ok || !data.liveQris || !data.automaticQris || !data.sellerBadges)
  throw Error("Backend lokal belum siap untuk konfirmasi otomatis QRIS.");
console.log("QRIS ASLI aktif dengan konfirmasi otomatis. Buka " + url);
execFile("powershell.exe", ["-NoProfile", "-Command",
  "Start-Process -FilePath 'http://127.0.0.1:3001/'"],
  error => { if (error) console.warn("Buka alamat admin di atas secara manual."); });
