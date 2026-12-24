import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { strToU8, zipSync } from "fflate";
import { extractSkillsFromText, extractTextFromDocx, extractTextFromPdf } from "../server/utils/resumeParser.js";

test("a PDF with embedded fonts, as browsers and Word write them, is read", async () => {
  const text = await extractTextFromPdf(fs.readFileSync("tests/fixtures/resume-embedded-fonts.pdf"));
  assert.match(text, /^Priya Raman\n/);
  assert.deepEqual(extractSkillsFromText(text).sort(), ["C++", "PostgreSQL", "PyTorch", "Python"]);
});
test("a Word file is read by paragraph, with its special characters", () => {
  const xml = `<w:document><w:body><w:p><w:r><w:t>R&amp;D engineer</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Py</w:t></w:r><w:r><w:t>thon</w:t></w:r></w:p></w:body></w:document>`;
  assert.equal(extractTextFromDocx(Buffer.from(zipSync({ "[Content_Types].xml": strToU8("<x/>"), "word/document.xml": strToU8(xml) }))), "R&D engineer\nPython");
});
test("a file that is not a document gives no text, not its raw code", async () => {
  assert.equal(await extractTextFromPdf(Buffer.from("%PDF-1.4 obj stream junk MediaBox endstream")), "");
  assert.equal(extractTextFromDocx(Buffer.from("PK nothing")), "");
});
