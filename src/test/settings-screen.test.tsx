import { act, render, screen } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  type RouteComponent,
} from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/app_.settings";
import { DEFAULT_SETTINGS, saveSettings } from "@/lib/settings";

const mocks = vi.hoisted(() => ({ native: false }));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => mocks.native,
    getPlatform: () => "web",
  },
  registerPlugin: () => ({}),
}));

vi.mock("@capacitor/app", () => ({
  App: {
    addListener: vi.fn(async () => ({ remove: vi.fn(async () => undefined) })),
    exitApp: vi.fn(async () => undefined),
  },
}));

const SWITCH = "Relay fallback";

function renderSettings() {
  const Component = Route.options.component as unknown as RouteComponent;
  const rootRoute = createRootRoute({ component: () => <Outlet /> });
  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/app/settings",
    component: Component,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([settingsRoute]),
    history: createMemoryHistory({ initialEntries: ["/app/settings"] }),
  });
  render(<RouterProvider router={router} />);
}

/** Let the lazy native-platform check settle before asserting on it. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("remote settings screen", () => {
  beforeEach(() => {
    localStorage.clear();
    saveSettings(DEFAULT_SETTINGS);
    mocks.native = false;
  });

  it("offers the relay switch in the Android app", async () => {
    mocks.native = true;
    renderSettings();

    await screen.findByRole("heading", { name: "Settings" });
    await screen.findByRole("switch", { name: SWITCH });
  });

  it("hides the relay switch in a browser, where it would leave no working path", async () => {
    renderSettings();

    await screen.findByRole("heading", { name: "Settings" });
    await settle();
    expect(screen.queryByRole("switch", { name: SWITCH })).toBeNull();
    expect(screen.queryByText("Connection")).toBeNull();
  });

  it("keeps the switches that work in a browser", async () => {
    renderSettings();

    await screen.findByRole("heading", { name: "Settings" });
    await settle();
    expect(await screen.findByRole("switch", { name: "Confirm shut down & restart" })).toBeTruthy();
    expect(await screen.findByRole("switch", { name: "Swipe for quick actions" })).toBeTruthy();
  });
});
