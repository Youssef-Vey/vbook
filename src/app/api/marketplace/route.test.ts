import { beforeEach, describe, expect, it, vi } from "vitest";

const sessionMock = vi.hoisted(() => ({
  userId: null as string | null,
}));
const serviceMock = vi.hoisted(() => ({
  browseListings: vi.fn(),
  createListing: vi.fn(),
  getListing: vi.fn(),
  updateListing: vi.fn(),
  deleteListing: vi.fn(),
  setFavorite: vi.fn(),
  myListings: vi.fn(),
  favoriteListings: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getSessionUserId: vi.fn(async () => sessionMock.userId),
}));
vi.mock("@/lib/marketplace/service", () => serviceMock);

import { GET as browseRoute, POST as createRoute } from "./route";
import {
  DELETE as deleteRoute,
  GET as getRoute,
  PATCH as patchRoute,
} from "./[id]/route";
import { POST as favoriteRoute } from "./[id]/favorite/route";
import { GET as mineRoute } from "./mine/route";
import { GET as favoritesRoute } from "./favorites/route";
import { MarketplaceError } from "@/lib/marketplace/errors";

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/marketplace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const params = { params: Promise.resolve({ id: "listing-1" }) };

beforeEach(() => {
  sessionMock.userId = null;
  for (const fn of Object.values(serviceMock)) fn.mockReset();
});

describe("marketplace API auth", () => {
  it("rejects every endpoint when signed out", async () => {
    const req = () => new Request("http://localhost/api/marketplace");
    expect((await browseRoute(req())).status).toBe(401);
    expect((await createRoute(jsonRequest({}))).status).toBe(401);
    expect((await getRoute(req(), params)).status).toBe(401);
    expect((await patchRoute(jsonRequest({}), params)).status).toBe(401);
    expect((await deleteRoute(req(), params)).status).toBe(401);
    expect((await favoriteRoute(req(), params)).status).toBe(401);
    expect((await mineRoute()).status).toBe(401);
    expect((await favoritesRoute()).status).toBe(401);
    for (const fn of Object.values(serviceMock)) {
      expect(fn).not.toHaveBeenCalled();
    }
  });

  it("passes browse filters through for a signed-in user", async () => {
    sessionMock.userId = "user-1";
    serviceMock.browseListings.mockResolvedValue([]);
    const res = await browseRoute(
      new Request(
        "http://localhost/api/marketplace?q=book&category=BOOKS&sort=priceAsc",
      ),
    );
    expect(res.status).toBe(200);
    expect(serviceMock.browseListings).toHaveBeenCalledWith("user-1", {
      q: "book",
      category: "BOOKS",
      sort: "priceAsc",
      limit: undefined,
      offset: undefined,
    });
  });

  it("maps MarketplaceError to its status + code", async () => {
    sessionMock.userId = "user-1";
    serviceMock.createListing.mockRejectedValue(
      new MarketplaceError("invalid-price", "Bad price", 400),
    );
    const res = await createRoute(jsonRequest({ price: 0 }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "Bad price",
      code: "invalid-price",
    });
  });
});
