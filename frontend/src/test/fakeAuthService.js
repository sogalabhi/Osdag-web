/**
 * An in-memory `AuthService` for tests.
 *
 * It behaves like a real provider without a network or SDK: sign-in replaces the
 * current user, notifies subscribers and records what the caller asked for.
 */
import { AuthService } from "../services/auth/AuthService";
import { AuthUser } from "../services/auth/AuthUser";

const makeUser = ({ uid = "fake-uid", email = "user@example.com", emailVerified = true } = {}) =>
  new AuthUser({ uid, email, emailVerified, displayName: email.split("@")[0] });

export class FakeAuthService extends AuthService {
  constructor({ user = null, token = "fake-token" } = {}) {
    super();
    this.currentUser = user;
    this.token = token;
    this.listeners = new Set();
    this.calls = [];
    this.verifiedEmails = [];
    this.resetEmails = [];
  }

  reset() {
    this.currentUser = null;
    this.listeners.clear();
    this.calls = [];
    this.verifiedEmails = [];
    this.resetEmails = [];
  }

  onAuthStateChanged(callback) {
    this.listeners.add(callback);
    callback(this.currentUser);
    return () => this.listeners.delete(callback);
  }

  getCurrentUser() {
    return this.currentUser;
  }

  async getIdToken(forceRefresh = false) {
    this.calls.push(["getIdToken", forceRefresh]);
    return this.currentUser ? this.token : null;
  }

  async signUp(email, password) {
    this.calls.push(["signUp", email, password]);
    return this.setUser(makeUser({ email, emailVerified: false }));
  }

  async signIn(email, password) {
    this.calls.push(["signIn", email, password]);
    return this.setUser(makeUser({ email }));
  }

  async signInWithGoogle() {
    this.calls.push(["signInWithGoogle"]);
    return this.setUser(makeUser({ uid: "google-uid", email: "google@example.com" }));
  }

  async signOut() {
    this.calls.push(["signOut"]);
    this.currentUser = null;
    this.notify();
  }

  async sendPasswordResetEmail(email) {
    this.calls.push(["sendPasswordResetEmail", email]);
    this.resetEmails.push(email);
  }

  async sendEmailVerification() {
    this.calls.push(["sendEmailVerification"]);
    this.verifiedEmails.push(this.currentUser?.email ?? null);
  }

  async reloadUser() {
    this.calls.push(["reloadUser"]);
    return this.currentUser;
  }

  describeError(error) {
    return error?.message || "Fake authentication failed.";
  }

  /** Mark the current user's email verified, as a provider reload would. */
  verifyEmail() {
    if (!this.currentUser) return null;
    return this.setUser(
      new AuthUser({
        uid: this.currentUser.uid,
        email: this.currentUser.email,
        emailVerified: true,
        displayName: this.currentUser.displayName,
        photoURL: this.currentUser.photoURL,
      })
    );
  }

  setUser(user) {
    this.currentUser = user;
    this.notify();
    return { user };
  }

  notify() {
    for (const listener of this.listeners) listener(this.currentUser);
  }
}
