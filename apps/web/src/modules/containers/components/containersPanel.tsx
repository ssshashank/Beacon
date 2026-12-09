import { createEffect, createMemo, createSignal, For, Loading, Show } from "solid-js";
import { revalidate, useLocation, useNavigate } from "@solidjs/router";
import { inspectContainerByIDQuery, listContainersQuery, startContainer, stopContainer } from "../queries";
import ContainerAPI from "../api";
import EventStream from "../../events/stream";
import { createBGColorGenerator } from "../../../global/reactivity/createBgColor";
import { LayersIcon } from "../../../global/components/_icons/layers";
import { BoxIcons } from "../../../global/components/_icons/box";
import { PlayIcon } from "../../../global/components/_icons/play";
import { StopIcon } from "../../../global/components/_icons/stop";
import { TrashIcon } from "../../../global/components/_icons/trash";
import { LinkIcon } from "../../../global/components/_icons/link";
import { Accordion, AccordionItem } from "../../../global/components/_common/accordion";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../../global/components/_common/tabs";
import { ContainerStatus } from "../constant";
import type { ComposeDTO, ContainerDTO, ContainerStatusType } from "../types";
import {
  getActiveRouteResourceId,
  isMatchingResourceId,
  isSidebarRouteActive,
  redirectIfViewingDeletedResource,
} from "../../../global/utils/route";
import { StatusDot } from "../../../global/components/_common/statusDot";
import {
  SidebarPanelHeader,
  SidebarEmptyState,
  SidebarListItem,
  SidebarActionButton,
} from "../../../global/components/_common/sidebarPanel";
import { SidebarPanelSkeleton } from "../../../global/components/_common/skeleton";
import { handleOpenPort } from "../../../global/utils/misc";

function ContainerListItem(props: {
  container: ContainerDTO;
  isLast: boolean;
  standalone?: boolean;
  loadingContainerIds: Record<string, boolean>;
  onStart: (e: MouseEvent, id: string) => void;
  onStop: (e: MouseEvent, id: string) => void;
  onDelete: (e: MouseEvent, id: string, name: string) => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [hexColor] = createBGColorGenerator(() => props.container.name);
  const isActive = createMemo(() => isSidebarRouteActive(location.pathname, `/containers/${props.container?.id}`));
  const isRunning = createMemo(() => props.container?.status === ContainerStatus.RUNNING);
  const hasPorts = createMemo(() =>
    Boolean(props.container?.ports && props.container.ports.some((p) => Boolean(p.host_port)))
  );
  const isContainerLoading = createMemo(() =>
    Boolean(props.loadingContainerIds[props.container.id])
  );

  return (
    <SidebarListItem
      isActive={isActive()}
      onClick={() =>
        navigate(`/containers/${props.container?.id}`, {
          state: { container: props.container, color: hexColor() },
        })
      }
      isLast={props.isLast}
      standalone={props.standalone}
      color={hexColor()}
      dimmed={!isRunning()}
      icon={<BoxIcons size={24} />}
      title={props.container.name}
      subtitle={props.container?.image}
      badges={
        <Show when={isRunning() && props.container?.health?.status}>
          {(healthStatus) => (
            <span
              title={`Docker Healthcheck: ${healthStatus()}`}
              class={[
                "text-[9px] font-mono px-1.5 py-0.5 rounded border capitalize leading-none",
                healthStatus() === "healthy"
                  ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
                  : healthStatus() === "unhealthy"
                    ? "border-red-500/40 text-red-400 bg-red-500/10"
                    : "border-amber-500/40 text-amber-400 bg-amber-500/10",
              ]}>
              {healthStatus()}
            </span>
          )}
        </Show>
      }
      actions={
        <>
          {/* Port forward link */}
          <Show when={isRunning() && hasPorts()}>
            <SidebarActionButton
              title="Open port in browser"
              variant="info"
              onClick={(e) => handleOpenPort(e, props.container.ports)}>
              <LinkIcon size={13} />
            </SidebarActionButton>
          </Show>

          {/* Start / Stop toggle with loading spinner */}
          <Show
            when={isRunning()}
            fallback={
              <SidebarActionButton
                title="Start container"
                variant="success"
                loading={isContainerLoading()}
                onClick={(e) => props.onStart(e, props.container.id)}>
                <PlayIcon size={13} />
              </SidebarActionButton>
            }>
            <SidebarActionButton
              title="Stop container"
              variant="warning"
              loading={isContainerLoading()}
              onClick={(e) => props.onStop(e, props.container.id)}>
              <StopIcon size={13} />
            </SidebarActionButton>
          </Show>

          {/* Delete container */}
          <SidebarActionButton
            title="Delete container"
            variant="danger"
            loading={isContainerLoading()}
            onClick={(e) => props.onDelete(e, props.container.id, props.container.name)}>
            <TrashIcon size={13} />
          </SidebarActionButton>

          {/* Status dot */}
          <Show when={isRunning()}>
            <span class="ml-1 flex items-center">
              <StatusDot status={props.container?.status ?? ContainerStatus.RUNNING} size={8} />
            </span>
          </Show>
        </>
      }
    />
  );
}

function ComposeList(props: {
  composes: ComposeDTO[];
  emptyMessage: string;
  loadingContainerIds: Record<string, boolean>;
  loadingComposeIds: Record<string, boolean>;
  onStart: (e: MouseEvent, id: string) => void;
  onStop: (e: MouseEvent, id: string) => void;
  onDelete: (e: MouseEvent, id: string, name: string) => void;
  onStartGroup: (e: MouseEvent, compose: ComposeDTO) => void;
  onStopGroup: (e: MouseEvent, compose: ComposeDTO) => void;
  onDeleteGroup: (e: MouseEvent, compose: ComposeDTO) => void;
}) {
  return (
    <Show
      when={props.composes.length > 0}
      fallback={<SidebarEmptyState message={props.emptyMessage} />}>
      <Accordion class="mt-2">
        <For each={props?.composes}>
          {(compose) => {
            const [hexColor] = createBGColorGenerator(compose.label);

            const hasRunning = createMemo(() =>
              compose.containers?.some((c) => c.status === ContainerStatus.RUNNING)
            );

            const isGroupLoading = createMemo(() =>
              Boolean(props.loadingComposeIds[compose.id || compose.label])
            );

            return (
              <Show
                when={(compose.containers?.length ?? 0) > 1}
                fallback={
                  <Show when={compose.containers?.[0]}>
                    {(container) => (
                      <ul class="rounded-md bg-[#151619]">
                        <ContainerListItem
                          container={container()}
                          isLast={true}
                          standalone={true}
                          loadingContainerIds={props.loadingContainerIds}
                          onStart={props.onStart}
                          onStop={props.onStop}
                          onDelete={props.onDelete}
                        />
                      </ul>
                    )}
                  </Show>
                }>
                <AccordionItem
                  open={true}
                  title={
                    <div class="flex items-center justify-between w-full pr-2">
                      <div class="flex items-center justify-start gap-3 min-w-0">
                        <div class="h-7 w-7 flex items-center justify-center rounded text-md font-medium shrink-0">
                          <LayersIcon color={hexColor()} />
                        </div>
                        <span class="text-sm text-text-primary truncate">{compose.label}</span>
                      </div>
                      {/* Compose-level controls */}
                      <div class="flex items-center gap-1 shrink-0 ml-2" onClick={(e) => e.stopPropagation()}>
                        <Show
                          when={hasRunning()}
                          fallback={
                            <SidebarActionButton
                              title={`Start all in ${compose.label}`}
                              variant="success"
                              loading={isGroupLoading()}
                              onClick={(e) => props.onStartGroup(e, compose)}>
                              <PlayIcon size={13} />
                            </SidebarActionButton>
                          }>
                          <SidebarActionButton
                            title={`Stop all in ${compose.label}`}
                            variant="warning"
                            loading={isGroupLoading()}
                            onClick={(e) => props.onStopGroup(e, compose)}>
                            <StopIcon size={13} />
                          </SidebarActionButton>
                        </Show>
                        <SidebarActionButton
                          title={`Delete all in ${compose.label}`}
                          variant="danger"
                          disabled={isGroupLoading()}
                          onClick={(e) => props.onDeleteGroup(e, compose)}>
                          <TrashIcon size={13} />
                        </SidebarActionButton>
                      </div>
                    </div>
                  }>
                  <ul>
                    <For each={compose?.containers}>
                      {(c, index) => (
                        <ContainerListItem
                          container={c}
                          isLast={index() >= (compose?.containers?.length ?? 0) - 1}
                          loadingContainerIds={props.loadingContainerIds}
                          onStart={props.onStart}
                          onStop={props.onStop}
                          onDelete={props.onDelete}
                        />
                      )}
                    </For>
                  </ul>
                </AccordionItem>
              </Show>
            );
          }}
        </For>
      </Accordion>
    </Show>
  );
}

export default function ContainersSidebarPanel(props: any) {
  const location = useLocation();
  const navigate = useNavigate();
  const rawComposes = createMemo(() => listContainersQuery() ?? []);
  const [overrides, setOverrides] = createSignal<
    Record<string, { status?: ContainerStatusType; deleted?: boolean }>
  >({});
  const [loadingContainerIds, setLoadingContainerIds] = createSignal<Record<string, boolean>>({});
  const [loadingComposeIds, setLoadingComposeIds] = createSignal<Record<string, boolean>>({});

  // Hide deleted containers in the sidebar, refresh the list, and redirect if currently viewed.
  const handleContainersDeleted = (deletedIds: string[]) => {
    if (deletedIds.length === 0) return;

    setOverrides((prev) => {
      const next = { ...prev };
      for (const id of deletedIds) {
        next[id] = { deleted: true };
      }
      return next;
    });
    revalidate(listContainersQuery.key);

    redirectIfViewingDeletedResource({
      pathname: location.pathname,
      baseRoute: "/containers",
      deletedIds,
      revalidateInspect: (activeId) => revalidate(inspectContainerByIDQuery.keyFor(activeId)),
      navigate,
    });
  };

  // Update status overrides in the sidebar and refresh active container details if open.
  const applyContainersStatus = (ids: string[], status: ContainerStatusType) => {
    if (ids.length === 0) return;

    setOverrides((prev) => {
      const next = { ...prev };
      for (const id of ids) {
        next[id] = { status };
      }
      return next;
    });
    revalidate(listContainersQuery.key);

    const activeId = getActiveRouteResourceId(location.pathname, "/containers");
    if (activeId && ids.some((id) => isMatchingResourceId(id, activeId))) {
      revalidate(inspectContainerByIDQuery.keyFor(activeId));
    }
  };

  // Real-time synchronization via shared Docker SSE stream
  createEffect(
    () => true,
    () =>
      EventStream.subscribeDockerEvents((data) => {
        const type = (data.Type || data.type || "").toLowerCase();
        if (type && type !== "container") return;

        const action = (data.Action || data.status || "").toLowerCase();
        const containerId = data.id || data.Actor?.ID || "";
        if (!containerId) return;

        // Clear loading state when event confirms status change
        setLoadingContainerIds((prev) => ({ ...prev, [containerId]: false }));

        if (action === "start" || action === "unpause") {
          applyContainersStatus([containerId], ContainerStatus.RUNNING);
        } else if (action === "stop" || action === "die") {
          applyContainersStatus([containerId], ContainerStatus.EXITED);
        } else if (action === "pause") {
          applyContainersStatus([containerId], ContainerStatus.PAUSED);
        } else if (action === "destroy") {
          handleContainersDeleted([containerId]);
        }
      })
  );

  // Derive live composes by overlaying SSE overrides on query data
  const composes = createMemo(() => {
    const raw = rawComposes();
    if (!Array.isArray(raw)) return [];
    const ovs = overrides();

    return raw
      .map((group) => {
        const containers = group.containers
          ?.map((c) => {
            const matchedKey = Object.keys(ovs).find(
              (k) => k === c.id || k.startsWith(c.id) || c.id.startsWith(k)
            );
            if (matchedKey) {
              const ov = ovs[matchedKey];
              if (ov.deleted) return null;
              return { ...c, status: ov.status ?? c.status };
            }
            return c;
          })
          .filter(Boolean) as ContainerDTO[];

        const anyRunning = containers?.some((c) => c.status === ContainerStatus.RUNNING);

        return {
          ...group,
          containers,
          status: anyRunning ? ContainerStatus.RUNNING : ContainerStatus.EXITED,
        };
      })
      .filter((group) => (group.containers?.length ?? 0) > 0);
  });

  // Dynamic filter memos for Tabs
  const activeComposes = createMemo(() => {
    return composes()
      .map((group) => ({
        ...group,
        containers: group.containers?.filter((c) => c.status === ContainerStatus.RUNNING),
      }))
      .filter((group) => (group.containers?.length ?? 0) > 0);
  });

  const inactiveComposes = createMemo(() => {
    return composes()
      .map((group) => ({
        ...group,
        containers: group.containers?.filter((c) => c.status !== ContainerStatus.RUNNING),
      }))
      .filter((group) => (group.containers?.length ?? 0) > 0);
  });

  const totalRunningCount = createMemo(() => {
    let count = 0;
    for (const group of composes()) {
      for (const c of group.containers ?? []) {
        if (c.status === ContainerStatus.RUNNING) count++;
      }
    }
    return count;
  });

  const totalContainersCount = createMemo(() => {
    let count = 0;
    for (const group of composes()) {
      count += group.containers?.length ?? 0;
    }
    return count;
  });

  // Action Handlers
  const handleStart = async (e: MouseEvent, id: string) => {
    e.stopPropagation();
    setLoadingContainerIds((prev) => ({ ...prev, [id]: true }));
    try {
      await startContainer(id);
      applyContainersStatus([id], ContainerStatus.RUNNING);
    } catch (err) {
      console.error("Failed to start container:", err);
    } finally {
      setLoadingContainerIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleStop = async (e: MouseEvent, id: string) => {
    e.stopPropagation();
    setLoadingContainerIds((prev) => ({ ...prev, [id]: true }));
    try {
      await stopContainer(id);
      applyContainersStatus([id], ContainerStatus.EXITED);
    } catch (err) {
      console.error("Failed to stop container:", err);
    } finally {
      setLoadingContainerIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleDelete = async (e: MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    if (confirm(`Are you sure you want to delete container "${name}"?`)) {
      setLoadingContainerIds((prev) => ({ ...prev, [id]: true }));
      try {
        await ContainerAPI.deleteContainer(id);
        handleContainersDeleted([id]);
      } catch (err) {
        console.error("Failed to delete container:", err);
      } finally {
        setLoadingContainerIds((prev) => ({ ...prev, [id]: false }));
      }
    }
  };

  const handleStartGroup = async (e: MouseEvent, compose: ComposeDTO) => {
    e.stopPropagation();
    const groupKey = compose.id || compose.label;
    const stopped = compose.containers?.filter((c) => c.status !== ContainerStatus.RUNNING) ?? [];
    setLoadingComposeIds((prev) => ({ ...prev, [groupKey]: true }));
    stopped.forEach((c) => setLoadingContainerIds((prev) => ({ ...prev, [c.id]: true })));
    try {
      const results = await Promise.allSettled(stopped.map((c) => startContainer(c.id)));
      const startedIds = stopped
        .filter((_, idx) => results[idx]?.status === "fulfilled")
        .map((c) => c.id);
      applyContainersStatus(startedIds, ContainerStatus.RUNNING);
    } finally {
      setLoadingComposeIds((prev) => ({ ...prev, [groupKey]: false }));
      stopped.forEach((c) => setLoadingContainerIds((prev) => ({ ...prev, [c.id]: false })));
    }
  };

  const handleStopGroup = async (e: MouseEvent, compose: ComposeDTO) => {
    e.stopPropagation();
    const groupKey = compose.id || compose.label;
    const running = compose.containers?.filter((c) => c.status === ContainerStatus.RUNNING) ?? [];
    setLoadingComposeIds((prev) => ({ ...prev, [groupKey]: true }));
    running.forEach((c) => setLoadingContainerIds((prev) => ({ ...prev, [c.id]: true })));
    try {
      const results = await Promise.allSettled(running.map((c) => stopContainer(c.id)));
      const stoppedIds = running
        .filter((_, idx) => results[idx]?.status === "fulfilled")
        .map((c) => c.id);
      applyContainersStatus(stoppedIds, ContainerStatus.EXITED);
    } finally {
      setLoadingComposeIds((prev) => ({ ...prev, [groupKey]: false }));
      running.forEach((c) => setLoadingContainerIds((prev) => ({ ...prev, [c.id]: false })));
    }
  };

  const handleDeleteGroup = async (e: MouseEvent, compose: ComposeDTO) => {
    e.stopPropagation();
    if (confirm(`Are you sure you want to delete all containers in "${compose.label}"?`)) {
      const groupKey = compose.id || compose.label;
      const containers = compose.containers ?? [];
      setLoadingComposeIds((prev) => ({ ...prev, [groupKey]: true }));
      containers.forEach((c) => setLoadingContainerIds((prev) => ({ ...prev, [c.id]: true })));
      try {
        const results = await Promise.allSettled(
          containers.map((c) => ContainerAPI.deleteContainer(c.id))
        );
        const deletedIds = containers
          .filter((_, idx) => results[idx]?.status === "fulfilled")
          .map((c) => c.id);
        handleContainersDeleted(deletedIds);
      } finally {
        setLoadingComposeIds((prev) => ({ ...prev, [groupKey]: false }));
        containers.forEach((c) => setLoadingContainerIds((prev) => ({ ...prev, [c.id]: false })));
      }
    }
  };

  return (
    <div class="flex-1 h-full p-2">
      <div class="h-full">
        <SidebarPanelHeader
          title={props.label ?? "Containers"}
          subtitle={totalContainersCount() > 0 ? `${totalContainersCount()} total` : undefined}
          badge={totalContainersCount() > 0 ? `${totalRunningCount()} running` : undefined}
        />
        <Tabs defaultValue="running">
          <TabsList style="mt-3 bg-[#151619] p-1 rounded-md gap-1" indicatorStyle="bg-[#3B3B3B80]">
            <TabsTrigger value="running" style="flex-1 flex flex-row items-center justify-center gap-1.5 text-center">
              <span class="text-green-300">Running</span>
              <Show when={totalContainersCount() > 0}>
                <span class="text-[10px] opacity-75 font-mono text-green-300/80">({totalRunningCount()})</span>
              </Show>
            </TabsTrigger>
            <TabsTrigger value="all" style="flex-1 flex flex-row items-center justify-center gap-1.5 text-center">
              <span class="text-blue-300">All</span>
              <Show when={totalContainersCount() > 0}>
                <span class="text-[10px] opacity-75 font-mono text-blue-300/80">({totalContainersCount()})</span>
              </Show>
            </TabsTrigger>
            <TabsTrigger value="exited" style="flex-1 flex flex-row items-center justify-center gap-1.5 text-center">
              <span class="text-red-300">Closed</span>
              <Show when={totalContainersCount() > 0}>
                <span class="text-[10px] opacity-75 font-mono text-red-300/80">
                  ({totalContainersCount() - totalRunningCount()})
                </span>
              </Show>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="all">
            <Loading fallback={<SidebarPanelSkeleton />}>
              <ComposeList
                composes={composes()}
                emptyMessage="No containers found"
                loadingContainerIds={loadingContainerIds()}
                loadingComposeIds={loadingComposeIds()}
                onStart={handleStart}
                onStop={handleStop}
                onDelete={handleDelete}
                onStartGroup={handleStartGroup}
                onStopGroup={handleStopGroup}
                onDeleteGroup={handleDeleteGroup}
              />
            </Loading>
          </TabsContent>
          <TabsContent value="running">
            <Loading fallback={<SidebarPanelSkeleton />}>
              <ComposeList
                composes={activeComposes()}
                emptyMessage="No active containers running"
                loadingContainerIds={loadingContainerIds()}
                loadingComposeIds={loadingComposeIds()}
                onStart={handleStart}
                onStop={handleStop}
                onDelete={handleDelete}
                onStartGroup={handleStartGroup}
                onStopGroup={handleStopGroup}
                onDeleteGroup={handleDeleteGroup}
              />
            </Loading>
          </TabsContent>
          <TabsContent value="exited">
            <Loading fallback={<SidebarPanelSkeleton />}>
              <ComposeList
                composes={inactiveComposes()}
                emptyMessage="No exited containers found"
                loadingContainerIds={loadingContainerIds()}
                loadingComposeIds={loadingComposeIds()}
                onStart={handleStart}
                onStop={handleStop}
                onDelete={handleDelete}
                onStartGroup={handleStartGroup}
                onStopGroup={handleStopGroup}
                onDeleteGroup={handleDeleteGroup}
              />
            </Loading>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
