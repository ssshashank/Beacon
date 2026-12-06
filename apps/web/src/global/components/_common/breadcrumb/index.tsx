import { useLocation, useNavigate } from "@solidjs/router";
import { createMemo, For, Show } from "solid-js";
import { Dynamic } from "@solidjs/web";
import { JSX } from "@solidjs/web/jsx-runtime";
import { BreadcrumbOptions, BreadcrumbType, createBreadcrumb } from "../../../reactivity/createBreadcrumb";
import { _CN } from "../../../utils/cn";
import { ChevronRightIcon } from "../../_icons/chevronRight";

export interface BreadcrumbProps {
  /** Optional explicit items; when omitted, derives crumbs from the current router pathname. */
  items?: BreadcrumbType[];
  options?: BreadcrumbOptions;
  separator?: JSX.Element;
  class?: string;
}

/**
 * Reusable breadcrumb bar adapted for Beacon's dark UI.
 * Links every navigable ancestor level and renders the active page as plain text.
 */
export function Breadcrumb(props: BreadcrumbProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const crumbs = createMemo<BreadcrumbType[]>(() =>
    props.items ?? createBreadcrumb(location?.pathname, props.options)
  );

  return (
    <nav aria-label="Breadcrumb" class={_CN("flex items-center gap-1 min-w-0", props.class)}>
      <For each={crumbs()}>
        {(crumb, index) => {
          const isLast = () => index() >= crumbs().length - 1;

          return (
            <span class="inline-flex items-center gap-1 min-w-0">
              <Dynamic
                component={crumb.clickable ? "a" : "span"}
                href={crumb.clickable ? crumb.href : undefined}
                aria-current={isLast() ? "page" : undefined}
                onClick={
                  crumb.clickable
                    ? (e: MouseEvent) => {
                        e.preventDefault();
                        navigate(crumb.href);
                      }
                    : undefined
                }
                class={[
                  "inline-flex items-center gap-1.5 text-xs transition-colors min-w-0",
                  crumb.clickable
                    ? "cursor-pointer text-neutral-400 hover:text-white"
                    : "cursor-default",
                  isLast() ? "text-neutral-100 font-medium" : "text-neutral-400",
                ]}>
                <Show when={crumb.icon && !isLast()}>
                  <Dynamic component={crumb.icon} size={13} class="shrink-0 opacity-80" />
                </Show>
                <span
                  class={[
                    "truncate",
                    crumb.clickable ? "hover:underline underline-offset-2" : "",
                  ]}>
                  {crumb.title}
                </span>
              </Dynamic>
              <Show when={!isLast()}>
                <span aria-hidden="true" class="text-neutral-600 flex items-center shrink-0">
                  {props.separator ?? <ChevronRightIcon size={14} />}
                </span>
              </Show>
            </span>
          );
        }}
      </For>
    </nav>
  );
}
