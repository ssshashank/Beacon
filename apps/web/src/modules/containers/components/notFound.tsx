import { DetailEmptyState } from "../../../global/components/_common/emptyState";
import { ContainerIcon } from "../../../global/components/_icons/container";

export default function ContainerNotFound() {
  return (
    <div class="w-full h-full min-h-[240px] flex items-center justify-center">
      <DetailEmptyState
        icon={<ContainerIcon size={44} color="#525252" />}
        message="Container Not Found"
      />
    </div>
  );
}
