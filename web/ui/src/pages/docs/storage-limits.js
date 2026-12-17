// Document storage limits per plan. Sizes use decimal megabytes to match the plan catalogue (dist/features/plans.js).
import { PLANS } from "../../../../dist/features/plans.js";
export const MB = 1_000_000;
export const GB = 1000 * MB;

/** Returns {totalBytes, fileBytes} for a plan id from the plan catalogue; totalBytes is null when uncapped. Unknown plans get the free limits. */
export function limitsFor(planId) {
  const id = String(planId?.id ?? planId ?? "free");
  const plan = PLANS[id === "unlimited" ? "solo" : id] || PLANS.free;
  return { totalBytes: plan.storageBytes, fileBytes: plan.uploadBytes };
}

const encoder = new TextEncoder();
const size = (value) => (value ? encoder.encode(String(value)).byteLength : 0);

/** Bytes used by a single document: body or html, earlier versions, comments and sheet rows. */
export function documentBytes(note) {
  const text = Math.max(size(note?.html), size(note?.body));
  const history = note?.versions?.length ? size(JSON.stringify(note.versions)) : 0;
  return text + history + (note?.comments?.length ? size(JSON.stringify(note.comments)) : 0) + (note?.rows ? size(JSON.stringify(note.rows)) : 0) + (note?.sheet?.tabs ? size(JSON.stringify(note.sheet.tabs)) : 0);
}

/** Total bytes of every document in a workspace. */
export function usageBytes(workspace) {
  return (workspace?.notes || []).reduce((sum, note) => sum + documentBytes(note), 0);
}

/** Formats bytes for people: "12.4 MB", "1.2 GB". */
export function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value >= GB) return `${(value / GB).toFixed(1)} GB`;
  if (value >= MB) return `${(value / MB).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(value / 1000))} KB`;
}

/** Usage label such as "12.4 of 50 MB" ("12.4 MB used" when uncapped). */
export function meterLabel(plan, usage) {
  const { totalBytes } = limitsFor(plan);
  if (totalBytes === null) return `${formatBytes(usage)} used · no total limit`;
  const unit = totalBytes >= GB ? GB : MB, name = unit === GB ? "GB" : "MB";
  return `${(usage / unit).toFixed(1)} of ${totalBytes / unit} ${name}`;
}

/** Decides whether a file of `fileSize` bytes may be added given current `usage`. @returns {{ok:boolean, reason:string}} */
export function checkUpload(plan, usage, fileSize) {
  const { totalBytes, fileBytes } = limitsFor(plan);
  if (!Number.isFinite(fileSize) || fileSize <= 0) return { ok: false, reason: "This file is empty or its size is unavailable." };
  if (fileSize > fileBytes) return { ok: false, reason: `This file is ${formatBytes(fileSize)}. Your plan allows up to ${formatBytes(fileBytes)} per file.` };
  if (totalBytes !== null && usage + fileSize > totalBytes) {
    return { ok: false, reason: `Adding ${formatBytes(fileSize)} would pass your ${formatBytes(totalBytes)} storage limit (${formatBytes(usage)} used). Delete some documents or view plans.` };
  }
  return { ok: true, reason: "" };
}
