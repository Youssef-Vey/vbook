import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  isSafeHttpUrl,
  sanitizeInput,
  securityHeaders,
} from "@/lib/security";

describe("sanitizeInput", () => {
  it("strips script blocks including their contents", () => {
    expect(
      sanitizeInput('hello <script>alert("x")</script> world')
    ).toBe("hello world");
    expect(
      sanitizeInput('<SCRIPT SRC="evil.js"></SCRIPT>ok')
    ).toBe("ok");
  });

  it("strips every remaining HTML tag (allowlist: no HTML allowed)", () => {
    expect(sanitizeInput("<b>bold</b> and <a href='https://x'>link</a>")).toBe(
      "bold and link"
    );
    expect(sanitizeInput("<img src=x onerror=alert(1)>pic")).toBe("pic");
  });

  it("removes javascript: schemes and inline event handlers", () => {
    expect(sanitizeInput("javascript:alert(1)")).toBe("alert(1)");
    expect(sanitizeInput('<div onmouseover="steal()">hover</div>')).toBe("hover");
  });

  it("leaves plain text untouched and trims whitespace", () => {
    expect(sanitizeInput("  hello world  ")).toBe("hello world");
    expect(sanitizeInput("")).toBe("");
  });
});

describe("escapeHtml", () => {
  it("escapes the five HTML-special characters", () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#x27;&lt;/a&gt;"
    );
  });
});

describe("isSafeHttpUrl", () => {
  it("accepts http(s) and rejects javascript:/relative URLs", () => {
    expect(isSafeHttpUrl("https://example.com/logo.png")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3000/x")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("/relative/path")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>")).toBe(false);
  });
});

describe("securityHeaders", () => {
  it("includes the core hardening headers", () => {
    const headers = securityHeaders();
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Content-Security-Policy"]).toContain("default-src 'self'");
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Strict-Transport-Security"]).toContain("max-age=63072000");
  });
});
