import { describe, expect, it } from "vitest";
import {
  parseUploadFolder,
  validateUpload,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
} from "@/lib/storage";

describe("validateUpload", () => {
  it("accepts a small JPEG image", () => {
    expect(
      validateUpload({ name: "photo.jpg", type: "image/jpeg", size: 1024 }),
    ).toEqual({ ok: true, kind: "image" });
  });

  it("accepts png, webp and gif images", () => {
    for (const [name, type] of [
      ["a.png", "image/png"],
      ["a.webp", "image/webp"],
      ["a.gif", "image/gif"],
    ] as const) {
      expect(validateUpload({ name, type, size: 100 })).toEqual({
        ok: true,
        kind: "image",
      });
    }
  });

  it("accepts mp4 and webm videos", () => {
    for (const [name, type] of [
      ["v.mp4", "video/mp4"],
      ["v.webm", "video/webm"],
    ] as const) {
      expect(validateUpload({ name, type, size: 100 })).toEqual({
        ok: true,
        kind: "video",
      });
    }
  });

  it("rejects unsupported types (pdf, zip, svg, audio)", () => {
    for (const [name, type] of [
      ["doc.pdf", "application/pdf"],
      ["archive.zip", "application/zip"],
      ["img.svg", "image/svg+xml"],
      ["song.mp3", "audio/mpeg"],
    ] as const) {
      const result = validateUpload({ name, type, size: 100 });
      expect(result.ok).toBe(false);
      expect((result as { reason: string }).reason).toMatch(/Unsupported file type/);
    }
  });

  it("rejects images over 10 MB", () => {
    const result = validateUpload({
      name: "big.jpg",
      type: "image/jpeg",
      size: MAX_IMAGE_BYTES + 1,
    });
    expect(result.ok).toBe(false);
    expect((result as { reason: string }).reason).toMatch(/10 MB/);
  });

  it("accepts an image exactly at 10 MB", () => {
    expect(
      validateUpload({ name: "edge.jpg", type: "image/jpeg", size: MAX_IMAGE_BYTES }),
    ).toEqual({ ok: true, kind: "image" });
  });

  it("rejects videos over 50 MB", () => {
    const result = validateUpload({
      name: "big.mp4",
      type: "video/mp4",
      size: MAX_VIDEO_BYTES + 1,
    });
    expect(result.ok).toBe(false);
    expect((result as { reason: string }).reason).toMatch(/50 MB/);
  });

  it("rejects empty files", () => {
    expect(
      validateUpload({ name: "empty.jpg", type: "image/jpeg", size: 0 }).ok,
    ).toBe(false);
  });

  it("falls back to the file extension when the MIME type is empty", () => {
    expect(validateUpload({ name: "photo.png", type: "", size: 100 })).toEqual({
      ok: true,
      kind: "image",
    });
    expect(validateUpload({ name: "clip.mp4", type: "", size: 100 })).toEqual({
      ok: true,
      kind: "video",
    });
    expect(validateUpload({ name: "notes.txt", type: "", size: 100 }).ok).toBe(false);
  });
});

describe("parseUploadFolder", () => {
  it("defaults to posts when the field is missing or empty", () => {
    expect(parseUploadFolder(null)).toBe("posts");
    expect(parseUploadFolder(undefined)).toBe("posts");
    expect(parseUploadFolder("")).toBe("posts");
    expect(parseUploadFolder("   ")).toBe("posts");
  });

  it("accepts exactly posts, avatars, covers and marketplace", () => {
    expect(parseUploadFolder("posts")).toBe("posts");
    expect(parseUploadFolder("avatars")).toBe("avatars");
    expect(parseUploadFolder("covers")).toBe("covers");
    expect(parseUploadFolder("marketplace")).toBe("marketplace");
    expect(parseUploadFolder(" avatars ")).toBe("avatars");
  });

  it("rejects arbitrary paths and other folders", () => {
    for (const bad of [
      "../avatars",
      "avatars/../../etc",
      "posts/123",
      "admin",
      "POSTS",
      123,
      {},
    ]) {
      expect(parseUploadFolder(bad)).toBeNull();
    }
  });
});
