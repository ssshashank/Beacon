import { createSignal, For, Show } from "solid-js";
import { Button } from "../../../global/components/_common/button";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
} from "../../../global/components/_common/dropdown";
import { Modal } from "../../../global/components/_common/modal";
import { SidebarButton } from "../../../global/components/_common/sidebar";
import { PlusIcon } from "../../../global/components/_icons/plus";
import { _CN } from "../../../global/utils/cn";
import type { HostItem } from "../types";

export interface HostSwitcherProps {
  hosts?: HostItem[];
  activeHostId?: string;
  onSelectHost?: (host: HostItem) => void;
  onAddHost?: (host: Omit<HostItem, "id">) => void;
}

const DEFAULT_HOSTS: HostItem[] = [
  {
    id: "local",
    name: "Local Docker",
    endpoint: "unix:///var/run/docker.sock",
  },
];

export function HostSwitcher(props: HostSwitcherProps) {
  const [dropdownOpen, setDropdownOpen] = createSignal(false);
  const [addModalOpen, setAddModalOpen] = createSignal(false);
  const [internalHosts, setInternalHosts] = createSignal<HostItem[]>(DEFAULT_HOSTS);
  const [internalActiveId, setInternalActiveId] = createSignal<string>(DEFAULT_HOSTS[0].id);
  const [hostName, setHostName] = createSignal("");
  const [hostEndpoint, setHostEndpoint] = createSignal("");

  const hosts = () => props.hosts ?? internalHosts();
  const activeHostId = () => props.activeHostId ?? internalActiveId();

  const handleSelectHost = (host: HostItem) => {
    if (props.onSelectHost) {
      props.onSelectHost(host);
    } else {
      setInternalActiveId(host.id);
    }
    setDropdownOpen(false);
  };

  const handleOpenAddModal = () => {
    setDropdownOpen(false);
    setAddModalOpen(true);
  };

  const handleAddHostSubmit = (e: SubmitEvent) => {
    e.preventDefault();
    const name = hostName().trim();
    const endpoint = hostEndpoint().trim();
    if (!name || !endpoint) return;

    if (props.onAddHost) {
      props.onAddHost({ name, endpoint });
    } else {
      const id = `host-${Date.now()}`;
      setInternalHosts([...internalHosts(), { id, name, endpoint }]);
      setInternalActiveId(id);
    }
    
    setHostName("");
    setHostEndpoint("");
    setAddModalOpen(false);
  };

  return (
    <>
      <Dropdown open={dropdownOpen()} onOpenChange={setDropdownOpen}>
        <DropdownTrigger
          as={SidebarButton}
          class="bg-emerald-500 hover:bg-teal-600 text-white hover:text-white opacity-100 hover:opacity-100 size-fit px-2">
          <PlusIcon size={16} />
          <span class="text-xs">Add Host</span>
        </DropdownTrigger>
        <DropdownContent
          placement="bottom"
          class="w-72 bg-[#151619] border-[0.03px] border-neutral-800 text-white rounded p-2">
          <div class="pb-1 text-[13px] font-medium text--400 border-b-[0.03px] border-gray-800 mb-2">
            Switch Host
          </div>
          <div class="flex flex-col gap-0.5 max-h-56 overflow-y-auto">
            <For
              each={hosts()}
              fallback={
                <div class="px-2 py-2 text-xs text-neutral-500">No hosts configured</div>
              }>
              {(host) => {
                const isActive = () => activeHostId() === host.id;
                return (
                  <DropdownItem
                    onClick={() => handleSelectHost(host)}
                    class={_CN(
                      "w-full mx-0 flex items-center justify-between gap-2 px-2 py-1.5 rounded text-left transition-colors",
                      isActive()
                        ? "bg-[#3B3B3B80] text-white hover:bg-[#3B3B3B80] focus:bg-[#3B3B3B80]"
                        : "text-neutral-300 hover:bg-neutral-800/80 focus:bg-neutral-800/80 hover:text-white"
                    )}>
                    <div class="flex items-start gap-2 min-w-0">
                      <div class="min-w-0">
                        <div class="text-xs font-medium truncate">{host.name}</div>
                        <div class="text-[11px] font-mono text-neutral-500 truncate">
                          {host.endpoint}
                        </div>
                      </div>
                    </div>
                    <Show when={isActive()}>
                      <span class="text-[10px] font-mono text-emerald-400 shrink-0">Active</span>
                    </Show>
                  </DropdownItem>
                );
              }}
            </For>
          </div>
          <div class="my-1.5 border-t border-neutral-800" />
          <div class="flex justify-end w-full">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleOpenAddModal}
              class="w-fit bg-purple-600 px-2 py-1.5 text-xs text-neutral-200 hover:text-white hover:bg-neutral-800 rounded">
              <span>Add Host</span>
            </Button>
          </div>
        </DropdownContent>
      </Dropdown>

      <Modal.Root open={addModalOpen()} onOpenChange={setAddModalOpen}>
        <Modal.Body
          placement="top"
          class="w-[460px] bg-[#151619] border border-neutral-800 text-white rounded-md shadow-xl p-4">
          <Modal.Header class="flex items-start justify-between gap-2 pb-3 border-b border-neutral-800">
            <div>
              <Modal.Title as="h2" class="text-base font-medium text-white">
                Add Host
              </Modal.Title>
              <Modal.Subtitle class="text-xs text-neutral-400 mt-0.5">
                Connect a Docker host to switch environments.
              </Modal.Subtitle>
            </div>
            <Modal.Close
              type="button"
              class="p-1 rounded text-neutral-400 hover:bg-neutral-800 hover:text-white cursor-pointer">
              ✕
            </Modal.Close>
          </Modal.Header>

          <form onSubmit={handleAddHostSubmit}>
            <Modal.Content class="py-4 flex flex-col gap-3">
              <div class="flex flex-col gap-1">
                <label for="host-name" class="text-xs font-medium text-neutral-300">
                  Host Name
                </label>
                <input
                  id="host-name"
                  type="text"
                  required
                  placeholder="Production Server"
                  value={hostName()}
                  onInput={(e) => setHostName(e.currentTarget.value)}
                  class="w-full rounded-md bg-[#0a0a0b] border border-neutral-800 px-3 py-2 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-orange-500"
                />
              </div>
              <div class="flex flex-col gap-1">
                <label for="host-endpoint" class="text-xs font-medium text-neutral-300">
                  Endpoint URL
                </label>
                <input
                  id="host-endpoint"
                  type="text"
                  required
                  placeholder="tcp://192.168.1.10:2375"
                  value={hostEndpoint()}
                  onInput={(e) => setHostEndpoint(e.currentTarget.value)}
                  class="w-full rounded-md bg-[#0a0a0b] border border-neutral-800 px-3 py-2 text-sm font-mono text-white placeholder:text-neutral-600 focus:outline-none focus:border-orange-500"
                />
              </div>
            </Modal.Content>

            <Modal.Footer class="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
              <Modal.Close
                type="button"
                class="px-3 py-1.5 rounded text-xs font-medium bg-[#222326] hover:bg-neutral-800 text-neutral-300 border border-neutral-700/60 cursor-pointer">
                Cancel
              </Modal.Close>
              <Button
                type="submit"
                size="sm"
                class="bg-purple-600 hover:bg-purple-500 text-white rounded font-medium">
                Add Host
              </Button>
            </Modal.Footer>
          </form>
        </Modal.Body>
      </Modal.Root>
    </>
  );
}
