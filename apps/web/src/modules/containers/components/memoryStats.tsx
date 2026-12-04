import { createMemo, For } from "solid-js";
import { MemoryIcons } from "../../../global/components/_icons/memory";
import { SectionCard } from "../../../global/components/_common/card";
import { formatBytes } from "../mapper";
import { BAR_WIDTH, GAP } from "../constant";
import { createBarChartBuffer, StatBadge } from "./statsShared";

export function MemoryStats(props: any) {
  const { containerRef, displayBars } = createBarChartBuffer<any, number>(
    () => props.stats || [],
    (item) => item?.memory?.memoryUsagePercentage ?? 0,
    0
  );

  const currentMemory = createMemo(() => {
    const list = props.stats;
    return list.at(-1)?.memory ?? {};
  });

  return (
    <SectionCard
      icon={<MemoryIcons size={14} color="#8b4be3" />}
      title="Memory"
      divided={false}
      headerAction={
        <span class="flex text-sm text-gray-500">
          <h3 class="text-xl text-gray-500">
            {currentMemory()?.memoryUsagePercentage?.toFixed(2) ?? 0}
          </h3>&nbsp;%
        </span>
      }>
      <div class="flex items-center justify-between pt-5 flex-wrap gap-y-2">
        <StatBadge label="Used Memory:" value={formatBytes(currentMemory()?.usedMemory)} />
        <div class="flex items-center gap-2 flex-wrap">
          <StatBadge label="Total Memory:" value={formatBytes(currentMemory()?.availableMemory)} />
          <StatBadge label="Current usage:" value={formatBytes(currentMemory()?.memoryUsage)} />
        </div>
      </div>
      <div
        ref={containerRef}
        class="flex w-full items-end h-20 mt-10 overflow-hidden"
        style={{ gap: `${GAP}px` }}>
        <For each={displayBars()}>
          {(val) => {
            const heightFactor = Math.max(val, 1);

            return (
              <div
                class="bg-[#8b4be3] rounded-none shrink-0 origin-bottom transition-all duration-300"
                style={{
                  width: `${BAR_WIDTH}px`,
                  height: `${heightFactor}px`,
                }}
              />
            );
          }}
        </For>
      </div>
    </SectionCard>
  );
}
