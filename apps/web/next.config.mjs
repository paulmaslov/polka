import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../..", import.meta.url));
export default {
  devIndicators: false,
  poweredByHeader: false,
  outputFileTracingRoot: root,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination:
          (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4210") +
          "/api/:path*",
      },
    ];
  },
};
