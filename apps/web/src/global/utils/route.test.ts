import { describe, expect, it, vi } from "vitest";
import {
  getActiveRouteResourceId,
  isMatchingResourceId,
  redirectIfViewingDeletedResource,
} from "./route";

describe("getActiveRouteResourceId", () => {
  it("extracts decoded resource id from detail route", () => {
    expect(getActiveRouteResourceId("/containers/abc123def456", "/containers")).toBe("abc123def456");
    expect(getActiveRouteResourceId("/volumes/my%20volume/", "/volumes")).toBe("my volume");
  });

  it("returns null on index or unrelated routes", () => {
    expect(getActiveRouteResourceId("/containers", "/containers")).toBeNull();
    expect(getActiveRouteResourceId("/containers/", "/containers")).toBeNull();
    expect(getActiveRouteResourceId("/images/abc123", "/containers")).toBeNull();
  });
});

describe("isMatchingResourceId", () => {
  it("matches identical IDs and 12+ char short/full Docker IDs (with or without sha256:)", () => {
    const fullId = "51c5a7f5a23639a9d9bc34719bd3c3e64f88e48ba89df90ba870140a98010d48";
    const shortId = "51c5a7f5a236";

    expect(isMatchingResourceId(fullId, fullId)).toBe(true);
    expect(isMatchingResourceId(fullId, shortId)).toBe(true);
    expect(isMatchingResourceId(shortId, fullId)).toBe(true);
    expect(isMatchingResourceId(`sha256:${fullId}`, shortId)).toBe(true);
  });

  it("respects exactOnly for named resources like volumes", () => {
    expect(isMatchingResourceId("my_volume_data", "my_volume_data_backup", true)).toBe(false);
    expect(isMatchingResourceId("my_volume_data", "my_volume_data", true)).toBe(true);
  });

  it("does not match different or empty IDs", () => {
    expect(isMatchingResourceId("", "51c5a7f5a236")).toBe(false);
    expect(isMatchingResourceId("abc123", "abc123def456")).toBe(false);
    expect(isMatchingResourceId("51c5a7f5a236", "999999999999")).toBe(false);
  });
});

describe("redirectIfViewingDeletedResource", () => {
  it("revalidates and redirects when the active resource is deleted", () => {
    const revalidateInspect = vi.fn();
    const navigate = vi.fn();

    redirectIfViewingDeletedResource({
      pathname: "/images/sha256:51c5a7f5a23639a9d9bc34719bd3c3e64f88e48ba89df90ba870140a98010d48",
      baseRoute: "/images",
      deletedIds: ["51c5a7f5a236"],
      revalidateInspect,
      navigate,
    });

    expect(revalidateInspect).toHaveBeenCalledWith(
      "sha256:51c5a7f5a23639a9d9bc34719bd3c3e64f88e48ba89df90ba870140a98010d48"
    );
    expect(navigate).toHaveBeenCalledWith("/images", { replace: true });
  });

  it("does nothing when viewing a different resource", () => {
    const revalidateInspect = vi.fn();
    const navigate = vi.fn();

    redirectIfViewingDeletedResource({
      pathname: "/volumes/active_vol",
      baseRoute: "/volumes",
      deletedIds: ["active_vol_extra"],
      revalidateInspect,
      navigate,
      exactOnly: true,
    });

    expect(revalidateInspect).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
