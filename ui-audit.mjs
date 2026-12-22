import { mkdirSync, writeFileSync } from "node:fs";
import { sellers } from "./accounts.js";
export async function inspect({ p, a, s, state, base, browser, id }) {
  const out = "inspection-local";
  mkdirSync(out, { recursive: true });
  const data = await state(p),
    room = "room/" + data.rooms[0].id,
    store = "store/" + [...sellers, ...data.addedSellers].indexOf("toko_uji");
  const roles = [
    [
      p,
      "buyer",
      [
        "home",
        "product/" + id,
        "checkout/" + id,
        store,
        store + "/reviews",
        "favorites",
        "orders",
        "wallet",
        "chat",
        "chat/order",
        "discussion",
        "support",
        "support/seller",
        "account",
        "terms",
        "privacy",
        "rekber",
        "rekber/buat",
        room,
      ],
    ],
    [
      s,
      "seller",
      [
        "seller",
        "seller/new",
        "seller/incoming",
        "seller/profile",
        "account",
        "support",
        "seller/withdraw",
        "seller/orders",
        "seller/orders/order",
        "seller/orders/disputed",
        "edit/" + id,
        room,
      ],
    ],
    [
      a,
      "admin",
      [
        "sellers",
        "users",
        "products",
        "approval",
        "orders",
        "escrow",
        "rooms",
        "dispute",
        "complaints",
        "withdraw",
        "fees",
        "promo",
        "audit",
        "support",
        "account",
      ]
        .map((x) => "admin/" + x)
        .concat(room),
    ],
    [await browser.newPage(), "guest", ["login", "register", "admin", "forgot", "reset/demo"]],
  ];
  const widths = [320, 360, 390, 520, 741, 768, 820, 1024, 1280, 1366, 1440, 1920];
  const flaws = [],
    errors = [];
  await Promise.all(
    roles.map(async ([user, role, pages]) => {
      const context = await browser.newContext({
        storageState: await user.context().storageState(),
      });
      const b = await context.newPage();
      b.setDefaultTimeout(6000);
      b.on("pageerror", (e) => errors.push([role, e.message]));
      for (const w of widths) {
        const shots = [];
        await b.setViewportSize({ width: w, height: 860 });
        for (const path of pages) {
          await b.goto(base + "#" + path);
          await b.waitForSelector("main,.ops,.auth-screen");
          await b.waitForFunction((path) => location.hash === "#" + path, path);
          await b.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve()),
                ),
              ),
          );
          if (role === "seller" && path === "seller" && w === 320) {
            await b.getByRole("button", { name: "Rincian saldo toko" }).click();
            await b
              .locator(".seller-overview")
              .getByText("Bisa ditarik")
              .waitFor();
            await b.getByRole("button", { name: "Rincian saldo toko" }).click();
          }
          if (role === "guest" && path === "register")
            await b.waitForSelector("input[name=email]");
          if (path === pages[0] && role === "seller") {
            const trigger = b.getByRole("button", {
              name: "Menu seller",
            });
            await trigger.click();
            const panel = b.locator("#seller-navigation");
            await panel.waitFor({ state: "visible" });
            if (await panel.evaluate(el => el.scrollWidth > el.clientWidth + 1 ||
              el.getBoundingClientRect().left !== 0 || el.getBoundingClientRect().right > innerWidth + 1))
              errors.push([role, w, "Menu keluar layar"]);
            await b.keyboard.press("Escape");
            await panel.waitFor({ state: "hidden" });
          }
          await b.evaluate(async () => {
            await document.fonts.ready;
            window.scrollTo(0, 0);
          });
          const issues = await b.evaluate(() => {
            const offsets = new Set();
            const main = document.querySelector(".market-main");
            if (main) {
              const back = main.querySelector(":scope > .link");
              const panel = back?.nextElementSibling;
              if (panel?.matches(".narrow,.wallet-page,.rekber-hub,.account-page,.my-orders,.buyer-inbox,.conversation") &&
                  Math.abs(back.getBoundingClientRect().left-panel.getBoundingClientRect().left)>1)
                offsets.add("back button alignment");
              const footer = document.querySelector(".market-footer");
              const dock = document.querySelector(".mobile-dock");
              if (footer && footer.getBoundingClientRect().bottom + (dock?.offsetHeight || 0) < innerHeight - 1)
                offsets.add("gap after footer");
              if(main.dataset.page==="home" && main.querySelector(".listing-card") &&
                !main.querySelector(".home-banner + .cats + .catalog-bar + .grid"))
                offsets.add("homepage catalog order");
            }
            function compare(group, parts) {
              for (const parent of document.querySelectorAll(group)) {
                const rows = new Map();
                for (const item of parent.children) {
                  if (!item.offsetWidth) continue;
                  const rect = item.getBoundingClientRect();
                  const values = [rect.height, ...parts.map(selector =>
                    item.querySelector(selector)?.getBoundingClientRect().top
                  )];
                  const previous = rows.get(rect.top);
                  if (previous) values.forEach((value, i) => {
                    if (Math.abs(previous[i] - value) > 1)
                      offsets.add(group + " " + (parts[i-1] || "height"));
                  });
                  rows.set(rect.top, values);
                }
              }
            }
            compare(".grid:has(> .listing-card)", ["strong", "small:last-child", ".listing-shop"]);
            const shop = document.querySelector(".grid > .listing-card .listing-shop");
            if (shop) {
              const extra = document.createTextNode("TokoDenganNamaPanjangUntukUjiLayout");
              shop.append(extra);
              try {
                compare(".grid:has(> .listing-card)", ["strong", "small:last-child", ".listing-shop"]);
              } finally {
                extra.remove();
              }
            }
            compare(".ops-summary", ["dd"]);
            compare(".ops-metrics", ["strong"]);
            compare(".product-facts", ["b"]);
            compare(".inbox-tabs", ["span"]);
            compare(".thread-filters", []);
            compare(".variant-row", ["input"]);
            for (const editor of document.querySelectorAll(".variant-editor")) {
              const columns = [...editor.querySelectorAll('.variant-row input[type="number"]')];
              if (columns.some(input => Math.abs(input.getBoundingClientRect().left -
                columns[0].getBoundingClientRect().left) > 1)) offsets.add("variant prices");
            }
            for (const row of document.querySelectorAll(".thread-row")) {
              if (!row.offsetWidth) continue;
              const top = selector => row.querySelector(selector).getBoundingClientRect().top;
              if (Math.abs(top("time") - top(".shop-identity, .buyer-handle")) > 1)
                offsets.add("chat timestamp");
            }
            const nodes = [
              ...document.querySelectorAll(
                "button,a,span,td,div,input,h1,h2,h3,section,label,form",
              ),
            ].filter(
              (el) =>
                el.clientWidth &&
                el.scrollWidth > el.clientWidth + 4 &&
                !el.closest("[hidden]") &&
                !el.matches("input") &&
                !(el.matches(".category-chips") && getComputedStyle(el).overflowX === "auto") &&
                !(el.matches(".inbox-preview, .thread-body span") &&
                  getComputedStyle(el).textOverflow === "ellipsis") &&
                getComputedStyle(el).whiteSpace !== "pre",
            );
            return [
              document.documentElement.scrollWidth,
              ...offsets,
              ...new Set(nodes.map((el) => el.className || el.tagName)),
            ].slice(0, 9);
          });
          if (issues[0] > w || issues.length > 1)
            flaws.push([role, path, w, ...issues]);
          if (w === 390 || w === 1280) {
            const shot = await b.screenshot({ type: "jpeg", quality: 76 });
            shots.push([path, shot.toString("base64")]);
          }
        }
        if (shots.length) {
          const page = await browser.newPage({
            viewport: { width: w === 390 ? 975 : 1200, height: 700 },
          });
          await page.setContent(
            "<style>body{margin:0;display:grid;grid-template-columns:repeat(" +
              (w === 390 ? 5 : 3) +
              ",1fr);font:13px Arial}img{width:100%;display:block}div{border:1px solid #aaa}</style>" +
              shots
                .map(
                  ([n, img]) =>
                    "<div>" +
                    n +
                    '<img src="data:image/jpeg;base64,' +
                    img +
                    '"></div>',
                )
                .join(""),
          );
          await page.screenshot({
            path: out + "/" + role + w + ".jpg",
            type: "jpeg",
            quality: 90,
            fullPage: true,
          });
          await page.close();
        }
      }
      await context.close();
      console.log(role, "checked", pages.length);
    }),
  );
  writeFileSync(out + "/flaws.json", JSON.stringify(flaws, null, 1));
  if (flaws.length || errors.length)
    throw Error(JSON.stringify({ flaws, errors }));
  console.log("UI audit passed at", widths.join(", "), "px");
}
