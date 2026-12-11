function csvCell(value) {
  const text = value === undefined || value === null ? "" : String(value);
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export function recordsToCsv(records) {
  if (!records.length) return "";
  const headers = Object.keys(records[0]);
  return [
    headers.map(csvCell).join(","),
    ...records.map((record) => headers.map((header) => csvCell(record[header])).join(","))
  ].join("\r\n");
}
