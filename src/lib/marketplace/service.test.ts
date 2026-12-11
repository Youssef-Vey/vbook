import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Marketplace service tests against an in-memory fake of the Prisma
 * client (auth is the routes' job; the service takes a userId). The
 * fake mimics the exact query shapes service.ts uses, so validation,
 * ownership, moderator removal, favorites and browse filtering are all
 * exercised without a live database.
 */

interface FakeUser {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string | null;
  department: string | null;
  role: string;
  adminScopes: string[];
}
interface FakeListing {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  price: number;
  category: string;
  condition: string;
  photos: string[];
  status: string;
  createdAt: Date;
  updatedAt: Date;
}
interface FakeFavorite {
  id: string;
  userId: string;
  listingId: string;
  createdAt: Date;
}

const store = vi.hoisted(() => ({
  users: new Map<string, FakeUser>(),
  listings: new Map<string, FakeListing>(),
  favorites: [] as FakeFavorite[],
  audit: [] as Record<string, unknown>[],
  seq: 0,
}));

vi.mock("@/lib/db", () => {
  const clone = <T,>(value: T): T => structuredClone(value);

  function sellerOf(listing: FakeListing) {
    const u = store.users.get(listing.sellerId)!;
    return {
      id: u.id,
      name: u.name,
      username: u.username,
      avatarUrl: u.avatarUrl,
      department: u.department,
    };
  }
  function withSeller(listing: FakeListing) {
    return { ...clone(listing), seller: sellerOf(listing) };
  }

  function matchesValue(actual: unknown, expected: unknown): boolean {
    if (expected && typeof expected === "object") {
      const e = expected as Record<string, unknown>;
      if (Array.isArray(e.in)) return e.in.includes(actual);
      if (typeof e.contains === "string") {
        return (
          typeof actual === "string" &&
          actual.toLowerCase().includes(e.contains.toLowerCase())
        );
      }
    }
    return actual === expected;
  }

  function matchesListing(
    listing: FakeListing,
    where: Record<string, unknown> = {},
  ): boolean {
    for (const [key, expected] of Object.entries(where)) {
      if (key === "OR") {
        const options = expected as Record<string, unknown>[];
        if (!options.some((o) => matchesListing(listing, o))) return false;
        continue;
      }
      const actual = (listing as unknown as Record<string, unknown>)[key];
      if (!matchesValue(actual, expected)) return false;
    }
    return true;
  }

  function sortRows<T extends Record<string, unknown>>(
    rows: T[],
    orderBy: Record<string, string>[] = [],
  ): T[] {
    return [...rows].sort((a, b) => {
      for (const spec of orderBy) {
        const [field, dir] = Object.entries(spec)[0];
        const av = a[field] as number | Date;
        const bv = b[field] as number | Date;
        const cmp =
          av instanceof Date && bv instanceof Date
            ? av.getTime() - bv.getTime()
            : Number(av) - Number(bv);
        if (cmp !== 0) return dir === "desc" ? -cmp : cmp;
      }
      return 0;
    });
  }

  return {
    db: {
      user: {
        findUnique: async ({
          where,
        }: {
          where: { id: string };
        }) => {
          const u = store.users.get(where.id);
          return u ? { role: u.role, adminScopes: [...u.adminScopes] } : null;
        },
      },
      listing: {
        findMany: async (args: {
          where?: Record<string, unknown>;
          orderBy?: Record<string, string>[];
          take?: number;
          skip?: number;
        }) => {
          let rows = [...store.listings.values()].filter((l) =>
            matchesListing(l, args.where),
          );
          rows = sortRows(
            rows as unknown as Record<string, unknown>[],
            args.orderBy,
          ) as unknown as FakeListing[];
          const start = args.skip ?? 0;
          rows = rows.slice(start, start + (args.take ?? rows.length));
          return rows.map(withSeller);
        },
        findUnique: async ({ where }: { where: { id: string } }) => {
          const row = store.listings.get(where.id);
          return row ? withSeller(row) : null;
        },
        create: async ({
          data,
        }: {
          data: Omit<FakeListing, "id" | "status" | "createdAt" | "updatedAt">;
        }) => {
          const now = new Date(Date.now() + ++store.seq * 1000);
          const row: FakeListing = {
            ...clone(data),
            id: `listing-${store.seq}`,
            status: "ACTIVE",
            createdAt: now,
            updatedAt: now,
          };
          store.listings.set(row.id, row);
          return withSeller(row);
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<FakeListing>;
        }) => {
          const row = store.listings.get(where.id)!;
          Object.assign(row, clone(data), { updatedAt: new Date() });
          return withSeller(row);
        },
        delete: async ({ where }: { where: { id: string } }) => {
          const row = store.listings.get(where.id)!;
          store.listings.delete(where.id);
          store.favorites = store.favorites.filter(
            (f) => f.listingId !== where.id,
          );
          return clone(row);
        },
      },
      listingFavorite: {
        findMany: async (args: {
          where: {
            userId: string;
            listing?: { status: { in: string[] } };
          };
          orderBy?: Record<string, string>[];
          include?: unknown;
          select?: unknown;
        }) => {
          let rows = store.favorites.filter(
            (f) => f.userId === args.where.userId,
          );
          if (args.where.listing) {
            const allowed = args.where.listing.status.in;
            rows = rows.filter((f) => {
              const listing = store.listings.get(f.listingId);
              return listing && allowed.includes(listing.status);
            });
          }
          rows = sortRows(
            rows as unknown as Record<string, unknown>[],
            args.orderBy,
          ) as unknown as FakeFavorite[];
          if (args.include) {
            return rows.map((f) => ({
              ...clone(f),
              listing: withSeller(store.listings.get(f.listingId)!),
            }));
          }
          return rows.map((f) => ({ listingId: f.listingId }));
        },
        upsert: async ({
          create,
        }: {
          create: { userId: string; listingId: string };
        }) => {
          const existing = store.favorites.find(
            (f) => f.userId === create.userId && f.listingId === create.listingId,
          );
          if (existing) return clone(existing);
          const row: FakeFavorite = {
            id: `fav-${++store.seq}`,
            ...create,
            createdAt: new Date(Date.now() + store.seq * 1000),
          };
          store.favorites.push(row);
          return clone(row);
        },
        deleteMany: async ({
          where,
        }: {
          where: { userId: string; listingId: string };
        }) => {
          const before = store.favorites.length;
          store.favorites = store.favorites.filter(
            (f) =>
              !(f.userId === where.userId && f.listingId === where.listingId),
          );
          return { count: before - store.favorites.length };
        },
      },
      auditLog: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          store.audit.push(clone(data));
          return { id: `audit-${store.audit.length}`, ...clone(data) };
        },
      },
    },
  };
});

import {
  browseListings,
  createListing,
  deleteListing,
  favoriteListings,
  getListing,
  myListings,
  setFavorite,
  updateListing,
} from "./service";
import { MarketplaceError } from "./errors";

const PHOTO = "https://example.supabase.co/storage/v1/object/public/vbook-media/marketplace/u1/a.jpg";

function seedUser(
  id: string,
  role = "STUDENT",
  adminScopes: string[] = [],
): void {
  store.users.set(id, {
    id,
    name: `User ${id}`,
    username: id,
    avatarUrl: null,
    department: "Science",
    role,
    adminScopes,
  });
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    title: "Casio calculator",
    description: "Works perfectly",
    price: 120,
    category: "ELECTRONICS",
    condition: "GOOD",
    photos: [PHOTO],
    ...overrides,
  };
}

beforeEach(() => {
  store.users.clear();
  store.listings.clear();
  store.favorites = [];
  store.audit = [];
  store.seq = 0;
  seedUser("seller");
  seedUser("buyer");
  seedUser("mod", "ADMIN", ["content.moderate"]);
  seedUser("plain-admin", "ADMIN", []);
  seedUser("owner-admin", "SUPER_ADMIN", []);
});

describe("createListing validation", () => {
  it("creates a listing with seller + flags", async () => {
    const listing = await createListing("seller", validBody());
    expect(listing.status).toBe("ACTIVE");
    expect(listing.price).toBe(120);
    expect(listing.isMine).toBe(true);
    expect(listing.seller.username).toBe("seller");
    expect(listing.seller.department).toBe("Science");
  });

  it.each([
    [{ title: "ab" }, "invalid-title"],
    [{ title: "x".repeat(81) }, "invalid-title"],
    [{ description: "x".repeat(2001) }, "invalid-description"],
    [{ price: 0 }, "invalid-price"],
    [{ price: -5 }, "invalid-price"],
    [{ price: 12.5 }, "invalid-price"],
    [{ price: "120" }, "invalid-price"],
    [{ category: "CARS" }, "invalid-category"],
    [{ condition: "BROKEN" }, "invalid-condition"],
    [{ photos: [] }, "invalid-photos"],
    [{ photos: Array(6).fill(PHOTO).map((p, i) => `${p}?${i}`) }, "invalid-photos"],
    [{ photos: ["http://insecure.example/a.jpg"] }, "invalid-photos"],
    [{ photos: ["not a url"] }, "invalid-photos"],
  ])("rejects %o with %s", async (overrides, code) => {
    await expect(
      createListing("seller", validBody(overrides)),
    ).rejects.toMatchObject({ code, status: 400 });
  });
});

describe("browse", () => {
  it("excludes sold and removed, filters by category/search, sorts by price", async () => {
    const cheap = await createListing(
      "seller",
      validBody({ title: "Math book", price: 50, category: "BOOKS" }),
    );
    const pricey = await createListing(
      "seller",
      validBody({ title: "Tablet", price: 900 }),
    );
    const sold = await createListing(
      "seller",
      validBody({ title: "Old phone", price: 300 }),
    );
    await updateListing("seller", sold.id, { status: "SOLD" });
    const removed = await createListing(
      "seller",
      validBody({ title: "Spam item", price: 10 }),
    );
    await deleteListing("mod", removed.id);

    const all = await browseListings("buyer", {});
    expect(all.map((l) => l.id).sort()).toEqual([cheap.id, pricey.id].sort());

    const books = await browseListings("buyer", { category: "BOOKS" });
    expect(books.map((l) => l.id)).toEqual([cheap.id]);

    const search = await browseListings("buyer", { q: "TABLET" });
    expect(search.map((l) => l.id)).toEqual([pricey.id]);

    const asc = await browseListings("buyer", { sort: "priceAsc" });
    expect(asc.map((l) => l.price)).toEqual([50, 900]);
    const desc = await browseListings("buyer", { sort: "priceDesc" });
    expect(desc.map((l) => l.price)).toEqual([900, 50]);
  });
});

describe("ownership + moderation", () => {
  it("only the owner can edit, mark sold, or delete", async () => {
    const listing = await createListing("seller", validBody());
    await expect(
      updateListing("buyer", listing.id, { price: 1 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(deleteListing("buyer", listing.id)).rejects.toMatchObject({
      status: 403,
    });

    const sold = await updateListing("seller", listing.id, {
      status: "SOLD",
    });
    expect(sold.status).toBe("SOLD");
    const back = await updateListing("seller", listing.id, {
      status: "ACTIVE",
      price: 100,
    });
    expect(back.status).toBe("ACTIVE");
    expect(back.price).toBe(100);

    await expect(
      updateListing("seller", listing.id, { status: "REMOVED" }),
    ).rejects.toMatchObject({ code: "invalid-status" });

    const result = await deleteListing("seller", listing.id);
    expect(result).toEqual({ deleted: true, removed: false });
    await expect(getListing("seller", listing.id)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("content.moderate admin removes softly + audit; plain admin cannot", async () => {
    const listing = await createListing("seller", validBody());
    await expect(
      deleteListing("plain-admin", listing.id),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      updateListing("mod", listing.id, { price: 1 }),
    ).rejects.toMatchObject({ status: 403 });

    const result = await deleteListing("mod", listing.id);
    expect(result).toEqual({ deleted: false, removed: true });
    expect(store.audit).toHaveLength(1);
    expect(store.audit[0]).toMatchObject({
      actorId: "mod",
      action: "CONTENT_REMOVED",
      targetType: "Listing",
      targetId: listing.id,
    });

    // Invisible to seller/buyer, visible to moderators.
    await expect(getListing("seller", listing.id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(getListing("buyer", listing.id)).rejects.toMatchObject({
      status: 404,
    });
    const asMod = await getListing("mod", listing.id);
    expect(asMod.status).toBe("REMOVED");
    expect(asMod.canModerate).toBe(true);
    const asSuper = await getListing("owner-admin", listing.id);
    expect(asSuper.canModerate).toBe(true);
  });

  it("PATCH status REMOVED works for moderators too", async () => {
    const listing = await createListing("seller", validBody());
    const updated = await updateListing("owner-admin", listing.id, {
      status: "REMOVED",
    });
    expect(updated.status).toBe("REMOVED");
    expect(store.audit).toHaveLength(1);
  });
});

describe("favorites + my listings", () => {
  it("toggles favorites idempotently and lists them", async () => {
    const listing = await createListing("seller", validBody());
    expect(await setFavorite("buyer", listing.id, true)).toEqual({
      isFavorite: true,
    });
    expect(await setFavorite("buyer", listing.id, true)).toEqual({
      isFavorite: true,
    });
    const favs = await favoriteListings("buyer");
    expect(favs.map((l) => l.id)).toEqual([listing.id]);
    expect(favs[0].isFavorite).toBe(true);

    const browsed = await browseListings("buyer", {});
    expect(browsed[0].isFavorite).toBe(true);

    expect(await setFavorite("buyer", listing.id, false)).toEqual({
      isFavorite: false,
    });
    expect(await favoriteListings("buyer")).toEqual([]);
  });

  it("cannot favorite a removed listing", async () => {
    const listing = await createListing("seller", validBody());
    await deleteListing("mod", listing.id);
    await expect(setFavorite("buyer", listing.id, true)).rejects.toBeInstanceOf(
      MarketplaceError,
    );
  });

  it("my listings include sold but not removed", async () => {
    const a = await createListing("seller", validBody({ title: "Item A" }));
    const b = await createListing("seller", validBody({ title: "Item B" }));
    const c = await createListing("seller", validBody({ title: "Item C" }));
    await updateListing("seller", b.id, { status: "SOLD" });
    await deleteListing("mod", c.id);
    const mine = await myListings("seller");
    expect(mine.map((l) => l.id).sort()).toEqual([a.id, b.id].sort());
  });
});
