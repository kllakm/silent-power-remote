import { act, fireEvent, render, screen } from "@testing-library/react";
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
import { SwipeSettings } from "@/components/remote/SwipeSettings";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "@/lib/settings";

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

function renderSettings(path = "/app/settings") {
  const Component = Route.options.component as unknown as RouteComponent;
  const rootRoute = createRootRoute({ component: () => <Outlet /> });
  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/app/settings",
    component: Component,
  });
  const swipeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/app/settings/swipe",
    component: SwipeSettings,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([settingsRoute, swipeRoute]),
    history: createMemoryHistory({ initialEntries: [path] }),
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
    fireEvent.click(await screen.findByRole("link", { name: /Swipe actions/ }));
    expect(await screen.findByRole("switch", { name: "Swipe for quick actions" })).toBeTruthy();
  });
});

describe("swipe action picker", () => {
  beforeEach(() => {
    localStorage.clear();
    saveSettings({ ...DEFAULT_SETTINGS, swipeRight: "lock" });
    mocks.native = false;
  });
  it("keeps a changed action as a draft until Done", async () => {
    renderSettings("/app/settings/swipe");
    fireEvent.click(await screen.findByRole("button", { name: "Change swipe right" }));
    fireEvent.click(await screen.findByRole("radio", { name: "Sleep" }));
    expect(loadSettings().swipeRight).toBe("lock");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(loadSettings().swipeRight).toBe("sleep");
    expect(loadSettings().swipeLeft).toBe("shutdown");
  });
  it("preserves the saved choice when the picker is dismissed", async () => {
    renderSettings("/app/settings/swipe");
    fireEvent.click(await screen.findByRole("button", { name: "Change swipe right" }));
    fireEvent.click(await screen.findByRole("radio", { name: "Restart" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(loadSettings().swipeRight).toBe("lock");
  });
  it("does not offer Wake to browsers", async () => {
    renderSettings("/app/settings/swipe");
    await settle();
    fireEvent.click(await screen.findByRole("button", { name: "Change swipe right" }));
    await screen.findByRole("radio", { name: "Sleep" });
    expect(screen.queryByRole("radio", { name: "Wake" })).toBeNull();
  });
  it("offers Wake on Android", async () => {
    mocks.native = true;
    renderSettings("/app/settings/swipe");
    await settle();
    fireEvent.click(await screen.findByRole("button", { name: "Change swipe right" }));
    expect(await screen.findByRole("radio", { name: "Wake" })).toBeTruthy();
  });
});
