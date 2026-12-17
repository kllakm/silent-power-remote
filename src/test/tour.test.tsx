import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FirstLaunchTour } from "@/components/remote/FirstLaunchTour";
import { finishTour, shouldShowTour, TOUR_KEY } from "@/lib/tour";
import { dismissOpenOverlay } from "@/lib/android-back";

describe("first-launch tour preference", () => {
  beforeEach(() => localStorage.clear());
  it("shows on a new Android installation with no PCs", () => {
    expect(shouldShowTour(true, 0)).toBe(true);
  });
  it("does not show automatically for existing paired users", () => {
    expect(shouldShowTour(true, 1)).toBe(false);
  });
  it("never shows automatically in a browser", () => {
    expect(shouldShowTour(false, 0)).toBe(false);
  });
  it("does not show again after finishing or skipping", () => {
    finishTour();
    expect(shouldShowTour(true, 0)).toBe(false);
  });
  it("preserves pairing and settings when marking the tour seen", () => {
    localStorage.setItem("paired_pcs", "saved-pairing");
    localStorage.setItem("remote_settings", "saved-settings");
    finishTour();
    expect(localStorage.getItem("paired_pcs")).toBe("saved-pairing");
    expect(localStorage.getItem("remote_settings")).toBe("saved-settings");
  });
});

describe("guided tour controls", () => {
  beforeEach(() => localStorage.clear());
  function setup() {
    const onClose = vi.fn();
    const onPair = vi.fn();
    const view = render(<FirstLaunchTour open onClose={onClose} onPair={onPair} />);
    return { ...view, onClose, onPair };
  }
  it("supports Next and Back without completing the tour", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("heading", { name: "Pair with a QR code" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Back$/ }));
    expect(screen.getByRole("heading", { name: "Install the PC app" })).toBeTruthy();
    expect(localStorage.getItem(TOUR_KEY)).toBeNull();
  });
  it("Skip marks seen and closes without starting the camera", () => {
    const { onClose, onPair } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onPair).not.toHaveBeenCalled();
    expect(shouldShowTour(true, 0)).toBe(false);
  });
  it("finishes into pairing only after the final explicit action", () => {
    const { onClose, onPair } = setup();
    for (let index = 0; index < 3; index++)
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onPair).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Pair your first PC" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onPair).toHaveBeenCalledOnce();
    expect(shouldShowTour(true, 0)).toBe(false);
  });
  it("native Back goes to the previous tour screen before dismissing", async () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    act(() => {
      expect(dismissOpenOverlay()).toBe(true);
    });
    await screen.findByRole("heading", { name: "Install the PC app" });
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      dismissOpenOverlay();
    });
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(shouldShowTour(true, 0)).toBe(false);
  });
  it("replaying starts at screen one even after the tour was seen", () => {
    finishTour();
    const { rerender, onClose, onPair } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    rerender(<FirstLaunchTour open={false} onClose={onClose} onPair={onPair} />);
    rerender(<FirstLaunchTour open onClose={onClose} onPair={onPair} />);
    expect(screen.getByRole("heading", { name: "Install the PC app" })).toBeTruthy();
  });
});
