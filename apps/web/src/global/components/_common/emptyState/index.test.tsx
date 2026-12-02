import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { NotFoundState } from "./index";

const mockNavigate = vi.fn();

vi.mock("@solidjs/router", () => ({
  useNavigate: () => mockNavigate,
}));

describe("NotFoundState", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders 404 title, message, and navigates back on action click", async () => {
    const { getByText } = render(() => (
      <NotFoundState
        title="Container Not Found"
        message="Missing container ID"
        actionLabel="Back to Containers"
        actionTo="/containers"
      />
    ));

    expect(getByText("404")).toBeInTheDocument();
    expect(getByText("Container Not Found")).toBeInTheDocument();
    expect(getByText("Missing container ID")).toBeInTheDocument();

    fireEvent.click(getByText("Back to Containers"));
    expect(mockNavigate).toHaveBeenCalledWith("/containers", { replace: true });
  });
});
