import { useNavigate } from "@solidjs/router";
import { Component, For, Loading, omit, Show } from "solid-js";
import { Dynamic } from "@solidjs/web";
import { JSX } from "@solidjs/web/jsx-runtime";
import { _CN } from "../../../utils/cn";
import { createMediaQuery } from "../../../reactivity/createMediaQuery";
import { Button, ButtonProps, ButtonSize, ButtonVariant } from "../button";
import { SidebarPanelSkeleton } from "../skeleton";
import Tooltip from "../tooltip";

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: JSX.Element;
  component: Component<any>;
  navigateTo: string;
}

export interface SidebarProps {
  _navItems: SidebarNavItem[];
  isActiveRoutes: (path: string) => boolean;
  /** Reusable action elements rendered right above the nav items (e.g. a Modal trigger button). */
  topActions?: JSX.Element;
  /** Reusable action elements (e.g. Modal.Root + Modal.Trigger as={SidebarButton}) pinned to the rail footer. */
  actions?: JSX.Element;
  /** Optional footer slot rendered below actions at the bottom of the sidebar rail. */
  footer?: JSX.Element;
}

export interface SidebarButtonProps extends Omit<ButtonProps, "title"> {
  title?: string;
  placement?: "top" | "bottom" | "left" | "right";
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
  loading?: boolean;
  class?: string;
  ref?: (el: HTMLElement) => void;
  children?: JSX.Element;
}

/**
 * Reusable icon-rail button built on top of `Button` and `Tooltip`.
 * Works standalone (`onClick`) or directly as `<Modal.Trigger as={SidebarButton} />`.
 */
export function SidebarButton(props: SidebarButtonProps) {
  const rest = omit(props, "title", "placement", "variant", "size", "active", "class", "ref", "children");

  return (
    <Tooltip as="div" title={props.title} placement={props.placement ?? "right"}>
      <Button
        variant={props.variant ?? "ghost"}
        size={props.size ?? "icon"}
        ref={props.ref}
        aria-label={props["aria-label"] ?? props.title}
        class={_CN(
          "flex h-11 w-11 items-center justify-center rounded transition-all",
          props.active
            ? "md:bg-[#3B3B3B80] bg-gray-500 opacity-100 text-white"
            : "opacity-60 hover:opacity-100 text-gray-400 hover:bg-[#3B3B3B40] hover:text-white",
          props.class
        )}
        {...rest}>
        {props.children}
      </Button>
    </Tooltip>
  );
}

export function Sidebar(props: SidebarProps) {
  const navigate = useNavigate();
  const isDesktop = createMediaQuery("(min-width: 768px)");
  const activeItem = () => props._navItems.find((item) => props.isActiveRoutes(item.navigateTo));
  const activeDesktopItem = () => (isDesktop() ? activeItem() : undefined);

  return (
    <aside class="w-0 md:w-[400px] shrink-0 h-[calc(100vh-30px)] flex flex-col md:flex-row md:h-[calc(100vh-20px)]">
      <div
        class="fixed bottom-10 rounded-md left-0 w-fit mx-auto right-0 z-50 h-fit flex flex-row items-center bg-gray-800/30 justify-center p-1 gap-1 backdrop-blur-lg
          md:relative md:top-0 md:bottom-0 md:bg-transparent md:w-[60px] md:flex-col md:justify-between md:h-full md:border-r-[0.03px] md:border-neutral-800 md:rounded-none md:px-0 md:py-1">
        <div>
          <header class="hidden md:flex mb-4 items-center justify-center">
            <Tooltip as="span" title="Beacon" onClick={() => navigate("/")} class="cursor-pointer">
              <div class="flex size-10 items-center justify-center rounded bg-white text-neutral-950 font-extrabold text-lg shadow-sm">
                B
              </div>
            </Tooltip>
          </header>
          <div class="md:w-full items-center flex flex-row md:flex-col">
            <ul class="flex flex-row md:flex-col md:justify-start gap-1">
              <For each={props._navItems}>
                {(item) => (
                  <Tooltip
                    onClick={() => navigate(item.navigateTo)}
                    title={item.label}
                    as="li"
                    class={[
                      "flex h-11 w-11 items-center justify-center rounded transition-all cursor-pointer",
                      props.isActiveRoutes(item.navigateTo)
                        ? "md:bg-[#3B3B3B80] bg-gray-500 opacity-100 text-white"
                        : "opacity-50 hover:opacity-80 text-gray-400",
                    ]}>
                    {item.icon}
                  </Tooltip>
                )}
              </For>
            </ul>
          </div>
          <Show when={props.actions}>
            <div class="flex flex-row md:flex-col items-center gap-1 md:mt-auto md:pt-2 md:border-t-[0.03px] md:border-neutral-800/80">
              {props.actions}
            </div>
          </Show>
        </div>
        <Show when={props.topActions || props.footer}>
          <div class="hidden md:flex flex-col items-center gap-1">
            {props.topActions}
            {props.footer}
          </div>
        </Show>
      </div>
      <div class="hidden md:block flex-1 h-full overflow-y-auto pb-16 md:pb-0">
        <Show when={activeDesktopItem()} keyed>
          {(item) => (
            <Loading fallback={<div class="p-3"><SidebarPanelSkeleton /></div>}>
              <Dynamic component={item.component} label={item.label ?? ""} />
            </Loading>
          )}
        </Show>
      </div>
    </aside>
  );
}
