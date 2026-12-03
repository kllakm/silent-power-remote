import { App } from "@capacitor/app";
import { act, render, screen, waitFor } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppBar } from "@/components/remote/AppBar";
import { registerAndroidBack } from "@/lib/android-back";

const mocks = vi.hoisted(() => ({
  native: true,
  backListener: null as null | (() => void),
  remove: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => mocks.native },
}));

vi.mock("@capacitor/app", () => ({
  App: {
    addListener: vi.fn(async (_event: string, listener: () => void) => {
      mocks.backListener = listener;
      return { remove: mocks.remove };
    }),
  },
}));

describe("Android Back navigation", () => {
  beforeEach(() => {
    mocks.native = true;
    mocks.backListener = null;
    mocks.remove.mockReset();
    vi.mocked(App.addListener).mockClear();
  });

  it("runs the page's Back action and removes the listener on cleanup", async () => {
    const onBack = vi.fn();
    const cleanup = await registerAndroidBack(onBack);

    mocks.backListener?.();
    expect(onBack).toHaveBeenCalledOnce();

    cleanup();
    expect(mocks.remove).toHaveBeenCalledOnce();
  });

  it("does not intercept Back in a web browser", async () => {
    mocks.native = false;

    await registerAndroidBack(vi.fn());

    expect(App.addListener).not.toHaveBeenCalled();
  });

  it("returns from Settings to the PC list when Android Back is pressed", async () => {
    const rootRoute = createRootRoute({ component: () => <Outlet /> });
    const listRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/app",
      component: () => <div>PC list</div>,
    });
    const settingsRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/app/settings",
      component: () => <AppBar title="Settings" back />,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([listRoute, settingsRoute]),
      history: createMemoryHistory({ initialEntries: ["/app/settings"] }),
    });
    render(<RouterProvider router={router} />);

    await screen.findByRole("heading", { name: "Settings" });
    await waitFor(() => expect(mocks.backListener).not.toBeNull());
    await act(async () => mocks.backListener?.());

    await screen.findByText("PC list");
    expect(router.state.location.pathname).toBe("/app");
  });
});
