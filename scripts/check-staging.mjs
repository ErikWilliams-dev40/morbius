import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const config = JSON.parse(
  readFileSync(new URL("../dist/server/wrangler.json", import.meta.url), "utf8"),
);
const [db, bucket] = [config.d1_databases?.[0], config.r2_buckets?.[0]];
const accessSecrets = ["ACCESS_TEAM_DOMAIN", "ACCESS_AUD", "MOBIUS_MEMBER_SCOPES"];
if (
  config.name !== "mobius-staging" ||
  !config.account_id ||
  (process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_ACCOUNT_ID !== config.account_id) ||
  accessSecrets.some((name) => !config.secrets?.required?.includes(name)) ||
  config.vars?.MOBIUS_DEPLOYMENT !== "staging" ||
  config.preview_urls !== false ||
  config.d1_databases?.length !== 1 ||
  db.binding !== "DB" ||
  db.database_name !== "mobius-db-staging" ||
  !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(db.database_id) ||
  db.database_id === "00000000-0000-4000-8000-000000000000" ||
  config.r2_buckets?.length !== 1 ||
  bucket.binding !== "BUCKET" ||
  bucket.bucket_name !== "mobius-r2-staging" ||
  config.triggers?.crons?.length !== 1 ||
  config.triggers.crons[0] !== "* * * * *"
) {
  throw new Error("The Worker package does not target the provisioned Mobius staging environment.");
}

if (process.argv[2] === "--verify-access") {
  const base = new URL(process.env.DEPLOY_BASE_URL ?? "https://mobius-staging.dev40.workers.dev");
  for (const origin of new Set(["https://mobius-staging.dev40.workers.dev", base.origin])) {
    if (!origin.startsWith("https://")) throw new Error("Use an HTTPS staging URL.");
    const response = await fetch(new URL("/api/mobius/state", origin), {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const location = response.headers.get("location");
    const target = location ? new URL(location, origin) : null;
    if (
      response.status < 300 ||
      response.status >= 400 ||
      target?.protocol !== "https:" ||
      !target.hostname.endsWith(".cloudflareaccess.com") ||
      !target.pathname.startsWith("/cdn-cgi/access/login")
    ) {
      throw new Error(
        `Cloudflare Access was not verified for ${origin} (HTTP ${response.status}).`,
      );
    }
  }
  const deployedSecrets = JSON.parse(
    execFileSync(
      "wrangler",
      ["secret", "list", "--format", "json", "--config", "dist/server/wrangler.json"],
      { encoding: "utf8" },
    ),
  );
  const missing = accessSecrets.filter(
    (name) => !deployedSecrets.some((secret) => secret.name === name),
  );
  if (missing.length) throw new Error(`Missing staging Worker secrets: ${missing.join(", ")}.`);
}
