# Adding an Authentication Provider

Osdag-Web has one authentication provider today (Firebase), but the application code depends only on
provider-neutral interfaces. A new provider is two implementations plus configuration; no view,
permission, consumer, context or component should change.

## Backend

1. Implement `AuthProvider` in `backend/apps/core/auth/providers/`:

   ```python
   class MyProvider(AuthProvider):
       def verify_token(self, token: str, *, check_revoked: bool = False) -> AuthIdentity:
           ...

       def delete_user(self, subject: str) -> None:
           ...
   ```

2. Return an `AuthIdentity(subject, email, email_verified, expires_at)`. `subject` is the stable user
   id (it becomes `User.username`); `expires_at` is a Unix timestamp or `None`.
3. Translate every SDK failure into `InvalidTokenError`, `ExpiredTokenError`, `RevokedTokenError`,
   `AccountDisabledError` or `AuthProviderError`. No provider exception may escape.
4. Honour `check_revoked`: DRF authentication passes `True`; the login/sync endpoint passes `False`.
5. Select it with a dotted path:

   ```env
   AUTH_PROVIDER=myapp.auth.providers.MyProvider
   ```

`apps.core.auth.factory.get_auth_provider()` caches the instance and recreates it when the setting
changes, so tests can use `override_settings(AUTH_PROVIDER=...)`.

## Frontend

1. Implement `AuthService` in `frontend/src/services/auth/`:

   ```js
   export class MyAuthService extends AuthService {
     onAuthStateChanged(callback) { ... }
     getCurrentUser() { ... }
     async getIdToken(forceRefresh = false) { ... }
     async signIn(email, password) { ... }
     async signUp(email, password) { ... }
     async signInWithGoogle() { ... }
     async signOut() { ... }
     async sendPasswordResetEmail(email) { ... }
     async sendEmailVerification() { ... }
     async reloadUser() { ... }
     describeError(error) { ... }
   }
   ```

   Return `AuthUser` objects (never SDK user objects) and a user-facing message from `describeError`.
2. Register the factory in `frontend/src/services/auth/index.js`:

   ```js
   const PROVIDERS = {
     firebase: () => new FirebaseAuthService(),
     myprovider: () => new MyAuthService(),
   };
   ```

3. Select it at build/dev time:

   ```env
   VITE_AUTH_PROVIDER=myprovider
   ```

## Guardrail

ESLint's `no-restricted-imports` blocks `firebase` / `firebase/*` outside
`src/services/auth/FirebaseAuthService.js` and `src/services/auth/firebase.js`. A new provider lives in
the same folder; application code keeps importing `AuthService`/`AuthUser`.

## Tests

- Backend: implement a `FakeAuthProvider` for tests (see `backend/apps/core/tests/fake_auth.py`) and
  select it through `AUTH_PROVIDER`. `test_auth_provider.py` covers the interface, cache, sync, DRF
  authentication, login contract, deletion and WebSocket helper.
- Frontend: use `FakeAuthService` (`frontend/src/test/fakeAuthService.js`) behind the same
  `AuthService` interface. `authContext.test.jsx` covers guest state, sign-in sync, sign-up and
  verification refresh.
