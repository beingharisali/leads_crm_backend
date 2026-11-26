const fs = require("fs");
const csv = require("csv-parser");

const parseCSV = (filePath, maxRows = 5000) =>
  new Promise((resolve, reject) => {
    const rows = [];
    const stream = fs.createReadStream(filePath);

    stream
      .pipe(csv({ mapHeaders: ({ header }) => header.trim().toLowerCase() }))
      .on("data", (row) => {
        rows.push(row);
        if (rows.length > maxRows) {
          const err = new Error(`CSV cannot have more than ${maxRows} rows`);
          err.statusCode = 400;
          stream.destroy();
          reject(err);
        }
      })
      .on("end", () => resolve(rows))
      .on("error", (err) => {
        err.statusCode = 400;
        reject(err);
      });
  });

const escapeCell = (value) => {
  if (value === null || value === undefined) return "";
  let s = value instanceof Date ? value.toISOString() : String(value);

  // Prevent spreadsheet formula injection (leave phone-like values untouched)
  const looksNumeric = /^[+-]?[\d\s().-]+$/.test(s);
  if (/^[=+\-@\t\r]/.test(s) && !looksNumeric) s = "'" + s;

  if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
};

const toCSV = (rows, columns) => {
  const header = columns.join(",");
  const lines = rows.map((row) => columns.map((c) => escapeCell(row[c])).join(","));
  return [header, ...lines].join("\r\n");
};

module.exports = { parseCSV, toCSV };