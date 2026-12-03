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
    exitApp: vi.fn(async () => undefined),
  },
}));

describe("Android Back navigation", () => {
  beforeEach(() => {
    mocks.native = true;
    mocks.backListener = null;
    mocks.remove.mockReset();
    vi.mocked(App.addListener).mockClear();
    vi.mocked(App.exitApp).mockClear();
  });

  it("runs the page's Back action and removes the listener on cleanup", async () => {
    const onBack = vi.fn();
    const cleanup = await registerAndroidBack(onBack);

    mocks.backListener?.();
    expect(onBack).toHaveBeenCalledOnce();
    expect(App.exitApp).not.toHaveBeenCalled();

    cleanup();
    expect(mocks.remove).toHaveBeenCalledOnce();
  });

  it("does not intercept Back in a web browser", async () => {
    mocks.native = false;

    await registerAndroidBack();

    expect(App.addListener).not.toHaveBeenCalled();
    expect(App.exitApp).not.toHaveBeenCalled();
  });

  it.each([
    { path: "/app/settings", title: "Settings" },
    { path: "/app/pc/test-pc", title: "Studio PC" },
  ])("returns from $title to the PC list, then exits on the next Back gesture", async ({ path, title }) => {
    const rootRoute = createRootRoute({ component: () => <Outlet /> });
    const listRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/app",
      component: () => <><AppBar title="SilentPower" /><div>PC list</div></>,
    });
    const settingsRoute = createRoute({
      getParentRoute: () => rootRoute,
      path,
      component: () => <AppBar title={title} back />,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([listRoute, settingsRoute]),
      history: createMemoryHistory({ initialEntries: [path] }),
    });
    render(<RouterProvider router={router} />);

    await screen.findByRole("heading", { name: title });
    await waitFor(() => expect(mocks.backListener).not.toBeNull());
    await act(async () => mocks.backListener?.());

    await screen.findByText("PC list");
    expect(router.state.location.pathname).toBe("/app");
    expect(App.exitApp).not.toHaveBeenCalled();
    await waitFor(() => expect(App.addListener).toHaveBeenCalledTimes(2));
    await act(async () => mocks.backListener?.());
    expect(App.exitApp).toHaveBeenCalledOnce();
  });

  it("exits when Back is pressed after launching directly on the PC list", async () => {
    const rootRoute = createRootRoute({ component: () => <Outlet /> });
    const listRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/app",
      component: () => <AppBar title="SilentPower" />,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([listRoute]),
      history: createMemoryHistory({ initialEntries: ["/app"] }),
    });
    render(<RouterProvider router={router} />);

    await screen.findByRole("heading", { name: "SilentPower" });
    await waitFor(() => expect(mocks.backListener).not.toBeNull());
    await act(async () => mocks.backListener?.());

    expect(App.exitApp).toHaveBeenCalledOnce();
  });
});
