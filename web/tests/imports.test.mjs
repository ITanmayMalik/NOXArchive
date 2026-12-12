import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { csvRecords, parseTaskCsv } from "../dist/features/imports-csv.js";
import { readImportFiles, IMPORT_FILE_LIMIT, IMPORT_INPUT_LIMIT, IMPORT_NOTE_LIMIT } from "../dist/features/imports.js";
import { docxDocumentBytes, decodeImportText, zipCrc32, DOCX_XML_LIMIT } from "../dist/features/imports-docx.js";

/** Builds a tiny actual ZIP container for bounded DOCX decoder tests. @param {Uint8Array} content XML bytes. @param {object} options Optional archive metadata changes. @returns {Uint8Array} Complete ZIP file. */
function archive(content, options = {}) {
  const name = Buffer.from(options.name || "word/document.xml");
  const method = options.method ?? 8, flags = options.flags ?? 0;
  const compressed = method === 8 ? deflateRawSync(content) : Buffer.from(content);
  const size = options.declaredSize ?? content.length, crc = options.crc ?? zipCrc32(content);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt16LE(flags, 6); local.writeUInt16LE(method, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(size, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(flags, 8); central.writeUInt16LE(method, 10); central.writeUInt32LE(crc, 16); central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(size, 24); central.writeUInt16LE(name.length, 28);
  const directory = Buffer.concat([central, name]), body = Buffer.concat([local, name, compressed]);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(body.length, 16);
  return new Uint8Array(Buffer.concat([body, directory, end]));
}

test("CSV handles Jira header aliases, Unicode, quoted commas and escaped quotes", () => {
  const result = parseTaskCsv('\uFEFFSummary,Status,Story Point Estimate,Assignee\r\n"Review, then \'ship\'",In Progress,8,Maya\r\n"A ""quoted"" title",To Do,0,Alex\r\nZoë review,In Review,13,Zoë');
  assert.deepEqual(result.failures, []);
  assert.equal(result.tasks[0].title, "Review, then 'ship'");
  assert.deepEqual(result.tasks.map((task) => task.status), ["In progress", "Not started", "In review"]);
  assert.equal(result.tasks[1].title, 'A "quoted" title');
  assert.equal(result.tasks[2].assignee, "Zoë");
});
test("CSV returns individual record failures without discarding valid neighboring tasks", () => {
  const result = parseTaskCsv("Title,Status,Points\nValid,Done,999\nInvalid points,Done,1.5\nInvalid status,Blocked,3\nOther valid,,");
  assert.equal(result.tasks.length, 2); assert.equal(result.failures.length, 2);
  assert.equal(result.tasks[1].points, 0); assert.equal(result.tasks[1].status, "Not started");
  assert.match(result.failures[0].reason, /whole number/); assert.match(result.failures[1].reason, /Unsupported status/);
});
test("malformed CSV fails explicitly, and quoted multiline content remains a single record", () => {
  assert.equal(csvRecords('Title,Status\n"First\nsecond",Done').rows.length, 2);
  assert.match(parseTaskCsv('Title\n"unclosed').failures[0].reason, /unclosed/);
  assert.match(parseTaskCsv('Description,Status\nText,Done').failures[0].reason, /Summary or Title/);
  assert.match(parseTaskCsv('Title,Title\nOne,Two').failures[0].reason, /duplicate/);
});
test("CSV never silently truncates task records beyond its 500-record limit", () => {
  const result = parseTaskCsv("Summary\n" + Array.from({ length: 503 }, (_, index) => `Task ${index}`).join("\n"));
  assert.equal(result.tasks.length, 500); assert.match(result.failures[0].reason, /3 additional records/);
});
test("batch imports preserve note text, report unsupported files and enforce the 500-task total", async () => {
  const csv = "Title,Status,Story Points\n" + Array.from({ length: 300 }, (_, index) => `Task ${index},Done,3`).join("\n");
  const progress = [];
  const result = await readImportFiles([new File(["Body <not HTML>\nKeep this line"], "note.md"), new File([csv], "first.csv"), new File([csv], "second.csv"), new File(["unsupported"], "archive.pdf")], (index, total, name) => progress.push({ index, total, name }));
  assert.equal(result.notes[0].body, "Body <not HTML>\nKeep this line"); assert.equal(result.notes[0].html, undefined);
  assert.equal(result.tasks.length, 500); assert.equal(result.tasks[0].sourceName, "first.csv");
  assert.equal(progress.length, 4); assert.equal(progress[3].total, 4);
  assert.ok(result.failures.some((failure) => /100 valid records/.test(failure.reason)));
  assert.ok(result.failures.some((failure) => failure.name === "archive.pdf" && /Unsupported/.test(failure.reason)));
});
test("note and input limits reject complete files rather than truncating them", async () => {
  const result = await readImportFiles([new File(["x".repeat(IMPORT_NOTE_LIMIT + 1)], "long.txt"), { name: "large.txt", size: IMPORT_INPUT_LIMIT + 1 }, new File(["\0\0binary"], "binary.txt")]);
  assert.equal(result.notes.length, 0); assert.equal(result.failures.length, 3);
  assert.match(result.failures[0].reason, /8 MB/); assert.match(result.failures[1].reason, /eight MiB/);
});
test("the twenty-file limit reports every unprocessed source", async () => {
  const result = await readImportFiles(Array.from({ length: IMPORT_FILE_LIMIT + 2 }, (_, index) => new File(["body"], `note-${index}.txt`)));
  assert.equal(result.notes.length, IMPORT_FILE_LIMIT); assert.equal(result.failures.length, 2);
  assert.match(result.failures[0].reason, /not read/);
});
test("text decoding preserves BOM-marked UTF-16 and rejects invalid UTF-8", () => {
  assert.equal(decodeImportText(new Uint8Array([0xff, 0xfe, 0x41, 0, 0xa9, 3])), "AΩ");
  assert.throws(() => decodeImportText(new Uint8Array([0xc0, 0xff])), /not valid UTF-8/);
});
test("DOCX ZIP extraction accepts stored and raw-deflated main XML and validates CRC", async () => {
  const xml = new TextEncoder().encode('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>');
  for (const method of [0, 8]) assert.deepEqual(await docxDocumentBytes(archive(xml, { method })), xml);
  await assert.rejects(docxDocumentBytes(archive(xml, { crc: 123 })), /corrupted/);
});
test("DOCX rejects encryption, traversal, malformed containers and advertised expanded bombs", async () => {
  const xml = new TextEncoder().encode("<document/>");
  await assert.rejects(docxDocumentBytes(archive(xml, { flags: 1 })), /encrypted/);
  await assert.rejects(docxDocumentBytes(archive(xml, { name: "../word/document.xml" })), /unsafe archive path/);
  await assert.rejects(docxDocumentBytes(new Uint8Array([1, 2, 3])), /complete ZIP/);
  await assert.rejects(docxDocumentBytes(archive(xml, { declaredSize: DOCX_XML_LIMIT + 1 })), /four MiB/);
});
test("DOCX enforces the actual decompressed-byte limit even when ZIP metadata lies", async () => {
  const bomb = new Uint8Array(DOCX_XML_LIMIT + 1024).fill(65);
  await assert.rejects(docxDocumentBytes(archive(bomb, { declaredSize: 20 })), /exceeds the safe import limit/);
});

