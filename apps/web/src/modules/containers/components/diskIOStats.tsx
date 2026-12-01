import { createMemo, For } from "solid-js";
import { DiskIOIcons } from "../../../global/components/_icons/diskIO";
import { SectionCard } from "../../../global/components/_common/card";
import { formatRate, formatStreamByte } from "../mapper";
import { BAR_WIDTH, GAP } from "../constant";
import { createBarChartBuffer, StatBadge } from "./statsShared";

export function DiskIOStats(props: any) {
  const { containerRef, displayBars } = createBarChartBuffer<any, any>(
    () => props.stats || [],
    (item) => item?.disk ?? null,
    null
  );

  const currentDisk = createMemo(() => {
    const list = props.stats;
    return list.at(-1)?.disk ?? {
      read: 0,
      write: 0,
    };
  });

  return (
    <SectionCard icon={<DiskIOIcons size={14} color="#FF788D" />} title="Disk" divided={false}>
      <div class="flex items-center justify-between pt-5 flex-wrap gap-y-2">
        <div class="flex items-center gap-2 flex-wrap">
          <StatBadge label="Read :" value={formatRate(currentDisk()?.read)} />
          <StatBadge label="Write:" value={formatRate(currentDisk()?.write)} />
        </div>
      </div>
      <div
        ref={containerRef}
        class="flex w-full items-end h-20 mt-10 overflow-hidden"
        style={{ gap: `${GAP}px` }}>
        <For each={displayBars()}>
          {(val) => {
            const read = Number.isNaN(val?.read) ? 1 : (val?.read > 0 ? formatStreamByte(val?.read) : 1);
            const write = Number.isNaN(val?.write) ? 1 : (val?.write > 0 ? formatStreamByte(val?.write) : 1);

            return (
              <div
                class="flex h-full shrink-0 flex-col justify-end transition-all origin-bottom"
                style={{
                  width: `${BAR_WIDTH}px`,
                }}>
                <div
                  class="w-full"
                  style={{
                    height: `${read}px`,
                    "background-color": "#3BA2FA",
                  }}
                />
                <div
                  class="w-full"
                  style={{
                    height: `${write}px`,
                    "background-color": "#FF788D",
                  }}
                />
              </div>
            );
          }}
        </For>
      </div>
    </SectionCard>
  );
}
