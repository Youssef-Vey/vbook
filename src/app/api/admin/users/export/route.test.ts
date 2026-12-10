import { describe, expect, it, vi, beforeEach } from "vitest";

// Route under test needs an admin session (Auth.js) and the database.
// Both are mocked: auth() returns the session, db.user.findUnique returns
// the stored scopes (SUPER_ADMIN gets every scope), db.user.findMany
// returns canned users. No live database is touched.
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

vi.mock("@/lib/db", () => ({
  db: {
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { resetRateLimits } from "@/lib/rate-limit";
import { publicUserSelect } from "@/lib/admin";
import { CSV_HEADERS, EXPORT_MAX_ROWS, GET } from "./route";

const mockAuth = vi.mocked(auth);
const mockFindUnique = vi.mocked(db.user.findUnique);
const mockFindMany = vi.mocked(db.user.findMany);

const fakeUsers = [
  {
    id: "u1",
    name: "Jane Doe",
    username: "janedoe",
    email: "jane@school.edu",
    emailVerified: null,
    schoolId: null,
    className: "10B",
    department: "Science",
    role: "STUDENT",
    status: "ACTIVE",
    adminScopes: [],
    bio: null,
    avatarUrl: null,
    coverUrl: null,
    privacy: "PUBLIC",
    createdAt: new Date("2026-12-10T08:00:00.000Z"),
    updatedAt: new Date("2026-12-10T08:00:00.000Z"),
  },
  {
    id: "u2",
    // Comma + quotes in the name: the CSV must escape this row.
    name: 'Youssef, "The Boss"',
    username: "youssef",
    email: "youssef@school.edu",
    emailVerified: null,
    schoolId: null,
    className: null,
    department: "Mathematics",
    role: "STUDENT",
    status: "PENDING",
    adminScopes: [],
    bio: null,
    avatarUrl: null,
    coverUrl: null,
    privacy: "PUBLIC",
    createdAt: new Date("2026-12-10T09:30:00.000Z"),
    updatedAt: new Date("2026-12-10T09:30:00.000Z"),
  },
] as never;

function superAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-1", role: "SUPER_ADMIN" },
  } as never);
  mockFindUnique.mockResolvedValue({ adminScopes: [] } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
});

describe("GET /api/admin/users/export", () => {
  it("returns all matching users as a CSV attachment with the right header", async () => {
    superAdminSession();
    mockFindMany.mockResolvedValue(fakeUsers);

    const res = await GET(
      new Request("http://localhost/api/admin/users/export")
    );

    // res.text() decodes UTF-8 and strips a leading BOM by spec, so check
    // the BOM on the raw bytes instead.
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const body = new TextDecoder().decode(bytes);

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/csv");
    const today = new Date().toISOString().slice(0, 10);
    expect(res.headers.get("Content-Disposition")).toBe(
      `attachment; filename="veebook-users-${today}.csv"`
    );
    // TextDecoder strips the BOM it just verified above, so the first
    // decoded line is the plain header row.
    const lines = body.split("\r\n");
    expect(lines[0]).toBe([...CSV_HEADERS].join(","));
    expect(body).toContain("Jane Doe,janedoe,jane@school.edu,Science,10B,STUDENT,ACTIVE,2026-12-10T08:00:00.000Z");
    expect(body).toContain(
      '"Youssef, ""The Boss""",youssef,youssef@school.edu,Mathematics,,STUDENT,PENDING,2026-12-10T09:30:00.000Z'
    );
    // passwordHash must never appear in the file, in any form.
    expect(body).not.toContain("passwordHash");
    expect(body).not.toContain("secret");
  });

  it("queries every matching row (no pagination) with the public select only", async () => {
    superAdminSession();
    mockFindMany.mockResolvedValue([]);

    await GET(new Request("http://localhost/api/admin/users/export"));

    expect(mockFindMany).toHaveBeenCalledTimes(1);
    expect(mockFindMany).toHaveBeenCalledWith({
      where: {},
      select: publicUserSelect,
      orderBy: { createdAt: "desc" },
      take: EXPORT_MAX_ROWS,
    });
    expect(EXPORT_MAX_ROWS).toBe(5000);
  });

  it("applies the same filters as the users list", async () => {
    superAdminSession();
    mockFindMany.mockResolvedValue([]);

    await GET(
      new Request(
        "http://localhost/api/admin/users/export?q=youssef&role=STUDENT&status=PENDING&className=AAOC"
      )
    );

    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          role: "STUDENT",
          status: "PENDING",
          className: { contains: "AAOC", mode: "insensitive" },
          OR: [
            { name: { contains: "youssef", mode: "insensitive" } },
            { username: { contains: "youssef", mode: "insensitive" } },
            { email: { contains: "youssef", mode: "insensitive" } },
          ],
        },
      })
    );
  });

  it("rejects an invalid filter value with 400", async () => {
    superAdminSession();

    const res = await GET(
      new Request("http://localhost/api/admin/users/export?role=NOPE")
    );

    expect(res.status).toBe(400);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("rejects a non-admin (STUDENT) with 403", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "s1", role: "STUDENT" },
    } as never);

    const res = await GET(
      new Request("http://localhost/api/admin/users/export")
    );

    expect(res.status).toBe(403);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("rejects an unauthenticated caller with 401", async () => {
    mockAuth.mockResolvedValue(null as never);

    const res = await GET(
      new Request("http://localhost/api/admin/users/export")
    );

    expect(res.status).toBe(401);
    expect(mockFindMany).not.toHaveBeenCalled();
  });
});
