import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "@e965/xlsx";
import { recordsToCsv } from "../utils/csv.js";
import { parseLeadImport } from "../utils/leadImport.js";

test("recordsToCsv escapes quotes and neutralizes spreadsheet formulas", () => {
  const csv = recordsToCsv([{ Name: 'Alice, "A"', Phone: "+12025550123", Notes: "=1+1" }]);
  assert.equal(csv, `"Name","Phone","Notes"\r\n"Alice, ""A""","'+12025550123","'=1+1"`);
});

test("parseLeadImport handles BOM-prefixed CSV headers", () => {
  const rows = parseLeadImport(Buffer.from('\uFEFFCustomer Name,Phone,Company\n"Alex, A.",+12025550123,"Example, Inc."'), "leads.csv");
  assert.equal(rows.length, 1);
  assert.equal(rows[0]["Customer Name"], "Alex, A.");
  assert.equal(rows[0].Phone, "+12025550123");
  assert.equal(rows[0].Company, "Example, Inc.");
});

test("parseLeadImport accepts XLSX files and caps parsed rows at the import limit plus one", () => {
  const workbook = XLSX.utils.book_new();
  const data = [["Customer Name", "Phone"], ...Array.from({ length: 501 }, (_, index) => [`Lead ${index + 1}`, `1202555${String(index).padStart(4, "0")}`])];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(data), "Leads");
  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  const rows = parseLeadImport(buffer, "leads.xlsx");
  assert.equal(rows.length, 501);
});
