import { createMemo, lazy, Loading, Show } from "solid-js";
import { useLocation, useParams } from "@solidjs/router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../global/components/_common/tabs";
import { StatusDot } from "../../../global/components/_common/statusDot";
import { Copyable } from "../../../global/components/_common/copyable";
import { NotFoundState } from "../../../global/components/_common/emptyState";
import { ContainerIcon } from "../../../global/components/_icons/container";
import { inspectContainerByIDQuery } from "../../../modules/containers/queries";
import { ContainerStatus } from "../../../modules/containers/constant";
import ContainerNotFound from "../../../modules/containers/components/notFound";

// Lazy initialization
const LazyContainerInfo = lazy(() => import("../../../modules/containers/components/containerInfo"));
const LazyContainerStats = lazy(() => import("../../../modules/containers/components/containerStats"));
const LazyContainerLogs = lazy(() => import("../../../modules/containers/components/containerLogs"));
const LazyContainerFiles = lazy(() => import("../../../modules/containers/components/containerFiles"));
const LazyContainerProcesses = lazy(() => import("../../../modules/containers/components/containerProcesses"));

export default function ContainerByIDScreen() {
  const params = useParams();
  const location: any = useLocation();
  const container = createMemo(() => inspectContainerByIDQuery(params?.id ?? ""));

  return (
    <Show
      when={container()}
      fallback={
        <NotFoundState
          icon={<ContainerIcon size={44} color="#525252" />}
          title="Container Not Found"
          message="The requested container ID does not exist or may have been deleted."
          actionLabel="Back to Containers"
          actionTo="/containers"
        />
      }>
      <main class='w-full h-full p-2 flex flex-col min-w-0'>
      <div class='border-b-[0.03px] border-neutral-700 pb-2 shrink-0 min-w-0'>
        <div class='min-w-0'>
          <div class='flex items-center justify-start gap-3 min-w-0'>
            <StatusDot status={container()?.status as any} size={10} />
            <div class='min-w-0 flex-1'>
              <div class='flex items-center gap-2 min-w-0'>
                <span style={{ color: location?.state?.color }} class='text-md shrink-0'>
                  {location?.state?.container?.name ?? container()?.name}
                </span>
                <span class="text-gray-500 shrink-0">/</span>
                <span class="text-gray-500 truncate min-w-0" title={container()?.image?.name}>
                  {container()?.image?.name}
                </span>
              </div>
              <Copyable
                value={container()?.id}
                iconPosition="end"
                iconSize={16}
                showOnHover={false}
                copyOnRowClick={true}
                class="gap-3"
                textClass="text-xs text-gray-600 truncate"
              />
            </div>
          </div>
        </div>
      </div>
      <div class='flex-1 min-h-0 min-w-0'>
        <div class="h-full flex flex-col min-w-0">
          <Tabs defaultValue="info" >
            <div class='w-fit max-w-full overflow-x-auto'>
              <TabsList style="mt-1 bg-[#0A0A0B] p-1 rounded-md gap-1 w-fit" indicatorStyle="bg-[#3B3B3B80]">
                <TabsTrigger value="info" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Info</span>
                </TabsTrigger>
                <TabsTrigger value="stats" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Stats</span>
                </TabsTrigger>
                <TabsTrigger value="logs" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Logs</span>
                </TabsTrigger>
                <TabsTrigger value="files" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Files</span>
                </TabsTrigger>
                <TabsTrigger value="processes" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Processes</span>
                </TabsTrigger>
              </TabsList>
            </div>
            <div class="mt-2 w-full rounded-md flex-1 min-h-0 min-w-0">
              <TabsContent value="info" class="h-full overflow-y-auto overflow-x-hidden min-w-0">
                <Loading
                  fallback={
                    <div class="h-full flex items-center justify-center text-gray-500">
                      Loading...
                    </div>
                  }>
                  <LazyContainerInfo container={container} />
                </Loading>
              </TabsContent>
              <TabsContent value="stats" class="h-full overflow-y-auto">
                <Show
                  when={container()?.status === ContainerStatus.RUNNING}
                  fallback={<ContainerNotFound />}>
                  <Loading
                    fallback={
                      <div class="h-full flex items-center justify-center text-gray-500">
                        Loading...
                      </div>
                    }>
                    <LazyContainerStats params={params} />
                  </Loading>
                </Show>
              </TabsContent>
              <TabsContent value="logs" class="h-full overflow-y-auto">
                <Show
                  when={container()?.status === ContainerStatus.RUNNING}
                  fallback={<ContainerNotFound />}>
                  <Loading
                    fallback={
                      <div class="h-full flex items-center justify-center text-gray-500">
                        Loading...
                      </div>
                    }>
                    <LazyContainerLogs params={params} />
                  </Loading>
                </Show>
              </TabsContent>
              <TabsContent value="files" class="h-full overflow-y-auto">
                <Show
                  when={container()?.status === ContainerStatus.RUNNING}
                  fallback={<ContainerNotFound />}>
                  <Loading
                    fallback={
                      <div class="h-full flex items-center justify-center text-gray-500">
                        Loading...
                      </div>
                    }>
                    <LazyContainerFiles params={params} />
                  </Loading>
                </Show>
              </TabsContent>
              <TabsContent value="processes" class="h-full overflow-y-auto">
                <Show
                  when={container()?.status === ContainerStatus.RUNNING}
                  fallback={<ContainerNotFound />}>
                  <Loading
                    fallback={
                      <div class="h-full flex items-center justify-center text-gray-500">
                        Loading...
                      </div>
                    }>
                    <LazyContainerProcesses params={params} />
                  </Loading>
                </Show>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
      </main>
    </Show>
  );
}
