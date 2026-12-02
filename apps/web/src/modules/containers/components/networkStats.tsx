import { createMemo, For } from "solid-js";
import { NetworkIcons } from "../../../global/components/_icons/network";
import { SectionCard } from "../../../global/components/_common/card";
import { BAR_WIDTH, GAP } from "../constant";
import { formatRate, formatStreamByte } from "../mapper";
import { createBarChartBuffer, StatBadge } from "./statsShared";

export function NetworkStats(props: any) {
  const { containerRef, displayBars } = createBarChartBuffer<any, any>(
    () => props.stats || [],
    (item) => item?.network ?? null,
    null
  );

  const currentNetwork = createMemo(() => {
    const list = props.stats;
    return list.at(-1)?.network ?? {
      rxRate: 0,
      txRate: 0,
    };
  });

  return (
    <SectionCard icon={<NetworkIcons size={14} color="#ffd600" />} title="Network" divided={false}>
      <div class="flex items-center justify-between pt-5 flex-wrap gap-y-2">
        <div class="flex items-center gap-2 flex-wrap">
          <StatBadge label="Read:" value={formatRate(currentNetwork()?.rxRate)} />
          <StatBadge label="Write:" value={formatRate(currentNetwork()?.txRate)} />
        </div>
      </div>
      <div
        ref={containerRef}
        class="flex w-full items-end h-20 mt-10 overflow-hidden"
        style={{ gap: `${GAP}px` }}>
        <For each={displayBars()}>
          {(val) => {
            const read = Number.isNaN(val?.rxRate) ? 1 : (val?.rxRate > 0 ? formatStreamByte(val?.rxRate) : 1);
            const write = Number.isNaN(val?.txRate) ? 1 : (val?.txRate > 0 ? formatStreamByte(val?.txRate) : 1);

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
                    "background-color": "#E56641",
                  }}
                />
                <div
                  class="w-full"
                  style={{
                    height: `${write}px`,
                    "background-color": "#F4D35E",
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
