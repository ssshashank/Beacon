import { Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { JSX } from "@solidjs/web/jsx-runtime";
import { Button } from "../button";

export function DetailEmptyState(props: {
  icon: JSX.Element;
  message: string;
}) {
  return (
    <div class="w-full h-full flex flex-col items-center justify-center text-neutral-500 gap-3 select-none">
      {props.icon}
      <span class="text-sm">{props.message}</span>
    </div>
  );
}

// Reusable 404 / missing-resource view with an optional back navigation button.
export function NotFoundState(props: {
  icon?: JSX.Element;
  title?: string;
  message?: string;
  actionLabel?: string;
  actionTo?: string;
}) {
  const navigate = useNavigate();

  return (
    <div class="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-3 p-6 text-center select-none">
      <Show when={props.icon}>
        {props.icon}
      </Show>
      <span class="text-xs font-mono uppercase tracking-widest text-neutral-500">404</span>
      <h2 class="text-lg font-medium text-neutral-200">{props.title ?? "Page Not Found"}</h2>
      <p class="text-sm text-neutral-500 max-w-md">
        {props.message ?? "The requested resource does not exist or may have been removed."}
      </p>
      <Show when={props.actionTo}>
        <Button
          variant="secondary"
          size="sm"
          class="mt-2"
          onClick={() => navigate(props.actionTo!, { replace: true })}>
          {props.actionLabel ?? "Go Back"}
        </Button>
      </Show>
    </div>
  );
}
