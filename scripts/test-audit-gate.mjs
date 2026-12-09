// Self-test for scripts/audit-gate.mjs: a scan that never ran must not pass as a clean scan.
import assert from "node:assert/strict";
import { assertAuditRan, evaluate } from "./audit-gate.mjs";

const clean = { auditReportVersion: 2, vulnerabilities: {}, metadata: { vulnerabilities: {} } };
assert.equal(assertAuditRan(clean), clean);

// What `npm audit --json` prints when the registry cannot be reached.
const offline = { message: "request to https://registry.npmjs.org/... failed, reason: getaddrinfo ENOTFOUND", error: { summary: "", detail: "" } };
assert.throws(() => assertAuditRan(offline), /did not run/);
assert.throws(() => assertAuditRan({}), /did not run/);
assert.throws(() => assertAuditRan(null), /did not run/);

const high = {
  vulnerabilities: { lodash: { via: [{ severity: "high", title: "Prototype pollution", url: "https://github.com/advisories/GHSA-aaaa-bbbb-cccc" }] } },
  metadata: {},
};
assert.equal(evaluate(assertAuditRan(high)).blocking.length, 1);
console.log("audit-gate self-test passed");
