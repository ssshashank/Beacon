import { createMemo, createSignal, onCleanup } from "solid-js";
import { JSX } from "@solidjs/web/jsx-runtime";
import { BAR_WIDTH, GAP } from "../constant";

/**
 * Shared badge pill for container resource metric readouts.
 */
export function StatBadge(props: { label: string; value: JSX.Element }) {
  return (
    <div class="px-3 py-0.5 w-fit rounded-md flex items-center gap-2 bg-gray-500/20 flex-wrap">
      <p class="text-gray-500">{props.label}</p>
      {props.value}
    </div>
  );
}

/**
 * Tracks container width via ResizeObserver and pads/slices streaming stat points to fit bar capacity.
 */
export function createBarChartBuffer<T, R>(
  getList: () => T[],
  mapItem: (item: T) => R,
  padValue: R
) {
  const [width, setWidth] = createSignal<number>(0);
  let observer: ResizeObserver | undefined;

  const containerRef = (el: HTMLDivElement) => {
    observer = new ResizeObserver(([entry]) => {
      setWidth(entry.contentRect.width);
    });
    observer.observe(el);
  };

  onCleanup(() => observer?.disconnect());

  const bufferSize = createMemo(() => Math.max(1, Math.floor((width() + GAP) / (BAR_WIDTH + GAP))));

  const displayBars = createMemo(() => {
    const cap = bufferSize();
    const list = getList() || [];

    if (list.length < cap) {
      const pad = new Array<R>(cap - list.length).fill(padValue);
      return [...pad, ...list.map(mapItem)];
    }

    return list.slice(-cap).map(mapItem);
  });

  return { containerRef, displayBars };
}
