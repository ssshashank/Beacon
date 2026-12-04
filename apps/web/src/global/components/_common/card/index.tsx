import { omit, ParentComponent } from "solid-js";
import { Dynamic } from "@solidjs/web";
import { JSX } from "@solidjs/web/jsx-runtime";
import { As, PolymorphicComponent } from "../../../types";
import { PrimitiveImageProps, PrimitiveSpanProps } from "../../../types/primitive";
import { _CN } from "../../../utils/cn";

type CardType = {
  children?: JSX.Element;
  style?: string;
};

const Card: ParentComponent<CardType> = (props) => {
  return <div class={_CN("rounded-sm bg-gray-100", props?.style)}>{props?.children}</div>;
};

interface CardSubtitleBaseProps extends PrimitiveSpanProps, As {
  children?: JSX.Element;
  style?: string;
  ref?: (el: HTMLElement) => void;
}
type CardSubtitleProps = PolymorphicComponent<CardSubtitleBaseProps, "span">;

const CardSubtitle = (props: CardSubtitleProps) => {
  const rest = omit(props, "children", "style", "ref", "as");

  return (
    <Dynamic component={props?.as || "span"} class={_CN("", props?.style)} ref={props?.ref} {...rest}>
      {props?.children}
    </Dynamic>
  );
};

interface CardImageBaseProps extends PrimitiveImageProps {
  style?: string;
}
type CardImageProps = PolymorphicComponent<CardImageBaseProps, "img">;

const CardImage = (props: CardImageProps) => {
  const rest = omit(props, "style");

  return <img class={_CN("w-6 h-6 flex items-center justify-center rounded-md cursor-pointer", props?.style)} {...rest} />;
};

export interface SectionCardProps {
  icon?: JSX.Element;
  title: string;
  headerAction?: JSX.Element;
  divided?: boolean;
  class?: string;
  bodyClass?: string;
  children?: JSX.Element;
}

/**
 * Reusable dark info-section card with an icon + title header and optional divider.
 */
const SectionCard = (props: SectionCardProps) => {
  const isDivided = () => props.divided ?? true;

  return (
    <div class={_CN("h-fit rounded bg-[#151619] p-3 min-w-0", props.class)}>
      <div
        class={_CN(
          "flex items-center justify-between gap-3",
          isDivided() && "border-b-[0.03px] pb-3 border-neutral-700"
        )}>
        <div class="flex items-center justify-start gap-3 min-w-0">
          {props.icon}
          <span class="text-md font-medium truncate">{props.title}</span>
        </div>
        {props.headerAction}
      </div>
      <div class={_CN("text-gray-200 min-w-0", isDivided() ? "pt-2" : "", props.bodyClass)}>
        {props.children}
      </div>
    </div>
  );
};

export { Card, CardSubtitle, CardImage, SectionCard };
