import { chromium } from "playwright-core";
let b = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  }),
  p = await b.newPage({ viewport: { width: 1380, height: 940 } });
p.on("pageerror", console.log);
p.on("dialog", (d) => d.accept());
p.setDefaultTimeout(3000);
await p.goto("http://localhost:5173");
await p.waitForSelector("article");
await p.waitForTimeout(450);
await p.screenshot({ path: "/tmp/home.png" });
await p.setViewportSize({ width: 375, height: 820 });
await p.screenshot({ path: "/tmp/m.png" });
for (const width of [320, 375, 768, 1024, 1440]) {
  await p.setViewportSize({ width, height: 850 });
  for (let route of ["home", "product/1", "checkout/1", "admin", "seller"]) {
    await p.evaluate((r) => (location.hash = r), route);
    await p.waitForTimeout(90);
    if (
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    )
      console.log(width, route, "overflow");
    if (route === "home")
      console.log(
        width,
        await p.evaluate(() =>
          [...document.querySelectorAll(".cats button")].every(
            (x) => x.clientWidth >= x.scrollWidth,
          ),
        ),
      );
  }
}
await b.close();
