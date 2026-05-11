import "dotenv/config";
import path from "node:path";
import { defineConfig } from "prisma/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const rawUrl = process.env["DATABASE_URL"] ?? "file:./prisma/dev.db";

const resolvedUrl = rawUrl.startsWith("file:")
  ? `file:${path.resolve(process.cwd(), rawUrl.slice(5))}`
  : rawUrl;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: resolvedUrl,
  },
  adapter: () => new PrismaBetterSqlite3({ url: resolvedUrl }),
});
