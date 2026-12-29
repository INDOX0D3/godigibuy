const target = "http://127.0.0.1:3001";

const proxy = {
  "/api": {
    target,
    changeOrigin: true,
    configure(proxy) {
      proxy.on("proxyReq", (out, req) => {
        const { host, origin } = req.headers;
        if (origin === "http://" + host || origin === "https://" + host)
          out.setHeader("origin", target);
      });
    },
  },
};

export default {
  server: {
    host: "127.0.0.1",
    allowedHosts: [".trycloudflare.com"],
    proxy,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "/.git/",
        "**/.market.json",
        "**/.discussion.jsonl",
        "**/*.sqlite*",
        "**/*.db*",
        "**/secrets/**",
        "**/backups/**",
        "**/.npmrc",
      ],
    },
  },
  preview: { host: "127.0.0.1", allowedHosts: [".trycloudflare.com"], proxy },
};
