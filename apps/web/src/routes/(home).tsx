import { createEffect, createMemo, lazy, Loading, Show } from "solid-js";
import { Dynamic } from "@solidjs/web";
import { revalidate, RouteSectionProps, useIsRouting, useLocation, useNavigate } from "@solidjs/router";
import { Breadcrumb } from "../global/components/_common/breadcrumb";
import { BeaconLoader } from "../global/components/_common/loader";
import { SidebarPanelSkeleton } from "../global/components/_common/skeleton";
import { ChevronLeftIcon } from "../global/components/_icons/chevronLeft";
import { Sidebar } from "../global/components/_common/sidebar";
import Tooltip from "../global/components/_common/tooltip";
import { HostSwitcher } from "../modules/hosts/components/hostSwitcher";
import { useHostStore } from "../modules/hosts/store";
import { listContainersQuery } from "../modules/containers/queries";
import { listImagesQuery } from "../modules/images/queries";
import { listNetworksQuery } from "../modules/networks/queries";
import { listVolumesQuery } from "../modules/volumes/queries";
import EventStream from "../modules/events/stream";
import { createMediaQuery } from "../global/reactivity/createMediaQuery";
import { getActiveRouteResourceId, isSidebarRouteActive, normalizePath } from "../global/utils/route";
import { VolumeIcon } from "../global/components/_icons/volume";
import { ContainerIcon } from "../global/components/_icons/container";
import { LayersIcon } from "../global/components/_icons/layers";
import { NetworkIcons } from "../global/components/_icons/network";

const ContainersSidebarPanel = lazy(() => import("../modules/containers/components/containersPanel"));
const ImagesSidebarPanel = lazy(() => import("../modules/images/components/imagesPanel"));
const VolumesSidebarPanel = lazy(() => import("../modules/volumes/components/volumesPanel"));
const NetworksSidebarPanel = lazy(() => import("../modules/networks/components/networksPanel"));

const _navItems = [
  {
    id: 'containers',
    label: 'Containers',
    icon: <ContainerIcon size={20} />,
    component: ContainersSidebarPanel,
    navigateTo: '/containers',
  }, {
    id: 'images',
    label: 'Images',
    icon: <LayersIcon size={20} />,
    component: ImagesSidebarPanel,
    navigateTo: '/images',
  }, {
    id: 'volumes',
    label: 'Volumes',
    icon: <VolumeIcon size={20} />,
    component: VolumesSidebarPanel,
    navigateTo: '/volumes',
  }, {
    id: 'networks',
    label: 'Networks',
    icon: <NetworkIcons size={20} />,
    component: NetworksSidebarPanel,
    navigateTo: '/networks',
  }
];

const EVENT_REVALIDATE_KEYS: Record<string, string> = {
  container: listContainersQuery.key,
  image: listImagesQuery.key,
  network: listNetworksQuery.key,
  volume: listVolumesQuery.key,
};

const SYNC_ACTIONS = new Set([
  "create",
  "start",
  "stop",
  "die",
  "pause",
  "unpause",
  "destroy",
  "delete",
  "pull",
  "tag",
  "untag",
  "prune",
  "connect",
  "disconnect",
]);

export default function HomeLayout(props: RouteSectionProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const isRouting = useIsRouting();
  const isDesktop = createMediaQuery("(min-width: 768px)");
  const { switchingHostLabel, serverHealth } = useHostStore();
  const appVersion = () => serverHealth()?.version ?? "0.3.0";
  const isActiveRoutes = (path: string) => isSidebarRouteActive(location.pathname, path);
  const mobileListingItem = createMemo(() => {
    const current = normalizePath(location.pathname);
    return _navItems.find((item) => normalizePath(item.navigateTo) === current);
  });
  const activeMobileListingItem = () => (!isDesktop() ? mobileListingItem() : undefined);
  const mobileDetailSection = createMemo(() =>
    _navItems.find((item) => Boolean(getActiveRouteResourceId(location.pathname, item.navigateTo)))
  );

  // Keep one shared SSE stream open and revalidate module list caches on lifecycle events.
  createEffect(
    () => true,
    () => {
      const disconnect = EventStream.connectDockerEvents();
      const unsubscribe = EventStream.subscribeDockerEvents((data) => {
        const type = (data.Type || data.type || "").toLowerCase();
        const action = (data.Action || data.status || "").toLowerCase();
        const queryKey = EVENT_REVALIDATE_KEYS[type];

        if (queryKey && SYNC_ACTIONS.has(action)) {
          revalidate(queryKey);
        }
      });

      return () => {
        unsubscribe();
        disconnect();
      };
    }
  );

  return (
    <div class="w-screen h-screen mx-auto">
      <div class="w-full h-screen mx-auto px-2.5 py-2.5 md:pr-2.5 md:px-0">
        <div class="flex items-start justify-start w-[calc(100vw-20px)] md:w-[calc(100vw-10px)] h-[calc(100vh-20px)]">
          <Sidebar
            _navItems={_navItems}
            isActiveRoutes={isActiveRoutes}
            footer={
              <Tooltip
                as="div"
                placement="right"
                title={`Beacon v${appVersion()} • ${
                  serverHealth()?.status === "ok"
                    ? "Server healthy"
                    : serverHealth()?.status === "degraded"
                      ? "Active host degraded"
                      : "Checking..."
                }`}
                class="flex flex-col items-center gap-1 py-1.5 text-[10px] font-mono text-neutral-500 hover:text-neutral-300 select-none cursor-default">
                <span
                  class={[
                    "size-1.5 rounded-full",
                    serverHealth()?.status === "ok"
                      ? "bg-emerald-500"
                      : serverHealth()?.status === "degraded"
                        ? "bg-amber-500"
                        : "bg-neutral-600",
                  ]}
                />
                <span>v{appVersion()}</span>
              </Tooltip>
            }
          />
          <div class="w-full md:w-[calc(100vw-410px)] h-[calc(100vh-20px)] overflow-hidden min-w-0 flex flex-col gap-1">
            <div class="rounded-md w-full mx-auto flex items-center  p-2  justify-between bg-[#151619]">
              <Show when={!isDesktop() && mobileDetailSection()} fallback={<Breadcrumb />}>
                {(section) => (
                  <a
                    href={section().navigateTo}
                    aria-label={`Back to ${section().label}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(section().navigateTo);
                    }}
                    class="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer">
                    <ChevronLeftIcon size={15} class="shrink-0" />
                    <span>Back</span>
                  </a>
                )}
              </Show>
              <HostSwitcher/>
            </div>
            <div class="relative rounded-md w-full md:w-[calc(100vw-410px)] flex-1 bg-[#151619] overflow-y-auto overflow-x-hidden min-w-0">
              <Show when={activeMobileListingItem()} keyed fallback={props?.children}>
                {(item) => (
                  <Loading fallback={<div class="p-3"><SidebarPanelSkeleton /></div>}>
                    <Dynamic component={item.component} label={item.label ?? ""} />
                  </Loading>
                )}
              </Show>
              <Show when={isRouting()}>
                <div class="absolute inset-0 z-30 bg-[#151619]/75 backdrop-blur-[1px] flex items-center justify-center">
                  <BeaconLoader size={40} label="Loading..." />
                </div>
              </Show>
            </div>
          </div>
        </div>
      </div>

      <Show when={switchingHostLabel()}>
        <div class="fixed inset-0 z-50 bg-[#0a0a0b]/80 backdrop-blur-[2px] flex items-center justify-center">
          <BeaconLoader size={48} label={switchingHostLabel() ?? "Switching host..."} />
        </div>
      </Show>
    </div>
  );
}
