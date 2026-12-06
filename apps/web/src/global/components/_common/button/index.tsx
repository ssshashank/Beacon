import { Component, omit, Show } from "solid-js";
import { Dynamic } from "@solidjs/web";
import { JSX } from "@solidjs/web/jsx-runtime";
import { As, PolymorphicComponent } from "../../../types";
import { PrimitiveButtonProps, PrimitiveParagraphProps } from "../../../types/primitive";
import { _CN } from "../../../utils/cn";
import { Spinner } from "../spinner";

type ButtonVariant = "default" | "secondary" | "danger" | "ghost" | "unstyled";
type ButtonSize = "sm" | "md" | "icon" | "none";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default: "bg-btn-bg rounded text-[1rem]",
  secondary:
    "bg-[#222326] hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700/60 rounded-md font-medium",
  danger:
    "bg-[#222326] hover:bg-red-950/60 text-neutral-300 hover:text-red-400 border border-neutral-700/60 rounded-md font-medium",
  ghost: "rounded text-neutral-400 hover:bg-neutral-800 hover:text-white",
  unstyled: "",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs gap-1.5",
  md: "p-3 text-[1rem] gap-3",
  icon: "p-1 gap-1",
  none: "",
};

interface ButtonBaseProps extends PrimitiveButtonProps {
  as?: keyof JSX.IntrinsicElements | Component<any>;
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  class?: string;
  type?: "reset" | "submit" | "button";
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}
type ButtonProps = PolymorphicComponent<ButtonBaseProps, "button">;

/**
 * Reusable polymorphic Button supporting consistent variants, sizes, and loading state.
 */
const Button = (props: ButtonProps) => {
  const rest = omit(props, "as", "ref", "children", "class", "type", "variant", "size", "loading", "disabled");
  const variantClass = () => VARIANT_CLASSES[props.variant ?? "default"];
  const sizeClass = () => SIZE_CLASSES[props.size ?? "md"];
  const isDisabled = () => Boolean(props.disabled || props.loading);

  return (
    <Dynamic
      component={props.as || "button"}
      ref={props.ref}
      type={props?.type || "button"}
      disabled={isDisabled()}
      class={_CN(
        props.variant === "unstyled"
          ? ""
          : "inline-flex items-center justify-center outline-none cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
        variantClass(),
        sizeClass(),
        props?.class
      )}
      {...rest}>
      <Show when={props.loading}>
        <Spinner size={13} />
      </Show>
      {props.children}
    </Dynamic>
  );
};

interface ButtonTextBaseProps extends PrimitiveParagraphProps, As {
  children?: JSX.Element;
  ref?: (el: HTMLElement) => void;
  style?: string;
}
type ButtonTextProps = PolymorphicComponent<ButtonTextBaseProps, "p">;

const ButtonText = (props: ButtonTextProps) => {
  const rest = omit(props, "children", "as", "style");
  return (
    <Dynamic component={props?.as || "p"} class={_CN("text-sm", props?.style)} {...rest}>
      {props?.children}
    </Dynamic>
  );
};

export { Button, ButtonText };
export type { ButtonVariant, ButtonSize, ButtonProps };
