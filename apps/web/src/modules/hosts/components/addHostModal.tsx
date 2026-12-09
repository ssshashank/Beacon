import { Modal } from "../../../global/components/_common/modal";
import type { HostItem } from "../types";
import { AddHostForm } from "./addHostForm";

export interface AddHostModalProps {
  open: boolean;
  editingHost?: HostItem | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (host: Omit<HostItem, "id">) => void | Promise<void>;
  onDelete?: (hostId: string) => void | Promise<void>;
}

export function AddHostModal(props: AddHostModalProps) {
  const isEditing = () => Boolean(props.editingHost);

  const handleSubmit = async (host: Omit<HostItem, "id">) => {
    await props.onSubmit(host);
    props.onOpenChange(false);
  };

  const handleDelete = async (hostId: string) => {
    if (!props.onDelete) return;
    await props.onDelete(hostId);
    props.onOpenChange(false);
  };

  return (
    <Modal.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Modal.Body
        placement="top"
        class="w-[520px] max-w-[95vw] bg-[#151619] border border-neutral-800 text-white rounded-md shadow-xl p-4">
        <Modal.Header class="flex items-start justify-between gap-2 pb-3 border-b border-neutral-800">
          <div>
            <Modal.Title as="h2" class="text-base font-medium text-white">
              {isEditing() ? "Edit Host" : "Add Host"}
            </Modal.Title>
            <Modal.Subtitle class="text-xs text-neutral-500 mt-0.5">
              {isEditing()
                ? "Update host connection settings or delete this host."
                : "Connect a local socket or remote Docker host via SSH or TCP/TLS."}
            </Modal.Subtitle>
          </div>
          <Modal.Close
            type="button"
            class="p-1 rounded text-neutral-400 hover:bg-neutral-800 hover:text-white cursor-pointer">
            ✕
          </Modal.Close>
        </Modal.Header>

        <AddHostForm
          initialHost={props.editingHost}
          onSubmit={handleSubmit}
          onDelete={props.onDelete ? handleDelete : undefined}
          onCancel={() => props.onOpenChange(false)}
          bodyClass="py-4 max-h-[70vh] overflow-y-auto pr-0.5"
          footerClass="mt-0"
        />
      </Modal.Body>
    </Modal.Root>
  );
}

export default AddHostModal;
