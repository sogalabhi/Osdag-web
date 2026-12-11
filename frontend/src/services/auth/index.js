/**
 * The configured authentication service.
 *
 * `VITE_AUTH_PROVIDER` selects the implementation; adding a provider means
 * adding one factory here and one `AuthService` subclass, and no component
 * changes. Firebase is the only implementation today.
 */
import { AuthService } from "./AuthService";
import { AuthUser } from "./AuthUser";
import { FirebaseAuthService } from "./FirebaseAuthService";

const PROVIDERS = {
  firebase: () => new FirebaseAuthService(),
};

export const DEFAULT_AUTH_PROVIDER = "firebase";

export function createAuthService(provider = import.meta.env.VITE_AUTH_PROVIDER || DEFAULT_AUTH_PROVIDER) {
  const factory = PROVIDERS[String(provider).toLowerCase()];
  if (!factory) {
    throw new Error(
      `Unsupported VITE_AUTH_PROVIDER "${provider}". Known providers: ${Object.keys(PROVIDERS).join(", ")}.`
    );
  }
  return factory();
}

export const authService = createAuthService();

export { AuthService, AuthUser };
