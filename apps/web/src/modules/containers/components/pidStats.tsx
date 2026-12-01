import { createMemo } from "solid-js";
import { PortsIcon } from "../../../global/components/_icons/ports";
import { SectionCard } from "../../../global/components/_common/card";

export function PIdStats(props: any) {
  const currentPIDs = createMemo(() => {
    const list = props.stats;
    return list.at(-1)?.pids ?? {
      limit: 0,
      currentPId: 0,
    };
  });

  return (
    <SectionCard icon={<PortsIcon size={14} color="#df915e" />} title="PIds" divided={false}>
      <div class="flex items-center justify-between pt-5 flex-wrap gap-y-2">
        <div>
          <span class="text-neutral-500">
            Running:
          </span>
          <h1 class="text-2xl pt-2">
            {currentPIDs()?.currentPId}
          </h1>
        </div>
        <div class="flex flex-col items-end text-right">
          <span class="text-neutral-500 text-right">
            Limit:
          </span>
          <h3 class="text-2xl pt-2 text-right">
            {currentPIDs()?.limit && currentPIDs()?.limit > 0 && currentPIDs()?.limit < 1000000000000
              ? currentPIDs()?.limit
              : "Unlimited"}
          </h3>
        </div>
      </div>
    </SectionCard>
  );
}
