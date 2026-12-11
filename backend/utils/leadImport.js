import { parse } from "csv-parse/sync";
import * as XLSX from "@e965/xlsx";

export function parseLeadImport(buffer, fileName) {
  if (fileName.toLowerCase().endsWith(".csv")) {
    return parse(buffer, {
      bom: true,
      columns: true,
      max_record_size: 100000,
      max_records: 501,
      skip_empty_lines: true
    });
  }
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true, sheetRows: 502 });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return sheet ? XLSX.utils.sheet_to_json(sheet, { defval: "" }) : [];
}
