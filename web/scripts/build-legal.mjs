import { mkdir, writeFile } from "node:fs/promises";
import { POLICIES } from "../dist/features/legal/policies.js";
import { policyPage, legalIndex } from "../dist/features/legal/page-template.js";

const destination = new URL("../dist/legal/", import.meta.url);
await mkdir(destination, { recursive: true });
await writeFile(new URL("index.html", destination), legalIndex(), "utf8");
for (const policy of POLICIES) await writeFile(new URL(`${policy.id}.html`, destination), policyPage(policy), "utf8");
console.log(`Built legal hub and ${POLICIES.length} standalone policy pages.`);
