/**
 * The provider-neutral frontend auth layer: `AuthUser`, the Firebase implementation of
 * `AuthService`, and the provider factory. Nothing here touches a DOM or the network;
 * `firebase/auth` is a fake so the tests can see what the service calls and returns.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { firebaseAuth, auth } = vi.hoisted(() => ({
  firebaseAuth: {
    createUserWithEmailAndPassword: vi.fn(),
    GoogleAuthProvider: vi.fn(),
    onAuthStateChanged: vi.fn(),
    sendEmailVerification: vi.fn(),
    sendPasswordResetEmail: vi.fn(),
    signInWithEmailAndPassword: vi.fn(),
    signInWithPopup: vi.fn(),
    signOut: vi.fn(),
  },
  auth: { currentUser: null },
}));

vi.mock("firebase/auth", () => firebaseAuth);
vi.mock("../services/auth/firebase", () => ({ auth }));

import { createAuthService, AuthService, AuthUser } from "../services/auth";
import { FirebaseAuthService, toAuthUser } from "../services/auth/FirebaseAuthService";

const firebaseUser = (overrides = {}) => ({
  uid: "uid-1",
  email: "user@example.com",
  emailVerified: true,
  displayName: "Osdag User",
  photoURL: "https://example.com/photo.png",
  getIdToken: vi.fn(async () => "id-token"),
  reload: vi.fn(async () => {}),
  ...overrides,
});

beforeEach(() => {
  auth.currentUser = null;
  vi.clearAllMocks();
});

describe("AuthUser", () => {
  it("keeps the fields components read and defaults the rest", () => {
    expect(new AuthUser({ uid: "u1" })).toEqual(
      expect.objectContaining({
        uid: "u1",
        email: "",
        emailVerified: false,
        displayName: null,
        photoURL: null,
      })
    );
  });

  it("is immutable", () => {
    const user = new AuthUser({ uid: "u1" });
    expect(Object.isFrozen(user)).toBe(true);
  });
});

describe("toAuthUser", () => {
  it("maps a Firebase user to the neutral shape", () => {
    expect(toAuthUser(firebaseUser())).toEqual(
      expect.objectContaining({
        uid: "uid-1",
        email: "user@example.com",
        emailVerified: true,
        displayName: "Osdag User",
        photoURL: "https://example.com/photo.png",
      })
    );
  });

  it("maps no user to null", () => {
    expect(toAuthUser(null)).toBeNull();
  });
});

describe("FirebaseAuthService", () => {
  const service = new FirebaseAuthService();

  it("is an AuthService", () => {
    expect(service).toBeInstanceOf(AuthService);
  });

  it("subscribes through the provider and hands over neutral users", () => {
    firebaseAuth.onAuthStateChanged.mockImplementation((_auth, handler) => {
      handler(firebaseUser());
      return "unsubscribe";
    });
    const callback = vi.fn();

    expect(service.onAuthStateChanged(callback)).toBe("unsubscribe");
    expect(callback).toHaveBeenCalledWith(expect.any(AuthUser));
    expect(callback.mock.calls[0][0].uid).toBe("uid-1");
  });

  it("returns the current user, or null", () => {
    expect(service.getCurrentUser()).toBeNull();
    auth.currentUser = firebaseUser();
    expect(service.getCurrentUser()).toEqual(expect.objectContaining({ uid: "uid-1" }));
  });

  it("reads an ID token, and null without a user or on failure", async () => {
    expect(await service.getIdToken()).toBeNull();

    auth.currentUser = firebaseUser();
    expect(await service.getIdToken()).toBe("id-token");
    expect(auth.currentUser.getIdToken).toHaveBeenCalledWith(false);

    const failing = firebaseUser({
      getIdToken: vi.fn(async () => {
        throw new Error("token failed");
      }),
    });
    auth.currentUser = failing;
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await service.getIdToken(true)).toBeNull();
    consoleError.mockRestore();
  });

  it("signs up, sends the verification email, and returns the user", async () => {
    const user = firebaseUser();
    firebaseAuth.createUserWithEmailAndPassword.mockResolvedValue({ user });

    const result = await service.signUp("user@example.com", "secret123");

    expect(firebaseAuth.createUserWithEmailAndPassword).toHaveBeenCalledWith(auth, "user@example.com", "secret123");
    expect(firebaseAuth.sendEmailVerification).toHaveBeenCalledWith(user);
    expect(result.user).toEqual(expect.objectContaining({ uid: "uid-1" }));
  });

  it("signs in with email and password", async () => {
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: firebaseUser() });

    const result = await service.signIn("user@example.com", "secret123");

    expect(firebaseAuth.signInWithEmailAndPassword).toHaveBeenCalledWith(auth, "user@example.com", "secret123");
    expect(result.user.uid).toBe("uid-1");
  });

  it("signs in with Google", async () => {
    firebaseAuth.signInWithPopup.mockResolvedValue({ user: firebaseUser({ emailVerified: true }) });

    const result = await service.signInWithGoogle();

    expect(firebaseAuth.GoogleAuthProvider).toHaveBeenCalled();
    expect(firebaseAuth.signInWithPopup).toHaveBeenCalled();
    expect(result.user.emailVerified).toBe(true);
  });

  it("signs out and resets the password", async () => {
    await service.signOut();
    await service.sendPasswordResetEmail("user@example.com");

    expect(firebaseAuth.signOut).toHaveBeenCalledWith(auth);
    expect(firebaseAuth.sendPasswordResetEmail).toHaveBeenCalledWith(auth, "user@example.com");
  });

  it("resends verification for the signed-in user, and refuses without one", async () => {
    auth.currentUser = firebaseUser();

    await service.sendEmailVerification();
    expect(firebaseAuth.sendEmailVerification).toHaveBeenCalledWith(auth.currentUser);

    auth.currentUser = null;
    await expect(service.sendEmailVerification()).rejects.toThrow("signed in");
  });

  it("reloads the provider user, or returns null without one", async () => {
    expect(await service.reloadUser()).toBeNull();

    const user = firebaseUser({ emailVerified: true });
    auth.currentUser = user;
    const result = await service.reloadUser();

    expect(user.reload).toHaveBeenCalled();
    expect(result.emailVerified).toBe(true);
  });

  it("gets a new token when a reload finds the email verified, and only then", async () => {
    const user = firebaseUser({ emailVerified: false });
    auth.currentUser = user;
    await service.reloadUser();
    expect(user.getIdToken).not.toHaveBeenCalled();

    user.reload.mockImplementation(async () => {
      user.emailVerified = true;
    });
    await service.reloadUser();
    await service.reloadUser();
    expect(user.getIdToken.mock.calls).toEqual([[true]]);
  });

  it("describes known provider errors and falls back to the error message", () => {
    expect(service.describeError({ code: "auth/wrong-password" })).toContain("Incorrect password");
    expect(service.describeError({ message: "Something else" })).toBe("Something else");
    expect(service.describeError(null)).toMatch(/Authentication failed/);
  });
});

describe("createAuthService", () => {
  it("builds the Firebase service by default", () => {
    expect(createAuthService()).toBeInstanceOf(FirebaseAuthService);
  });

  it("accepts the provider name case-insensitively", () => {
    expect(createAuthService("Firebase")).toBeInstanceOf(FirebaseAuthService);
  });

  it("names the known providers when the configured one is unknown", () => {
    expect(() => createAuthService("unknown")).toThrow(/Unsupported VITE_AUTH_PROVIDER/);
    expect(() => createAuthService("unknown")).toThrow(/firebase/);
  });
});
