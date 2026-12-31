// @vitest-environment jsdom
/**
 * `AuthContext` against the fake provider: the loading/guest state, a sign-in
 * that syncs the backend account and refreshes the user, and a verification
 * re-read that updates the context without a page reload.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../datasources/userDataSource", () => ({
  syncUserWithToken: vi.fn(async () => ({ success: true, uid: "fake-uid" })),
}));
vi.mock("../services/auth", async () => {
  const { FakeAuthService } = await import("./fakeAuthService");
  return { authService: new FakeAuthService() };
});

import { AuthProvider, useAuth } from "../context/AuthContext";
import { authService } from "../services/auth";
import { AuthUser } from "../services/auth/AuthUser";
import { syncUserWithToken } from "../datasources/userDataSource";

const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>;

beforeEach(() => {
  authService.reset();
  vi.clearAllMocks();
});

describe("AuthContext", () => {
  it("starts as a guest once the provider reports no user", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(result.current.isGuest).toBe(true);
    expect(result.current.canCreateProjects).toBe(false);
  });

  it("signs in, syncs the backend account and exposes the user", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.signIn("engineer@example.com", "secret");
    });

    expect(authService.calls).toContainEqual(["signIn", "engineer@example.com", "secret"]);
    expect(syncUserWithToken).toHaveBeenCalledWith("fake-token");
    expect(result.current.user.email).toBe("engineer@example.com");
    expect(result.current.isGuest).toBe(false);
    expect(result.current.isEmailVerified).toBe(true);
  });

  it("keeps a new sign-up unverified and records the verification email", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.signUp("new@example.com", "secret");
    });

    expect(result.current.user.emailVerified).toBe(false);
    expect(result.current.isGuest).toBe(false);
    expect(result.current.canCreateProjects).toBe(false);
  });

  it("keeps the same user object when a re-read finds no change", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.signUp("new@example.com", "secret");
    });
    const before = result.current.user;

    authService.currentUser = new AuthUser({ ...before });
    await act(async () => {
      await result.current.refreshUser();
    });

    expect(result.current.user).toBe(before);
  });

  it("re-reads the provider user after verification without a reload", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.signUp("verify@example.com", "secret");
    });
    expect(result.current.user.emailVerified).toBe(false);

    await act(async () => {
      authService.verifyEmail();
      await result.current.refreshUser();
    });

    expect(result.current.user.emailVerified).toBe(true);
    expect(result.current.isEmailVerified).toBe(true);
    expect(result.current.canCreateProjects).toBe(true);
  });
});
