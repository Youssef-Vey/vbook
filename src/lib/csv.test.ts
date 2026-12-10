import { describe, expect, it } from "vitest";
import { csvEscape, csvRow, toCsv } from "@/lib/csv";

describe("csvEscape", () => {
  it("leaves plain values untouched", () => {
    expect(csvEscape("Jane Doe")).toBe("Jane Doe");
    expect(csvEscape("AAOC")).toBe("AAOC");
    expect(csvEscape("")).toBe("");
  });

  it("turns null and undefined into an empty field", () => {
    expect(csvEscape(null)).toBe("");
    expect(csvEscape(undefined)).toBe("");
  });

  it("quotes fields containing a comma", () => {
    expect(csvEscape("Doe, Jane")).toBe('"Doe, Jane"');
  });

  it("doubles embedded double quotes and wraps the field", () => {
    expect(csvEscape('She said "hi"')).toBe('"She said ""hi"""');
  });

  it("quotes fields containing a newline or carriage return", () => {
    expect(csvEscape("line one\nline two")).toBe('"line one\nline two"');
    expect(csvEscape("a\rb")).toBe('"a\rb"');
  });

  it("quotes a field that needs several escapes at once", () => {
    expect(csvEscape('a, "b"\nc')).toBe('"a, ""b""\nc"');
  });
});

describe("csvRow", () => {
  it("joins escaped fields with commas", () => {
    expect(csvRow(["Jane", "doe, jane", null, "ACTIVE"])).toBe(
      'Jane,"doe, jane",,ACTIVE'
    );
  });
});

describe("toCsv", () => {
  it("builds a BOM + header + rows document with CRLF endings", () => {
    const out = toCsv(
      ["name", "username", "email"],
      [
        ["Jane Doe", "janedoe", "jane@school.edu"],
        ["Youssef, Jr", "youssef", null],
      ]
    );
    expect(out).toBe(
      "\uFEFFname,username,email\r\n" +
        "Jane Doe,janedoe,jane@school.edu\r\n" +
        '"Youssef, Jr",youssef,\r\n'
    );
  });

  it("produces only the header row when there are no rows", () => {
    expect(toCsv(["name", "email"], [])).toBe("\uFEFFname,email\r\n");
  });
});
