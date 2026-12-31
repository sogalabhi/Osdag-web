/**
 * The provider-neutral authentication interface.
 *
 * `AuthContext` and every component depend on this surface only. A provider
 * implementation translates its SDK's users, errors and calls into these methods.
 */
export class AuthService {
  /**
   * Subscribe to sign-in state changes: a provider takes one argument, `callback(user)`, which gets
   * the `AuthUser` or null.
   * @returns {() => void} unsubscribe
   */
  onAuthStateChanged() {
    throw new Error("AuthService.onAuthStateChanged must be implemented");
  }

  /** @returns {import("./AuthUser").AuthUser | null} */
  getCurrentUser() {
    return null;
  }

  /** @returns {Promise<string | null>} the credential for API calls */
  async getIdToken() {
    return null;
  }

  /** @returns {Promise<{ user: import("./AuthUser").AuthUser }>} */
  async signUp() {
    throw new Error("AuthService.signUp must be implemented");
  }

  /** @returns {Promise<{ user: import("./AuthUser").AuthUser }>} */
  async signIn() {
    throw new Error("AuthService.signIn must be implemented");
  }

  /** @returns {Promise<{ user: import("./AuthUser").AuthUser }>} */
  async signInWithGoogle() {
    throw new Error("AuthService.signInWithGoogle must be implemented");
  }

  async signOut() {
    throw new Error("AuthService.signOut must be implemented");
  }

  async sendPasswordResetEmail() {
    throw new Error("AuthService.sendPasswordResetEmail must be implemented");
  }

  async sendEmailVerification() {
    throw new Error("AuthService.sendEmailVerification must be implemented");
  }

  /**
   * Re-read the current user from the provider.
   * @returns {Promise<import("./AuthUser").AuthUser | null>}
   */
  async reloadUser() {
    return this.getCurrentUser();
  }

  /** A user-facing message for a provider error. */
  describeError(error) {
    return error?.message || "Authentication failed. Please try again.";
  }
}
