/* eslint-disable react-refresh/only-export-components */
/**
 * Authentication state for the whole app.
 *
 * Components see `AuthUser` objects and provider-neutral actions; the provider
 * SDK lives behind `authService`. Signing in also synchronises the account with
 * the Django backend (the one place that knows about the sync endpoint).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authService } from "../services/auth";
import { syncUserWithToken } from "../datasources/userDataSource";

const AuthContext = createContext(null);

/** Keep the current object when nothing changed, so a periodic re-read does not re-run effects. */
const sameUserOr = (next) => (current) =>
  current && next && Object.keys(next).every((key) => current[key] === next[key]) ? current : next;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const unsubscribe = authService.onAuthStateChanged((nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setLoading(false);
    });

    return () => {
      active = false;
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, []);

  /** Create or update the Django account behind the current provider identity. */
  const syncAccount = useCallback(async () => {
    const token = await authService.getIdToken();
    if (!token) return null;
    return syncUserWithToken(token);
  }, []);

  /** Re-read the provider user, for example after the email is verified. */
  const refreshUser = useCallback(async () => {
    const refreshed = await authService.reloadUser();
    setUser(sameUserOr(refreshed));
    return refreshed;
  }, []);

  const completeSignIn = useCallback(
    async (authenticate) => {
      const result = await authenticate();
      await syncAccount();
      const refreshed = await authService.reloadUser();
      const current = refreshed ?? result.user;
      setUser(current);
      return { user: current, emailVerified: Boolean(current?.emailVerified) };
    },
    [syncAccount]
  );

  const signIn = useCallback(
    (email, password) => completeSignIn(() => authService.signIn(email, password)),
    [completeSignIn]
  );

  const signUp = useCallback(
    (email, password) => completeSignIn(() => authService.signUp(email, password)),
    [completeSignIn]
  );

  const signInWithGoogle = useCallback(
    () => completeSignIn(() => authService.signInWithGoogle()),
    [completeSignIn]
  );

  const resetPassword = useCallback((email) => authService.sendPasswordResetEmail(email), []);

  const sendVerificationEmail = useCallback(() => authService.sendEmailVerification(), []);

  const describeError = useCallback((error) => authService.describeError(error), []);

  const logout = useCallback(async () => {
    try {
      await authService.signOut();
    } catch (error) {
      console.error("Error during logout:", error);
    }
    window.location.href = "/";
  }, []);

  const isGuest = loading || !user;

  const value = useMemo(
    () => ({
      user,
      loading,
      isGuest,
      isEmailVerified: !isGuest && Boolean(user?.emailVerified),
      canCreateProjects: !isGuest && Boolean(user?.emailVerified),
      logout,
      signIn,
      signUp,
      signInWithGoogle,
      resetPassword,
      sendVerificationEmail,
      refreshUser,
      describeError,
    }),
    [
      user,
      loading,
      isGuest,
      logout,
      signIn,
      signUp,
      signInWithGoogle,
      resetPassword,
      sendVerificationEmail,
      refreshUser,
      describeError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
