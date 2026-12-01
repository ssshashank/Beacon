import { createMemo, For } from "solid-js";
import { CPUIcons } from "../../../global/components/_icons/cpu";
import { SectionCard } from "../../../global/components/_common/card";
import { BAR_WIDTH, GAP } from "../constant";
import { createBarChartBuffer, StatBadge } from "./statsShared";

export function CPUStats(props: any) {
  const { containerRef, displayBars } = createBarChartBuffer<any, number>(
    () => props.stats || [],
    (item) => item?.cpu?.current ?? 0,
    0
  );

  const currentCPU = createMemo(() => {
    const list = props.stats || [];
    return list.at(-1)?.cpu?.current ?? 0;
  });

  const peakCPU = createMemo(() => {
    const values = props.stats || [];
    if (!values.length) return 0;
    return Math.max(...values.map((point: any) => point?.cpu?.current ?? 0));
  });

  const avgCPU = createMemo(() => {
    const list = props.stats || [];
    if (!list.length) return 0;
    return list.reduce((sum: number, point: any) => sum + (point?.cpu?.current ?? 0), 0) / list.length;
  });

  return (
    <SectionCard
      icon={<CPUIcons size={14} color="#82f969" />}
      title="CPU"
      divided={false}
      headerAction={
        <span class="flex text-sm text-gray-500">
          <h3 class="text-xl text-gray-500">{currentCPU()?.toFixed(2)}</h3>&nbsp;%
        </span>
      }>
      <div class="flex items-center justify-between pt-5 flex-wrap gap-y-2">
        <StatBadge
          label="Cores :"
          value={typeof props.cpuCores === "function" ? props.cpuCores() : props.cpuCores || 0}
        />
        <div class="flex items-center gap-2 flex-wrap">
          <StatBadge label="Avg CPU:" value={`${avgCPU()?.toFixed(2)} %`} />
          <StatBadge label="Peak CPU:" value={`${peakCPU()?.toFixed(2)} %`} />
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
                class="bg-[#82f969] origin-bottom transition-all duration-300 rounded-xs shrink-0"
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
