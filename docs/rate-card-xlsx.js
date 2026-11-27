"use strict";

const rateCardXlsx = (() => {
  const { countries, attributes, decimal, validateRules, parseTemplateId } = rateCard;
  const columns = [
    ["country", "销售国家(国家二字码参见sheet2)", "销售国家", 34],
    ["attribute", "物流属性(枚举值参见sheet3)", "物流属性", 31],
    ["lower", "重量下限(kg)", "重量下限(kg)", 16],
    ["upper", "重量上限(kg)", "重量上限(kg)", 16],
    ["item", "item费用(€)", "item费用(€)", 15],
    ["perKg", "每kg费用(€)", "每kg费用(€)", 15],
    ["operation", "操作费(€)", "操作费(€)", 15]
  ];
  const mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const spreadsheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const officeRelNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const packageNs = "http://schemas.openxmlformats.org/package/2006";
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    return value;
  });

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zip(parts) {
    const locals = [];
    const directory = [];
    let offset = 0;
    let directoryLength = 0;
    // XLSX accepts stored ZIP entries, so generating a workbook needs no compression library.
    for (const [path, content] of parts) {
      const name = encoder.encode(path);
      const data = encoder.encode(content);
      const checksum = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(12, 33, true); // DOS date 1980-01-01.
      local.setUint32(14, checksum, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true);
      locals.push(local, name, data);
      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true);
      entry.setUint16(6, 20, true);
      entry.setUint16(14, 33, true);
      entry.setUint32(16, checksum, true);
      entry.setUint32(20, data.length, true);
      entry.setUint32(24, data.length, true);
      entry.setUint16(28, name.length, true);
      entry.setUint32(42, offset, true);
      directory.push(entry, name);
      offset += local.byteLength + name.length + data.length;
      directoryLength += entry.byteLength + name.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, parts.length, true);
    end.setUint16(10, parts.length, true);
    end.setUint32(12, directoryLength, true);
    end.setUint32(16, offset, true);
    return new Blob([...locals, ...directory, end], { type: mimeType });
  }

  function invalidWorkbook() {
    const error = new Error("无法读取 .xlsx 工作簿，请检查文件后重试。");
    error.code = "INVALID_WORKBOOK";
    return error;
  }

  function zipReader(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const word = (offset) => view.getUint16(offset, true);
    const long = (offset) => view.getUint32(offset, true);
    let end = bytes.length - 22;
    const earliest = Math.max(0, end - 65535);
    while (end >= earliest && (long(end) !== 0x06054b50 || end + 22 + word(end + 20) !== bytes.length)) end--;
    if (end < earliest || word(end + 4) || word(end + 6)) throw invalidWorkbook();

    let cursor = long(end + 16);
    const files = new Map();
    for (let index = 0; index < word(end + 10); index++) {
      if (cursor + 46 > end || long(cursor) !== 0x02014b50) throw invalidWorkbook();
      const nameLength = word(cursor + 28);
      const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
      files.set(name, {
        flags: word(cursor + 8), method: word(cursor + 10), checksum: long(cursor + 16),
        packed: long(cursor + 20), size: long(cursor + 24), offset: long(cursor + 42)
      });
      cursor += 46 + nameLength + word(cursor + 30) + word(cursor + 32);
    }
    return async (path) => {
      const file = files.get(path);
      if (!file || file.flags & 1 || file.offset + 30 > end || long(file.offset) !== 0x04034b50) throw invalidWorkbook();
      const start = file.offset + 30 + word(file.offset + 26) + word(file.offset + 28);
      if (start + file.packed > end || ![0, 8].includes(file.method)) throw invalidWorkbook();
      const packed = bytes.subarray(start, start + file.packed);
      let data = packed;
      if (file.method === 8) {
        const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        data = new Uint8Array(await new Response(stream).arrayBuffer());
      }
      if (data.length !== file.size || crc32(data) !== file.checksum) throw invalidWorkbook();
      return decoder.decode(data);
    };
  }

  function xml(content) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + content;
  }

  function xmlText(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
  }

  function excelNumber(value) {
    if (!decimal(value)) return null;
    const significant = value.replace(".", "").replace(/^0+|0+$/g, "");
    const number = Number(value);
    // Keep digits beyond Excel's numeric precision as text so export and import do not round a rule.
    if (significant.length > 15 || !Number.isFinite(number) || (significant && number < 2.2250738585072014e-308)) return null;
    return number;
  }

  function sheetXml(rows, widths, numericColumns = false) {
    const cols = widths.map((width, index) => {
      const column = index + 1;
      return '<col min="' + column + '" max="' + column + '" width="' + width + '" customWidth="1"/>';
    }).join("");
    const data = rows.map((row, rowIndex) => {
      const rowNumber = rowIndex + 1;
      const cells = row.map((value, columnIndex) => {
        if (!value) return "";
        const ref = String.fromCharCode(65 + columnIndex) + rowNumber;
        const number = numericColumns && rowIndex && columnIndex >= 2 ? excelNumber(value) : null;
        if (number !== null) return '<c r="' + ref + '"><v>' + number + '</v></c>';
        return '<c r="' + ref + '"' + (rowIndex ? '' : ' s="1"') + ' t="inlineStr"><is><t xml:space="preserve">' +
          xmlText(value) + '</t></is></c>';
      }).join("");
      return '<row r="' + rowNumber + '">' + cells + "</row>";
    }).join("");
    return xml('<worksheet xmlns="' + spreadsheetNs + '"><sheetViews><sheetView workbookViewId="0">' +
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
      '</sheetView></sheetViews><cols>' + cols + '</cols><sheetData>' + data + '</sheetData></worksheet>');
  }

  function makeWorkbook(rules = []) {
    const headers = columns.map(([, title]) => title);
    const rows = rules.map((rule) => columns.map(([key]) => rule[key] ?? ""));
    const sheets = [
      sheetXml([headers, ...rows], columns.map(([, , , width]) => width), true),
      sheetXml([["国家二字码", "销售国家"], ...Object.entries(countries)], [17, 20]),
      sheetXml([["物流属性"], ...attributes.map((attribute) => [attribute])], [20])
    ];
    const sheetNames = sheets.map((_, index) => "Sheet" + (index + 1));
    const sheetTag = sheetNames.map((name, index) =>
      '<sheet name="' + name + '" sheetId="' + (index + 1) + '" r:id="rId' + (index + 1) + '"/>').join("");
    const paths = sheetNames.map((_, index) => "worksheets/sheet" + (index + 1) + ".xml");
    const override = (path, type) => '<Override PartName="/xl/' + path + '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' + type + '+xml"/>';
    const relationship = (id, type, target) => '<Relationship Id="' + id + '" Type="' + officeRelNs + '/' + type + '" Target="' + target + '"/>';
    const rels = (body) => xml('<Relationships xmlns="' + packageNs + '/relationships">' + body + '</Relationships>');
    const styles = xml('<styleSheet xmlns="' + spreadsheetNs + '">' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>' +
      '<cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    return zip([
      ["[Content_Types].xml", xml('<Types xmlns="' + packageNs + '/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' + override("workbook.xml", "sheet.main") +
        override("styles.xml", "styles") + paths.map((path) => override(path, "worksheet")).join("") + '</Types>')],
      ["_rels/.rels", rels(relationship("rId1", "officeDocument", "xl/workbook.xml"))],
      ["xl/workbook.xml", xml('<workbook xmlns="' + spreadsheetNs + '" xmlns:r="' + officeRelNs + '">' +
        '<bookViews><workbookView/></bookViews><sheets>' + sheetTag + '</sheets></workbook>')],
      ["xl/_rels/workbook.xml.rels", rels(paths.map((path, index) => relationship("rId" + (index + 1), "worksheet", path)).join("") +
        relationship("rId4", "styles", "styles.xml"))],
      ["xl/styles.xml", styles],
      ...paths.map((path, index) => ["xl/" + path, sheets[index]])
    ]);
  }

  const tags = (node, name) => Array.from(node.getElementsByTagNameNS("*", name));

  function parseXml(text) {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (tags(doc, "parsererror").length) throw invalidWorkbook();
    return doc;
  }

  function relatedPath(relation, base = "") {
    const target = relation?.getAttribute("Target");
    if (!target || relation.getAttribute("TargetMode") === "External") throw invalidWorkbook();
    const url = new URL(target, "https://workbook.invalid/" + base);
    if (url.origin !== "https://workbook.invalid") throw invalidWorkbook();
    return decodeURIComponent(url.pathname.slice(1));
  }

  function richText(node) {
    if (!node) return "";
    return [...node.children].filter(({ localName }) => localName === "t" || localName === "r")
      .map((child) => child.localName === "t" ? child.textContent : tags(child, "t")[0]?.textContent ?? "").join("");
  }

  function decimalText(value) {
    const notation = /^(\d*\.?\d+)[eE]([+-]?\d+)$/.exec(value);
    if (!notation) return value;
    const exponent = Number(notation[2]);
    if (Math.abs(exponent) > 324) return value;
    const [integer, fraction = ""] = notation[1].split(".");
    const digits = integer + fraction;
    const point = integer.length + exponent;
    if (point <= 0) return "0." + "0".repeat(-point) + digits;
    if (point >= digits.length) return digits + "0".repeat(point - digits.length);
    return digits.slice(0, point) + "." + digits.slice(point);
  }

  function worksheetRows(sheet, strings) {
    return tags(sheet, "row").map((row, index) => {
      const cells = new Map(tags(row, "c").map((cell) => {
        const column = cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
        const type = cell.getAttribute("t");
        let value = tags(cell, "v")[0]?.textContent ?? "";
        if (type === "s") value = strings[value] ?? "";
        if (type === "inlineStr") value = richText(tags(cell, "is")[0]);
        if (type === "b" && value) value = value === "1" ? "TRUE" : "FALSE";
        if ((!type || type === "n") && /^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) {
          // Excel can serialize a numeric cell with extra digits from its binary representation.
          const number = Number(value);
          if (number > 0 && Number.isFinite(number)) value = String(number);
        }
        return [column, value.trim()];
      }));
      return { number: Number(row.getAttribute("r")) || index + 1, cells };
    });
  }

  function findColumns(rows, fields, help = "") {
    const normalize = (title) => title.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const header = rows.find(({ number }) => number === 1);
    const titles = [...header?.cells ?? []].map(([column, title]) => [column, normalize(title)]);
    return fields.map(([key, title, shortTitle = title]) => {
      const matches = titles.filter(([, text]) => text === normalize(title) || text === normalize(shortTitle));
      if (matches.length !== 1) throw new Error(`第 1 行应包含一个「${shortTitle}」字段。${help}`);
      return [key, matches[0][0]];
    });
  }

  async function readWorkbook(file) {
    const rows = await readWorksheet(file);
    const fields = findColumns(rows, columns, "请使用下载的模板。");
    const rules = [];
    const rowNumbers = [];
    for (const { number, cells } of rows) {
      if (number === 1) continue;
      const values = fields.map(([, column]) => cells.get(column) ?? "");
      if (values.every((value) => !value)) continue;
      const rule = Object.fromEntries(fields.map(([key], index) => [
        key, index < 2 ? values[index] : decimalText(values[index])
      ]));
      rule.country = rule.country.toUpperCase();
      if (!Object.hasOwn(countries, rule.country)) {
        throw new Error("第 " + number + " 行的销售国家无效，请填写 Sheet2 中的国家二字码。");
      }
      if (!attributes.includes(rule.attribute)) {
        throw new Error("第 " + number + " 行的物流属性无效，请填写 Sheet3 中的枚举值。");
      }
      rules.push(rule);
      rowNumbers.push(number);
    }
    if (!rules.length) throw new Error("表格没有费率明细，请在 Sheet1 中至少填写一行。");
    const problem = validateRules(rules);
    if (problem) {
      const message = problem.message.replace(/第 (\d+) 行/, (_, index) => "第 " + rowNumbers[index - 1] + " 行");
      throw new Error("第 " + rowNumbers[problem.index] + " 行有误。" + message);
    }
    return rules;
  }

  async function readBindings(file) {
    const rows = await readWorksheet(file);
    const [[, productColumn], [, templateColumn]] = findColumns(rows, [
      ["productId", "商品ID"], ["templateId", "物流模板ID"]
    ]);
    const entries = [];
    const firstRowByProduct = new Map();
    for (const { number, cells } of rows) {
      if (number === 1) continue;
      const productId = cells.get(productColumn) ?? "";
      const templateText = cells.get(templateColumn) ?? "";
      if (!productId && !templateText) continue;
      if (!productId || !templateText) throw new Error(`第 ${number} 行须同时填写商品ID和物流模板ID。`);
      const templateId = parseTemplateId(templateText);
      if (templateId === null) throw new Error(`第 ${number} 行物流模板ID须填写有效的正整数。`);
      const previous = firstRowByProduct.get(productId);
      if (previous) throw new Error(`第 ${number} 行商品ID「${productId}」与第 ${previous} 行重复。`);
      firstRowByProduct.set(productId, number);
      entries.push({ productId, templateId, sourceRow: number });
    }
    if (!entries.length) throw new Error("表格没有换绑数据，请至少填写一行。");
    return entries;
  }

  async function readWorksheet(file) {
    let sheet;
    let strings;
    try {
      const read = zipReader(await file.arrayBuffer());
      const rootRels = parseXml(await read("_rels/.rels"));
      const bookPath = relatedPath(tags(rootRels, "Relationship").find((tag) => tag.getAttribute("Type")?.endsWith("/officeDocument")));
      const split = bookPath.lastIndexOf("/") + 1;
      const book = parseXml(await read(bookPath));
      const bookRels = parseXml(await read(bookPath.slice(0, split) + "_rels/" + bookPath.slice(split) + ".rels"));
      const sheets = tags(book, "sheet");
      const dataSheet = sheets.find((tag) => tag.getAttribute("name")?.toLowerCase() === "sheet1") ?? sheets[0];
      const id = [...dataSheet?.attributes ?? []].find(({ localName }) => localName === "id")?.value;
      const relations = tags(bookRels, "Relationship");
      const sheetRel = relations.find((tag) => id && tag.getAttribute("Id") === id);
      sheet = parseXml(await read(relatedPath(sheetRel, bookPath)));
      if (!tags(sheet, "sheetData").length) throw invalidWorkbook();
      const stringRel = relations.find((tag) => tag.getAttribute("Type")?.endsWith("/sharedStrings"));
      strings = stringRel ? tags(parseXml(await read(relatedPath(stringRel, bookPath))), "si").map(richText) : [];
    } catch {
      throw invalidWorkbook();
    }
    return worksheetRows(sheet, strings);
  }

  return { makeWorkbook, readWorkbook, readBindings };
})();
