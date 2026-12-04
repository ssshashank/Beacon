/**
 * @function normalizePath
 * @arg path - Raw URL pathname (may include trailing slashes).
 * @purpose Strips trailing slashes so route comparisons are consistent.
 * @return Normalized path, or "/" when the path is empty after trimming.
 */
function normalizePath(path: string): string {
  const trimmed = path.replace(/\/+$/, '');
  return trimmed || '/';
}

/**
 * @function isSidebarRouteActive
 * @arg pathname - Current browser pathname (e.g. /containers/containerID).
 * @arg route - Sidebar link path to test (e.g. /containers/containerID or /containers).
 * @purpose Returns whether the sidebar item should stay highlighted on nested routes,
 *   without sibling routes stealing active state.
 * @return true when the sidebar link should appear active.
 */
function isSidebarRouteActive(pathname: string, route: string): boolean {
  const current = normalizePath(pathname);
  const target = normalizePath(route);

  if (target === '/images') {
    return current === '/images' || current.startsWith("/images/");
  }

  if (target === '/containers') {
    return current === '/containers' || current.startsWith("/containers/");
  }

  if (target === '/volumes') {
    return current === '/volumes' || current.startsWith("/volumes/");
  }

  if (target === '/networks') {
    return current === '/networks' || current.startsWith("/networks/");
  }

  return current === target || current.startsWith(`${target}/`);
}

// Extracts the decoded resource ID from a detail path (e.g. "/containers/abc" -> "abc").
function getActiveRouteResourceId(pathname: string, baseRoute: string): string | null {
  const current = normalizePath(pathname);
  const base = normalizePath(baseRoute);
  if (!current.startsWith(`${base}/`)) return null;

  const segment = current.slice(base.length + 1).split('/')[0];
  return segment ? decodeURIComponent(segment) : null;
}

// Matches two Docker IDs (exact match, or 12+ char short/full ID prefix match unless exactOnly).
function isMatchingResourceId(idA: string, idB: string, exactOnly = false): boolean {
  if (!idA || !idB) return false;
  if (idA === idB) return true;
  if (exactOnly) return false;

  const normA = idA.replace(/^sha256:/, "");
  const normB = idB.replace(/^sha256:/, "");
  if (normA === normB) return true;
  if (normA.length >= 12 && normB.length >= 12) {
    return normA.startsWith(normB) || normB.startsWith(normA);
  }
  return false;
}

// Clears inspect cache and navigates to baseRoute if the current URL shows a deleted resource.
function redirectIfViewingDeletedResource(options: {
  pathname: string;
  baseRoute: string;
  deletedIds: string[];
  revalidateInspect: (activeId: string) => void;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
  exactOnly?: boolean;
}): void {
  const activeId = getActiveRouteResourceId(options.pathname, options.baseRoute);
  if (!activeId) return;

  if (options.deletedIds.some((id) => isMatchingResourceId(id, activeId, options.exactOnly))) {
    options.revalidateInspect(activeId);
    options.navigate(options.baseRoute, { replace: true });
  }
}

export {
  getActiveRouteResourceId,
  isMatchingResourceId,
  isSidebarRouteActive,
  normalizePath,
  redirectIfViewingDeletedResource,
};
