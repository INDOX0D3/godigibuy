import { sellers as seedSellers } from "./accounts.js";
import { defaults } from "./limits.js";
const seed = [
  ["netflix", "Netflix Premium 4K UHD", 35000, 1, "1 bulan"],
  ["spotify", "Spotify Premium Individual", 25000, 1, "1 bulan"],
  ["valorant", "Valorant Points Indonesia", 52000, 2, "475 VP"],
  ["canva", "Canva Pro Premium", 15000, 1, "1 bulan"],
  ["openai", "ChatGPT Plus Personal", 65000, 1, "1 bulan"],
  ["steam", "Steam Wallet Indonesia", 61000, 3, "IDR 60.000"],
  ["youtube", "YouTube Premium", 22000, 1, "1 bulan"],
  ["discord", "Discord Nitro Boost", 78000, 1, "1 bulan"],
  ["dota", "Akun Dota 2", 150000, 4, "Rank Herald"],
  ["adobecreativecloud", "Adobe Creative Cloud", 95000, 5, "1 bulan"],
  ["roblox", "Roblox Robux", 17000, 2, "80 Robux"],
  ["figma", "Jasa Desain UI Figma", 250000, 6, "1 halaman"],
  ["notion", "Template Notion Planner", 35000, 5, "Personal"],
].map(([art, name, price, c, v], i) => ({
  art,
  name,
  price,
  c,
  v,
  id: i + 1,
  s: seedSellers[i % 4],
  stock: 10,
  warranty: c === 2 || c === 3 ? "Hingga kode atau saldo diterima" : "7 hari",
  desc:
    name +
    " • " +
    v +
    ". Pengiriman digital melalui chat setelah pembayaran. " +
    (c === 2
      ? "Kirim ID game dan server ke seller."
      : "Hubungi seller untuk detail aktivasi dan penggunaan."),
  status: "Approved",
  extra: c === 1 ? "3 bulan" : c === 2 ? "" : null,
}));
export const initial = {
  products: seed,
  rooms: [],
  ...defaults,
  logs: [],
  withdraw: [],
  blocked: [],
};
