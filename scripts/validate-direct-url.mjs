import { readFileSync } from "node:fs";
import path from "node:path";

function readEnvFileValue(filePath, key) {
  let contents;
  try {
    contents = readFileSync(filePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator <= 0 || line.slice(0, separator).trim() !== key) continue;

    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

const directUrl =
  process.env.DIRECT_URL ??
  readEnvFileValue(path.resolve(process.cwd(), ".env"), "DIRECT_URL");

if (!directUrl?.trim()) {
  console.error(
    "[DB_MIGRATION_PREFLIGHT] DIRECT_URL is required to deploy database migrations."
  );
  process.exitCode = 1;
} else {
  let parsedUrl;
  try {
    parsedUrl = new URL(directUrl);
  } catch {
    parsedUrl = null;
  }

  if (
    !parsedUrl ||
    (parsedUrl.protocol !== "postgres:" &&
      parsedUrl.protocol !== "postgresql:") ||
    !parsedUrl.hostname
  ) {
    console.error(
      "[DB_MIGRATION_PREFLIGHT] DIRECT_URL must be a valid PostgreSQL connection URL."
    );
    process.exitCode = 1;
  }
}
