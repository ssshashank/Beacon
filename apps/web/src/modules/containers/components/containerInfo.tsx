import { createMemo, For, Loading, Show } from "solid-js";
import { InfoIcons } from "../../../global/components/_icons/info";
import { StatusLabel } from "../../../global/components/_common/statusDot";
import { TagsIcon } from "../../../global/components/_icons/tag";
import { truncateLabel } from "../mapper";
import { PortsIcon } from "../../../global/components/_icons/ports";
import { EjectIcon } from "../../../global/components/_icons/eject";
import { SectionCard } from "../../../global/components/_common/card";
import Copyable from "../../../global/components/_common/copyable";
import { BeaconLoader } from "../../../global/components/_common/loader";

function ContainerAbout(props: any) {
  const aboutRows = [
    {
      label: "Name:",
      value: () => props.container()?.name,
      textClass: "truncate max-w-[240px]",
    },
    {
      label: "ID:",
      value: () => props.container()?.id,
      display: () => `\u200E${props.container()?.id}`,
      textClass: "truncate [direction:rtl] text-left max-w-[150px]",
    },
    {
      label: "Image:",
      value: () => props.container()?.image?.name,
      display: () => truncateLabel("image", props.container()?.image?.name as string),
      textClass: "truncate max-w-[240px]",
    },
    {
      label: "Command:",
      value: () => props.container()?.command,
      textClass: "truncate max-w-[200px]",
    },
  ];

  return (
    <SectionCard icon={<InfoIcons size={14} color="#3277f8" />} title="About">
        <For each={aboutRows}>
          {(row) => (
            <div class='flex items-center justify-between gap-4 py-1 group min-w-0'>
              <span class='text-gray-400 shrink-0'>{row.label}</span>
              <Copyable
                value={row.value()}
                display={row.display?.()}
                align="right"
                textClass={row.textClass}
              />
            </div>
          )}
        </For>
        <div class='flex items-center justify-between gap-4 py-1 min-w-0'>
          <span class='text-gray-400 shrink-0'>
            State:
          </span>
          <StatusLabel status={props.container()?.status} />
        </div>
        <Show when={props.container()?.health?.status}>
          {(healthStatus) => (
            <div class='flex items-center justify-between gap-4 py-1 min-w-0'>
              <span class='text-gray-400 shrink-0'>
                Health:
              </span>
              <span
                class={
                  healthStatus() === "healthy"
                    ? "text-emerald-400 capitalize"
                    : healthStatus() === "unhealthy"
                      ? "text-red-400 capitalize"
                      : "text-amber-400 capitalize"
                }>
                {healthStatus()}
                {(props.container()?.health?.failing_streak ?? 0) > 0
                  ? ` (${props.container()?.health?.failing_streak} failed)`
                  : ""}
              </span>
            </div>
          )}
        </Show>
        <div class='flex items-center justify-between gap-4 py-1 min-w-0'>
          <span class='text-gray-400 shrink-0'>
            Started At:
          </span>
          <span class='truncate text-right'>
            {props.container()?.up_status
              ? new Date(props.container()?.up_status).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
              })
              : "-"}
          </span>
        </div>
    </SectionCard>
  );
}

function ContainerLabels(props: any) {
  return (
    <SectionCard icon={<TagsIcon size={14} color="#f8ac29" />} title="Labels">
        <Show
          when={Object.keys(props.container()?.label ?? {}).length > 0}
          fallback={<p class="text-neutral-500 py-2 text-center">No labels found</p>}>
          <div class='grid grid-cols-2 gap-4 py-1 text-gray-400 font-medium'>
            <span>Key</span>
            <span class="text-right">Value</span>
          </div>
          <For each={Object.entries(props.container()?.label ?? {})}>
            {([key, value]) => (
              <div class='grid grid-cols-2 gap-4 py-1 items-center min-w-0'>
                <span class='text-gray-300 truncate min-w-0' title={key}>
                  {key}
                </span>
                <Copyable
                  value={value as string}
                  display={truncateLabel(key, value as string)}
                  align="right"
                  textClass='text-right truncate'
                />
              </div>
            )}
          </For>
        </Show>
    </SectionCard>
  );
}

type PortBinding = {
  HostIp: string;
  HostPort: string;
};

type PortBindings = Record<string, PortBinding[]>;

function ContainerPortForward(props: any) {
  const ports = createMemo(() => {
    const c = props.container();
    if (!c) return [];

    // Primary: mapped ports from backend
    if (Array.isArray(c.ports) && c.ports.length > 0) {
      return c.ports.map((p: any) => ({
        hostPort: p.host_port || "-",
        containerPort: p.container_port || "-",
        protocol: p.protocol || "tcp",
      }));
    }

    // Fallback: HostConfig.PortBindings or NetworkSettings.Ports
    const portBindings = (c.HostConfig?.PortBindings ?? c.NetworkSettings?.Ports ?? {}) as PortBindings;
    return Object.entries(portBindings).flatMap(
      ([containerPortWithProtocol, bindings]) => {
        const [containerPort, protocol] = containerPortWithProtocol.split("/");
        if (!bindings || bindings.length === 0) {
          return [{ hostPort: "-", containerPort, protocol }];
        }
        return bindings.map((binding) => ({
          hostPort: binding.HostPort || "-",
          containerPort,
          protocol,
        }));
      }
    );
  });

  return (
    <SectionCard icon={<PortsIcon size={14} color="#82f969" />} title="Port Forwards">
        <Show
          when={ports().length > 0}
          fallback={<p class="text-neutral-500 py-2 text-center">No port forwards found</p>}>
          <div class='grid grid-cols-3 gap-2 py-1 text-gray-400 font-medium'>
            <span>Host Port</span>
            <span class="text-center">ContainerPort</span>
            <span class="text-right">Protocol</span>
          </div>
          <For each={ports()}>
            {(port) => (
              <div class='grid grid-cols-3 gap-2 py-1 items-center'>
                <span class='text-blue-500'>{port.hostPort}</span>
                <span class='text-center'>{port.containerPort}</span>
                <span class='text-neutral-400 uppercase text-right'>{port.protocol}</span>
              </div>
            )}
          </For>
        </Show>
    </SectionCard>
  );
}

function ContainerMount(props: any) {
  const mounts = createMemo(() => {
    const c = props.container();
    if (!c) return [];

    if (Array.isArray(c.mounts) && c.mounts.length > 0) {
      return c.mounts.map((m: any) => ({
        source: m.source || "-",
        destination: m.destination || "-",
      }));
    }

    if (Array.isArray(c.Mounts) && c.Mounts.length > 0) {
      return c.Mounts.map((m: any) => ({
        source: m.Source || "-",
        destination: m.Destination || "-",
      }));
    }

    return [];
  });

  return (
    <SectionCard icon={<EjectIcon size={14} color="#EB3362" />} title="Mounts">
        <Show
          when={mounts().length > 0}
          fallback={<p class="text-neutral-500 py-2 text-center">No mounts found</p>}>
          <div class='grid grid-cols-2 gap-4 py-1 text-gray-400 font-medium'>
            <span>Source</span>
            <span class="text-right">Destination</span>
          </div>
          <For each={mounts()}>
            {(mount) => (
              <div class='grid grid-cols-2 gap-4 py-1 items-start min-w-0'>
                <Copyable
                  value={mount.source}
                  iconPosition="end"
                  textClass='text-blue-400 truncate'
                />
                <Copyable
                  value={mount.destination}
                  align="right"
                  textClass='text-right truncate text-gray-300'
                />
              </div>
            )}
          </For>
        </Show>
    </SectionCard>
  );
}

function ContainerHealthChecks(props: any) {
  const logs = createMemo(() => props.container()?.health?.logs ?? []);

  return (
    <SectionCard icon={<InfoIcons size={14} color="#22c55e" />} title="Health Check Logs">
      <Show
        when={logs().length > 0}
        fallback={<p class="text-neutral-500 py-2 text-center">No health check runs recorded yet</p>}>
        <div class="flex flex-col gap-2">
          <For each={logs()}>
            {(entry: any) => (
              <div class="rounded bg-[#151619] border border-neutral-800 px-2.5 py-2 flex flex-col gap-1">
                <div class="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    class={
                      entry.exit_code === 0
                        ? "text-emerald-400 font-mono"
                        : "text-red-400 font-mono"
                    }>
                    exit {entry.exit_code}
                  </span>
                  <span class="text-neutral-500 font-mono truncate">
                    {entry.end
                      ? new Date(entry.end).toLocaleString("en-IN", {
                          dateStyle: "short",
                          timeStyle: "medium",
                        })
                      : "-"}
                  </span>
                </div>
                <Show when={entry.output}>
                  <pre class="text-[11px] font-mono text-neutral-300 whitespace-pre-wrap break-all max-h-24 overflow-y-auto">
                    {entry.output}
                  </pre>
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
    </SectionCard>
  );
}

export default function ContainerInfo(props: any) {
  return (
    <div class="rounded-md bg-[#0A0A0B] h-full overflow-y-auto overflow-x-hidden min-w-0">
      <div class='p-1 grid grid-cols-[minmax(0,1fr)] gap-2 items-start w-full min-w-0'>
        <Loading fallback={<BeaconLoader size={28} label="Loading about..." />}>
          <ContainerAbout container={props.container} />
        </Loading>
        <Show when={props.container()?.health}>
          <ContainerHealthChecks container={props.container} />
        </Show>
        <Loading fallback={<BeaconLoader size={28} label="Loading ports..." />}>
          <ContainerPortForward container={props.container} />
        </Loading>
        <Loading fallback={<BeaconLoader size={28} label="Loading mounts..." />}>
          <ContainerMount container={props.container} />
        </Loading>
        <Loading fallback={<BeaconLoader size={28} label="Loading labels..." />}>
          <ContainerLabels container={props.container} />
        </Loading>
      </div>
    </div>
  );
}
