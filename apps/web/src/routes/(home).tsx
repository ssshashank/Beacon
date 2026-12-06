import { createEffect, createMemo, Show } from "solid-js";
import { Dynamic } from "@solidjs/web";
import { revalidate, RouteSectionProps, useLocation, useNavigate } from "@solidjs/router";
import { Breadcrumb } from "../global/components/_common/breadcrumb";
import { ChevronLeftIcon } from "../global/components/_icons/chevronLeft";
import { Sidebar } from "../global/components/_common/sidebar";
import { HostSwitcher } from "../modules/hosts/components/hostSwitcher";
import ContainersSidebarPanel from "../modules/containers/components/containersPanel";
import { listContainersQuery } from "../modules/containers/queries";
import { listImagesQuery } from "../modules/images/queries";
import { listNetworksQuery } from "../modules/networks/queries";
import { listVolumesQuery } from "../modules/volumes/queries";
import EventStream from "../modules/events/stream";
import { createMediaQuery } from "../global/reactivity/createMediaQuery";
import { getActiveRouteResourceId, isSidebarRouteActive, normalizePath } from "../global/utils/route";
import ImagesSidebarPanel from "../modules/images/components/imagesPanel";
import VolumesSidebarPanel from "../modules/volumes/components/volumesPanel";
import NetworksSidebarPanel from "../modules/networks/components/networksPanel";
import { VolumeIcon } from "../global/components/_icons/volume";
import { ContainerIcon } from "../global/components/_icons/container";
import { LayersIcon } from "../global/components/_icons/layers";
import { NetworkIcons } from "../global/components/_icons/network";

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
  const isDesktop = createMediaQuery("(min-width: 768px)");
  const isActiveRoutes = (path: string) => isSidebarRouteActive(location.pathname, path);
  const mobileListingItem = createMemo(() => {
    const current = normalizePath(location.pathname);
    return _navItems.find((item) => normalizePath(item.navigateTo) === current);
  });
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
          />
          <div class="rounded-md w-full md:w-[calc(100vw-410px)] h-[calc(100vh-20px)] overflow-hidden min-w-0 flex flex-col gap-1 bg-[#151619]">
            <div class="w-[99%] mx-auto flex items-center  py-2  justify-between">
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
            <div class="rounded-md w-full md:w-[calc(100vw-410px)] flex-1 bg-[#151619] overflow-y-auto overflow-x-hidden min-w-0">
              <Show when={!isDesktop() && mobileListingItem()} fallback={props?.children}>
                {(item) => <Dynamic component={item().component} label={item().label ?? ""} />}
              </Show>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
