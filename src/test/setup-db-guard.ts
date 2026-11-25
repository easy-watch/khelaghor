import path from "path";
import { assertSafeTestDatabase } from "./db-guard";

const result = assertSafeTestDatabase(process.env, {
  envFilePath: path.resolve(process.cwd(), ".env"),
});

if (result.isolatedDatabaseUrl) {
  process.env.DATABASE_URL = result.isolatedDatabaseUrl;
  process.env.DIRECT_URL = result.isolatedDatabaseUrl;
}
