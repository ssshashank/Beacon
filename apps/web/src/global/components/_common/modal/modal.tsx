import { createEffect, createSignal, omit, ParentComponent, Show } from "solid-js";
import { Dynamic, Portal } from "@solidjs/web";
import { JSX } from "@solidjs/web/jsx-runtime";
import { PolymorphicComponent } from "../../../types";
import {
  PrimitiveButtonProps,
  PrimitiveDivProps,
  PrimitiveParagraphProps,
  PrimitiveSpanProps,
} from "../../../types/primitive";
import { _CN } from "../../../utils/cn";
import Container from "../container";
import { ModalContext, useModal } from "./context";

type ModalType = {
  children?: JSX.Element;
  open?: boolean; // control modal from parents
  onOpenChange?: (val: boolean) => void;
};

const ModalRoot: ParentComponent<ModalType> = (props) => {
  const [internalOpen, setInternalOpen] = createSignal<boolean>(false);
  const [trigger, setTrigger] = createSignal<HTMLElement>();
  const [content, setContent] = createSignal<HTMLElement>();

  const isOpen = () => props.open ?? internalOpen();
  const toggle = () => setOpen(!isOpen());
  const open = () => setOpen(true);
  const close = () => setOpen(false);

  const setOpen = (val: boolean) => {
    if (props.onOpenChange) {
      props.onOpenChange(val);
    } else {
      setInternalOpen(val);
    }
  };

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

  return (
    <ModalContext value={{ isOpen, toggle, open, close, setTrigger, setContent, trigger, content }}>
      {props?.children}
    </ModalContext>
  );
};

interface ModalTriggerBaseProps extends PrimitiveButtonProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
}
type ModalTriggerProps = PolymorphicComponent<ModalTriggerBaseProps, "button">;

const ModalTrigger = (props: ModalTriggerProps) => {
  const rest = omit(props, "as", "children", "ref", "style", "class");
  const ctx = useModal();

  return (
    <Dynamic
      component={props?.as || "button"}
      class={_CN("", props?.style, props?.class)}
      ref={(el: HTMLElement) => {
        props?.ref?.(el);
        ctx?.setTrigger(el);
      }}
      onClick={ctx?.open}
      {...rest}>
      {props?.children}
    </Dynamic>
  );
};

interface ModalBodyBaseProps extends PrimitiveDivProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
  /** `center` (default) or `top` — top aligns modal below viewport top with margin */
  placement?: "center" | "top";
}
type ModalBodyProps = PolymorphicComponent<ModalBodyBaseProps, "div">;

const ModalBody = (props: ModalBodyProps) => {
  const rest = omit(props, "as", "children", "ref", "style", "class", "placement");
  const ctx = useModal();
  const [visible, setVisible] = createSignal(false);
  const [mounted, setMounted] = createSignal(false);

  const isTopPlacement = () => (props.placement ?? "center") === "top";

  const dialogLayoutClass = () =>
    isTopPlacement()
      ? {
          base: "border-none p-0 m-0 bg-transparent fixed left-1/2 top-10 max-h-[calc(100vh-3rem)] max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain",
          open: "opacity-100 -translate-x-1/2 translate-y-0 scale-100",
          closed: "opacity-0 -translate-x-1/2 -translate-y-3 scale-95",
        }
      : {
          base: "border-none p-0 m-0 bg-transparent fixed left-1/2 top-1/2 max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain",
          open: "opacity-100 -translate-x-1/2 -translate-y-1/2 scale-100",
          closed: "opacity-0 -translate-x-1/2 -translate-y-[48%] scale-95",
        };

  // Closing waits for the 300 ms fade-out before unmounting. Reopening inside that window
  // cancels the pending unmount so the modal stays mounted while open.
  createEffect(
    () => ctx.isOpen(),
    (open) => {
      if (open) {
        setMounted(true);
        const frame = requestAnimationFrame(() => setVisible(true));
        return () => cancelAnimationFrame(frame);
      }
      setVisible(false);
      const unmountTimer = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(unmountTimer);
    }
  );

  return (
    <Show when={mounted()}>
      <Portal>
        <div
          class={_CN(
            "fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px] transition-opacity duration-300 ease-out",
            visible() ? "opacity-100" : "opacity-0"
          )}
          aria-hidden="true"
          onClick={() => ctx.close()}
        />
        <Dynamic
          component={props?.as || "div"}
          data-visible={visible() ? "true" : "false"}
          class={_CN(
            dialogLayoutClass().base,
            "z-50 transition-all duration-300 ease-out",
            visible() ? dialogLayoutClass().open : dialogLayoutClass().closed,
            "rounded-sm bg-gray-100 p-2",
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

interface ModalActionButtonBaseProps extends PrimitiveButtonProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
}
type ModalActionButtonProps = PolymorphicComponent<ModalActionButtonBaseProps, "button">;

const ModalActionButton = (props: ModalActionButtonProps) => {
  const rest = omit(props, "as", "children", "ref", "style", "class");

  return (
    <Dynamic component={props?.as || "button"} ref={props?.ref} class={_CN("", props?.style, props?.class)} {...rest}>
      {props?.children}
    </Dynamic>
  );
};

interface ModalTitleBaseProps extends PrimitiveSpanProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
}
type ModalTitleProps = PolymorphicComponent<ModalTitleBaseProps, "span">;

const ModalTitle = (props: ModalTitleProps) => {
  const rest = omit(props, "as", "children", "ref", "style", "class");

  return (
    <Dynamic component={props?.as || "span"} ref={props?.ref} class={_CN("", props?.style, props?.class)} {...rest}>
      {props?.children}
    </Dynamic>
  );
};

interface ModalSubtitleBaseProps extends PrimitiveParagraphProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
}
type ModalSubtitleProps = PolymorphicComponent<ModalSubtitleBaseProps, "p">;

const ModalSubtitle = (props: ModalSubtitleProps) => {
  const rest = omit(props, "as", "children", "ref", "style", "class");

  return (
    <Dynamic component={props?.as || "p"} ref={props?.ref} class={_CN("", props?.style, props?.class)} {...rest}>
      {props?.children}
    </Dynamic>
  );
};

interface ModalCloseBaseProps extends PrimitiveButtonProps {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
  class?: string;
}
type ModalCloseProps = PolymorphicComponent<ModalCloseBaseProps, "button">;

const ModalClose = (props: ModalCloseProps) => {
  const rest = omit(props, "as", "children", "ref", "style", "class");
  const ctx = useModal();

  return (
    <Dynamic
      component={props?.as || "button"}
      ref={props?.ref}
      class={_CN("", props?.style, props?.class)}
      onClick={ctx?.close}
      {...rest}>
      {props?.children}
    </Dynamic>
  );
};

const Modal = {
  Root: ModalRoot,
  Trigger: ModalTrigger,
  Body: ModalBody,
  Header: Container,
  Footer: Container,
  Content: Container,
  Title: ModalTitle,
  Subtitle: ModalSubtitle,
  ActionBtn: ModalActionButton,
  Close: ModalClose,
};

export { Modal };
