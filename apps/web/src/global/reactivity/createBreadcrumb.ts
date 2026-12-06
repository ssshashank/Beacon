import type { Component } from "solid-js";
import { ContainerIcon } from "../components/_icons/container";
import { FileIcon } from "../components/_icons/file";
import { HomeIcon } from "../components/_icons/home";
import { LayersIcon } from "../components/_icons/layers";
import { NetworkIcons } from "../components/_icons/network";
import { VolumeIcon } from "../components/_icons/volume";
import type { IconProps } from "../types";

export interface BreadcrumbRouteEntry {
  name: string;
  icon?: Component<IconProps>;
}

const DEFAULT_ROUTE_CONFIG: Record<string, BreadcrumbRouteEntry> = {
  containers: { name: "Containers", icon: ContainerIcon },
  images: { name: "Images", icon: LayersIcon },
  volumes: { name: "Volumes", icon: VolumeIcon },
  networks: { name: "Networks", icon: NetworkIcons },
};

const RESOURCE_SECTIONS = new Set(["containers", "images", "volumes", "networks"]);

export type BreadcrumbType = {
  title: string;
  href: string;
  icon?: Component<IconProps>;
  /** Whether the crumb is a link: never the current page, nor a path segment with no page of its own. */
  clickable: boolean;
};

export type BreadcrumbOptions = {
  /** False for a path that has no page of its own: its crumb is plain text. */
  isPage?: (href: string) => boolean;
  /** Custom route metadata overrides or additions keyed by path segment. */
  routeConfig?: Record<string, BreadcrumbRouteEntry>;
  /** Include the leading Home crumb (defaults to true). */
  includeHome?: boolean;
};

/** A URL segment as words: "createJob" -> "Create Job", "AISuggestions" -> "AI Suggestions", "talent-pool" -> "Talent Pool". */
function humanizeSegment(segment: string): string {
  return segment
    .replace(/[-_]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function formatResourceIdentifier(raw: string): string {
  const decoded = safeDecode(raw);
  const stripped = decoded.startsWith("sha256:") ? decoded.slice("sha256:".length) : decoded;
  if (/^[a-f0-9]{20,}$/i.test(stripped)) {
    return stripped.slice(0, 12);
  }
  return decoded;
}

/** Generate breadcrumbs from a URL pathname. */
const createBreadcrumb = (pathName?: string, options: BreadcrumbOptions = {}): BreadcrumbType[] => {
  const includeHome = options.includeHome ?? true;
  const config = options.routeConfig
    ? { ...DEFAULT_ROUTE_CONFIG, ...options.routeConfig }
    : DEFAULT_ROUTE_CONFIG;

  if (!pathName || pathName === "/") {
    return includeHome ? [{ title: "Home", href: "/", icon: HomeIcon, clickable: false }] : [];
  }

  const breadcrumbList: BreadcrumbType[] = includeHome
    ? [{ title: "Home", href: "/", icon: HomeIcon, clickable: true }]
    : [];

  let currentPath = "";
  const segments = pathName.split("/").filter(Boolean);

  segments.forEach((item, index) => {
    currentPath += `/${item}`;

    const isNumericId = /^\d+$/.test(item);
    const prevSegment = index > 0 ? segments[index - 1] : "";
    const isResourceId = index > 0 && RESOURCE_SECTIONS.has(prevSegment) && !config[item];

    let title: string;
    if (isNumericId) {
      title = `#${item}`;
    } else if (config[item]?.name) {
      title = config[item].name;
    } else if (isResourceId) {
      title = formatResourceIdentifier(item);
    } else {
      title = humanizeSegment(safeDecode(item));
    }

    const icon = isNumericId || isResourceId ? FileIcon : (config[item]?.icon || FileIcon);

    breadcrumbList.push({
      title,
      href: currentPath,
      icon,
      clickable: options.isPage ? options.isPage(currentPath) : true,
    });
  });

  if (breadcrumbList.length > 0) {
    breadcrumbList[breadcrumbList.length - 1].clickable = false;
  }
  return breadcrumbList;
};

export { createBreadcrumb, humanizeSegment };
