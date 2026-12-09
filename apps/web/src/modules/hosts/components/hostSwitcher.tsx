import { createMemo, createSignal, For, lazy, Loading, onSettled, Show } from "solid-js";
import { Button } from "../../../global/components/_common/button";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
} from "../../../global/components/_common/dropdown";
import { SidebarButton } from "../../../global/components/_common/sidebar";
import { ChevronDownIcon } from "../../../global/components/_icons/chevronDown";
import { PencilIcon } from "../../../global/components/_icons/pencil";
import { PlusIcon } from "../../../global/components/_icons/plus";
import { createBGColorGenerator } from "../../../global/reactivity/createBgColor";
import createInitial from "../../../global/reactivity/createInitials";
import { _CN } from "../../../global/utils/cn";
import { useHostStore } from "../store";
import type { HostItem } from "../types";

const LazyAddHostModal = lazy(() => import("./addHostModal"));

export interface HostSwitcherProps {
  hosts?: HostItem[];
  activeHostId?: string;
  onSelectHost?: (host: HostItem) => void | Promise<void>;
  onAddHost?: (host: Omit<HostItem, "id">) => void | Promise<void>;
  onUpdateHost?: (id: string, host: Omit<HostItem, "id">) => void | Promise<void>;
  onDeleteHost?: (id: string) => void | Promise<void>;
}

export function HostSwitcher(props: HostSwitcherProps) {
  const [dropdownOpen, setDropdownOpen] = createSignal(false);
  const [modalOpen, setModalOpen] = createSignal(false);
  const [modalEverOpened, setModalEverOpened] = createSignal(false);
  const [editingHost, setEditingHost] = createSignal<HostItem | null>(null);
  const {
    hosts: storeHosts,
    activeHostId: storeActiveId,
    loadHosts,
    addHost,
    updateHost,
    selectHost,
    removeHost,
  } = useHostStore();

  onSettled(() => {
    if (!props.hosts) {
      void loadHosts();
    }
  });

  const hosts = () => props.hosts ?? storeHosts();
  const activeHostId = () => props.activeHostId ?? storeActiveId();
  const activeHost = createMemo(() => hosts().find((h) => h.id === activeHostId()));
  const activeHostLabel = createMemo(() => activeHost()?.name ?? activeHostId());

  const handleSelectHost = async (host: HostItem) => {
    setDropdownOpen(false);
    try {
      if (props.onSelectHost) {
        await props.onSelectHost(host);
      } else {
        await selectHost(host.id);
      }
    } catch (err) {
      console.error("Failed to switch host:", err);
    }
  };

  const handleOpenAddModal = () => {
    setDropdownOpen(false);
    setEditingHost(null);
    setModalEverOpened(true);
    setModalOpen(true);
  };

  const handleOpenEditModal = (e: MouseEvent, host: HostItem) => {
    e.stopPropagation();
    setDropdownOpen(false);
    setEditingHost(host);
    setModalEverOpened(true);
    setModalOpen(true);
  };

  const handleModalOpenChange = (open: boolean) => {
    setModalOpen(open);
    if (!open) {
      setEditingHost(null);
    }
  };

  const handleSubmitHost = async (payload: Omit<HostItem, "id">) => {
    const target = editingHost();
    if (target) {
      if (props.onUpdateHost) {
        await props.onUpdateHost(target.id, payload);
      } else {
        await updateHost(target.id, payload);
      }
    } else if (props.onAddHost) {
      await props.onAddHost(payload);
    } else {
      await addHost(payload);
    }
  };

  const handleDeleteHost = async (hostId: string) => {
    if (props.onDeleteHost) {
      await props.onDeleteHost(hostId);
    } else {
      await removeHost(hostId);
    }
  };

  const handleDropdownOpenChange = (open: boolean) => {
    setDropdownOpen(open);
    if (open && !props.hosts) {
      void loadHosts(true);
    }
  };

  return (
    <>
      <Dropdown open={dropdownOpen()} onOpenChange={handleDropdownOpenChange}>
        <DropdownTrigger
          as={SidebarButton}
          class="bg-[#3B3B3B] hover:bg-[#3B3B3B80] overflow-hidden text-white hover:text-white opacity-100 hover:opacity-100 size-fit px-2.5 gap-2">
          <span class="text-xs uppercase">{activeHostLabel()}</span>
          <Show when={activeHost()?.dockerVersion}>
            {(ver) => (
              <span class="text-[10px] font-mono text-sky-400 bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.5 rounded">
                v{ver()}
              </span>
            )}
          </Show>
          <ChevronDownIcon size={13} />
        </DropdownTrigger>
        <DropdownContent
          placement="bottom"
          class="w-fit min-w-60 bg-[#0A0A0B] border-[0.03px] border-neutral-800 text-white rounded p-1">
          <div class="bg-[#151619] rounded p-2">
            <div class="flex items-start justify-between border-b-[0.03px] border-gray-800 mb-2 pb-1 gap-3">
              <div class="text-gray-400">Hosts</div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleOpenAddModal}
                class="w-fit rounded bg-[#FF5200] hover:bg-[#FF5200]/90 px-2 py-1 text-xs flex items-center justify-center gap-1 text-white font-medium">
                <PlusIcon size={13} />
                <span class="text-[10px]">Add Host</span>
              </Button>
            </div>
            <div class="grid grid-cols-1 w-full gap-2 gap-y-2 overflow-x-auto">
              <For
                each={hosts()}
                fallback={
                  <div class="px-2 py-2 text-xs text-neutral-500">No hosts configured</div>
                }>
                {(host) => {
                  const isActive = () => activeHostId() === host.id;
                  const [hexColor] = createBGColorGenerator(host?.name);
                  const initials = createInitial(host?.name);
                  return (
                    <DropdownItem
                      onClick={() => {
                        void handleSelectHost(host);
                      }}
                      class={_CN(
                        "w-full mx-0 px-2 py-2 flex items-start justify-between gap-2.5 rounded text-left transition-colors border-[0.03px] border-neutral-800 shadow group/host",
                        isActive()
                          ? "bg-[#3B3B3B80] text-white hover:bg-[#3B3B3B80] focus:bg-[#3B3B3B80]"
                          : "text-neutral-300 hover:bg-neutral-800/80 focus:bg-neutral-800/80 hover:text-white"
                      )}>
                      <div
                        class="size-8 rounded-xs flex items-center justify-center shrink-0 mt-0.5"
                        style={{ "background-color": hexColor() + 30, color: hexColor() }}>
                        {initials()}
                      </div>
                      <div class="flex-1 items-start min-w-0">
                        <div class="min-w-0 space-y-1">
                          <div class="flex items-center justify-between gap-2">
                            <div class="text-xs font-medium truncate">{host.name}</div>
                            <Show when={isActive()}>
                              <span class="text-[8px] font-mono border-[0.03px] border-emerald-400 rounded px-1 text-emerald-400 shrink-0">
                                Active
                              </span>
                            </Show>
                          </div>
                          <div class="text-[11px] font-mono text-neutral-500 truncate">
                            {host.endpoint}
                          </div>
                          <Show when={host.dockerVersion || host.apiVersion}>
                            <div class="flex items-center flex-wrap gap-1.5 pt-0.5">
                              <Show when={host.dockerVersion}>
                                <span class="px-1.5 py-0.5 rounded border border-sky-500/30 bg-sky-500/10 text-sky-400 text-[9px] font-mono">
                                  Docker v{host.dockerVersion}
                                </span>
                              </Show>
                              <Show when={host.apiVersion}>
                                <span class="px-1.5 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[9px] font-mono">
                                  API {host.apiVersion}
                                </span>
                              </Show>
                            </div>
                          </Show>
                        </div>
                      </div>
                      <button
                        type="button"
                        title={`Edit ${host.name}`}
                        aria-label={`Edit ${host.name}`}
                        onClick={(e) => handleOpenEditModal(e, host)}
                        class="self-center p-1.5 rounded text-neutral-500 hover:text-white hover:bg-neutral-700/60 transition-colors shrink-0 cursor-pointer">
                        <PencilIcon size={12} />
                      </button>
                    </DropdownItem>
                  );
                }}
              </For>
            </div>
          </div>
        </DropdownContent>
      </Dropdown>

      <Show when={modalEverOpened()}>
        <Loading fallback={null}>
          <LazyAddHostModal
            open={modalOpen()}
            editingHost={editingHost()}
            onOpenChange={handleModalOpenChange}
            onSubmit={handleSubmitHost}
            onDelete={handleDeleteHost}
          />
        </Loading>
      </Show>
    </>
  );
}
