const target = "http://127.0.0.1:3001";

const proxy = {
  "/api": {
    target,
    changeOrigin: true,
    configure(proxy) {
      proxy.on("proxyReq", (out, req) => {
        if (req.headers.origin === "http://" + req.headers.host)
          out.setHeader("origin", target);
      });
    },
  },
};

export default {
  server: {
    host: "127.0.0.1",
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
  preview: { host: "127.0.0.1", proxy },
};
