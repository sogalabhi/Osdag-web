/**
 * The signed-in user, independent of the authentication provider.
 *
 * Components read `uid`, `email`, `emailVerified` and `displayName`; nothing
 * outside a provider module may see a Firebase (or other SDK) user object.
 */
export class AuthUser {
  constructor({
    uid,
    email = "",
    emailVerified = false,
    displayName = null,
    photoURL = null,
  } = {}) {
    this.uid = uid;
    this.email = email ?? "";
    this.emailVerified = Boolean(emailVerified);
    this.displayName = displayName ?? null;
    this.photoURL = photoURL ?? null;
    Object.freeze(this);
  }
}
