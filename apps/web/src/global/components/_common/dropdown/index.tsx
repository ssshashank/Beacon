import { createEffect, createSignal, omit, ParentComponent, Show } from "solid-js";
import { Dynamic, Portal } from "@solidjs/web";
import { JSX } from "@solidjs/web/jsx-runtime";
import { PolymorphicComponent } from "../../../types";
import { PrimitiveButtonProps, PrimitiveDivProps } from "../../../types/primitive";
import { _CN } from "../../../utils/cn";
import { createOutsideClick } from "../../../reactivity/createOutsideClick";
import { createFloatingPopper, Placement } from "../../../reactivity/createFloatingPopper";
import { DropdownContext, useDropdown } from "./context";

type DropdownType = {
  children?: JSX.Element;
  open?: boolean;
  onOpenChange?: (val: boolean) => void;
};

const Dropdown: ParentComponent<DropdownType> = (props) => {
  const [internalOpen, setInternalOpen] = createSignal(false);
  const [trigger, setTrigger] = createSignal<HTMLElement>();
  const [content, setContent] = createSignal<HTMLElement>();

  const isOpen = () => props.open ?? internalOpen();
  const setOpen = (val: boolean) => {
    if (props.onOpenChange) {
      props.onOpenChange(val);
    } else {
      setInternalOpen(val);
    }
  };

  const toggle = () => setOpen(!isOpen());
  const open = () => setOpen(true);
  const close = () => setOpen(false);

  createEffect(
    () => isOpen(),
    (open) => {
      if (!open) return;
      const handleEscape = (e: KeyboardEvent) => {
        if (e.key === "Escape") close();
      };
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  );

  createOutsideClick(isOpen, trigger, content, close);

  return (
    <DropdownContext value={{ isOpen, toggle, open, close, setTrigger, setContent, trigger, content }}>
      {props?.children}
    </DropdownContext>
  );
};

interface DropdownTriggerBaseProps extends PrimitiveButtonProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
}
type DropdownTriggerProps = PolymorphicComponent<DropdownTriggerBaseProps, "button">;

const DropdownTrigger = (props: DropdownTriggerProps) => {
  const rest = omit(props, "as", "ref", "children", "style", "class", "onClick");
  const ctx = useDropdown();

  return (
    <Dynamic
      aria-haspopup="menu"
      aria-expanded={ctx.isOpen()}
      data-state={ctx.isOpen() ? "open" : "closed"}
      component={props?.as || "button"}
      ref={(el: HTMLElement) => {
        props?.ref?.(el);
        ctx.setTrigger(el);
      }}
      class={_CN(
        !props?.as && "flex items-center justify-center cursor-pointer px-1 rounded text-sm w-full mx-auto focus:outline-gray-400",
        props?.style,
        props?.class
      )}
      onClick={(event: MouseEvent & { currentTarget: HTMLButtonElement; target: Element }) => {
        event.stopPropagation();
        ctx.toggle();
        if (typeof props.onClick === "function") props.onClick(event);
      }}
      {...rest}>
      {props?.children}
    </Dynamic>
  );
};

interface DropdownContentBaseProps extends PrimitiveDivProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
  /** Align menu's right edge with the trigger's right edge (for right-side action buttons). */
  alignEnd?: boolean;
  placement?: Placement;
}
type DropdownContentProps = PolymorphicComponent<DropdownContentBaseProps, "div">;

const DropdownContent = (props: DropdownContentProps) => {
  const rest = omit(props, "children", "style", "class", "ref", "as", "alignEnd", "placement");
  const ctx = useDropdown();

  const [visible, setVisible] = createSignal(false);
  const [mounted, setMounted] = createSignal(false);

  createEffect(
    () => ctx.isOpen(),
    (open) => {
      if (open) {
        setMounted(true);
        const frame = requestAnimationFrame(() => setVisible(true));
        return () => cancelAnimationFrame(frame);
      }
      setVisible(false);
      const timer = setTimeout(() => setMounted(false), 200);
      return () => clearTimeout(timer);
    }
  );

  createEffect(
    () => ctx.isOpen(),
    (open) => {
      if (!open) return;
      const placement = props.placement ?? (props.alignEnd ? "bottom-end" : "bottom-start");
      return createFloatingPopper(ctx.trigger, ctx.content, placement, 8);
    }
  );

  return (
    <Show when={mounted()}>
      <Portal>
        <Dynamic
          component={props?.as || "div"}
          role="menu"
          class={_CN(
            "rounded border-[0.5px] border-gray-300 bg-white p-2 shadow-md transition-all duration-200 ease-out",
            visible() ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-1.5 pointer-events-none",
            props?.style,
            props?.class
          )}
          ref={(node: HTMLElement) => {
            props?.ref?.(node);
            ctx.setContent(node);
          }}
          {...rest}>
          {props?.children}
        </Dynamic>
      </Portal>
    </Show>
  );
};

interface DropdownItemBaseProps extends PrimitiveDivProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
}
type DropdownItemProps = PolymorphicComponent<DropdownItemBaseProps, "div">;

const DropdownItem = (props: DropdownItemProps) => {
  const rest = omit(props, "children", "ref", "style", "class", "as");

  return (
    <Dynamic
      role="menuitem"
      data-slot="dropdown-item"
      data-variant="default"
      data-orientation="vertical"
      tabindex={0}
      aria-haspopup="menu"
      component={props?.as || "div"}
      ref={props?.ref}
      class={_CN(
        "outline-none cursor-pointer px-2 py-1 rounded text-sm mx-auto focus:bg-gray-100 hover:bg-gray-100",
        props?.style,
        props?.class
      )}
      {...rest}>
      {props?.children}
    </Dynamic>
  );
};

export { Dropdown, DropdownTrigger, DropdownContent, DropdownItem, useDropdown };
