import { mkdirSync, writeFileSync } from "node:fs";
import { sellers } from "./accounts.js";
// Exercise layout with a detached copy of the listing data. Restore the live row
// synchronously so this never changes React state or the test database.
function checkDesktopRows(role) {
  const assert = (ok, label) => {
    if (!ok) throw Error(role + " " + innerWidth + "px: " + label);
  };
  const singleLine = el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = [...range.getClientRects()].filter(rect=>rect.width && rect.height);
    return lines.length && Math.max(...lines.map(r=>r.top)) - Math.min(...lines.map(r=>r.top)) < 6 &&
      el.scrollWidth <= el.clientWidth + 1;
  };
  if (role === "buyer") {
    const cards = document.querySelectorAll(".my-orders .order-slip");
    assert(cards.length, "missing buyer order fixture");
    for (const card of cards) {
      assert(singleLine(card.querySelector(".order-price b")), "amount wraps");
      assert(singleLine(card.querySelector(".order-parties [data-group]")), "status wraps");
    }
    return;
  }
  const table = document.querySelector(role === "seller" ? ".seller-dash .table-0" : ".ops table");
  const headers = [...table.tHead.rows[0].cells];
  const row = table.tBodies[0].rows[0];
  const widths = () => [...row.cells].map(cell=>cell.getBoundingClientRect().width);
  const aligned = () => {
    assert(row.cells.length === headers.length, "header count");
    for (const [i,cell] of [...row.cells].entries()) {
      const h = headers[i].getBoundingClientRect(), b = cell.getBoundingClientRect();
      assert(h.width > 0 && Math.abs(h.left-b.left)<1 && Math.abs(h.width-b.width)<1, "header mismatch " + i);
    }
  };
  aligned();
  if (role === "admin") {
    assert(singleLine(row.querySelector(".ops-status")), "admin status wraps");
    assert(singleLine(row.querySelector('[data-label="Stok"]')), "admin stock wraps");
    return;
  }
  const before = widths();
  const fixture = row.cloneNode(true);
  const detail = fixture.querySelector("details");
  detail.querySelector("summary > span:not(.art)").firstChild.textContent = "GoDigiBuy".repeat(20);
  const description = document.createElement("p");
  description.textContent = "Deskripsi produk ".repeat(200) + "X".repeat(4000);
  detail.append(description);
  fixture.cells[1].textContent = "Rp1.000.000.000.000";
  fixture.cells[2].textContent = "99999";
  row.replaceWith(fixture);
  try {
    for (const expanded of [false,true,false]) {
      detail.open = expanded;
      const cells = [...fixture.cells];
      assert(table.scrollWidth <= table.clientWidth+1, "table overflow");
      for (const [i,cell] of cells.entries()) {
        assert(Math.abs(cell.getBoundingClientRect().width-before[i])<1, "column shifted " + i);
        assert(cell.scrollWidth<=cell.clientWidth+1,"content escaped " + i);
        if (i) assert(cell.clientWidth >= [0,120,65,110,90][i], "minimum width " + i);
      }
      for (const el of [cells[1],cells[2],cells[3].querySelector(".seller-status"),cells[4].querySelector("button")])
        assert(singleLine(el), "wrapped " + el.textContent);
      if (expanded) assert(description.offsetHeight && description.scrollWidth<=description.clientWidth+1,"long description");
    }
  } finally { fixture.replaceWith(row); }
}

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
        "seller/balance",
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
          // Desktop keeps the seller navigation on screen; small screens use the drawer.
          if (path === pages[0] && role === "seller" && w >= 1024) {
            const side = b.getByRole("navigation", { name: "Navigasi toko" });
            await side.waitFor({ state: "visible" });
            const fits = await side.evaluate(el => {
              const box = el.getBoundingClientRect();
              const main = document.querySelector(".seller-main").getBoundingClientRect();
              return [...el.children].every(a => {
                const r = a.getBoundingClientRect();
                return r.top >= box.top && r.bottom <= box.bottom && r.right <= box.right;
              }) && box.right <= main.left && Math.abs(box.top - main.top) < 1;
            });
            if (!fits) errors.push([role, w, "Navigasi toko keluar kotak"]);
          } else if (path === pages[0] && role === "seller") {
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
          if ([1024,1280,1366,1920].includes(w) &&
              ({seller:"seller",admin:"admin/products",buyer:"orders"})[role] === path) {
            await b.waitForSelector({seller:".table-0 tbody details",admin:".ops table tbody .ops-status",buyer:".my-orders .order-slip"}[role]);
            await b.evaluate(checkDesktopRows, role);
          }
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
              if (footer?.offsetHeight && footer.getBoundingClientRect().bottom + (dock?.offsetHeight || 0) < innerHeight - 1)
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
