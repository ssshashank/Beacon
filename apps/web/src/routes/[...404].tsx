import { Title } from "@solidjs/meta";
import type { RouteDefinition } from "@solidjs/router";
import { httpStatus } from "@solidjs/web";
import { NotFoundState } from "../global/components/_common/emptyState";

// Sets HTTP 404 when SSR is enabled while keeping client fallback consistent.
export const route = {
  preload: () => httpStatus(404),
} satisfies RouteDefinition;

export default function NotFound() {
  return (
    <main class="w-screen h-screen bg-[#0A0A0B] flex items-center justify-center">
      <Title>Page Not Found - Beacon</Title>
      <NotFoundState
        title="Page Not Found"
        message="The page you requested does not exist."
        actionLabel="Go to Containers"
        actionTo="/containers"
      />
    </main>
  );
}
