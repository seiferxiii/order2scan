import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const scan2orderDir = new URL("../packages/backend/convex/scan2order/", import.meta.url);

const explicitlyPublic = new Set([
  "menu.publicMenu",
  "menu.validateCart",
  "onboarding.createMerchant",
  "orders.listForSession",
  "orders.submit",
  "sessions.getSession",
  "sessions.resolveQr",
  "sessions.startOrResume",
  "staff.resolveInvite",
]);

const authHelpers = [
  "requireMerchantStaff(",
  "requirePlatformAdmin(",
  "requireUserId(",
  "getAccessibleStoreIds(",
  "getAuthorizedResult(",
  "setOperationalStatus(",
  "updateStaffRecord(",
];

const exportPattern =
  /export const (\w+) = (query|mutation|internalQuery|internalMutation|action|internalAction)\(\{/g;

const files = readdirSync(scan2orderDir)
  .filter((file) => file.endsWith(".ts"))
  .sort();

const findings = [];
const rows = [];

for (const file of files) {
  const moduleName = file.replace(/\.ts$/, "");
  const source = readFileSync(join(scan2orderDir.pathname, file), "utf8");
  const matches = [...source.matchAll(exportPattern)];

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const name = match[1];
    const kind = match[2];
    const key = `${moduleName}.${name}`;
    const start = match.index ?? 0;
    const end = matches[index + 1]?.index ?? source.length;
    const block = source.slice(start, end);
    const isInternal = kind.startsWith("internal");
    const isPublic = explicitlyPublic.has(key);
    const hasAuthHelper = authHelpers.some((helper) => block.includes(helper));

    rows.push({ key, kind, status: isInternal ? "internal" : isPublic ? "public" : "protected" });

    if (!isInternal && !isPublic && !hasAuthHelper) {
      findings.push(`${key} is exported as ${kind} without an RBAC/auth helper.`);
    }
  }
}

if (findings.length > 0) {
  console.error("RBAC audit failed:");
  for (const finding of findings) {
    console.error(`- ${finding}`);
  }
  process.exit(1);
}

const protectedCount = rows.filter((row) => row.status === "protected").length;
const publicCount = rows.filter((row) => row.status === "public").length;
const internalCount = rows.filter((row) => row.status === "internal").length;

console.log(
  `RBAC audit passed: ${protectedCount} protected, ${publicCount} explicit public, ${internalCount} internal Convex exports.`,
);
