# Chapter 3: Authentication & Security System

Osdag-Web authenticates users through a **provider-neutral layer**. Firebase Authentication is the only
implementation today, but no view, permission, WebSocket consumer or React component imports a Firebase
SDK: they depend on `AuthIdentity` / `AuthProvider` on the backend and `AuthUser` / `AuthService` on the
frontend. Swapping providers is a settings change plus one provider implementation on each side.

---

## 3.1 Provider Abstraction

### 1. Backend (`backend/apps/core/auth/`)

| Module | Responsibility |
|--------|----------------|
| `identity.py` | `AuthIdentity(subject, email, email_verified, expires_at)` — the verified identity every provider returns. |
| `provider.py` | `AuthProvider` interface: `verify_token(token, *, check_revoked=False)` and `delete_user(subject)`. |
| `errors.py` | Provider-neutral failures: `InvalidTokenError`, `ExpiredTokenError`, `RevokedTokenError`, `AccountDisabledError`, `AuthProviderError`, `UnsupportedProviderError`. |
| `providers/firebase.py` | `FirebaseProvider`, the only application module that imports `firebase_admin`. It translates claims and SDK exceptions into the types above and initialises the Admin SDK lazily (thread-safe, no `AppConfig.ready()` work). |
| `factory.py` | Resolves `settings.AUTH_PROVIDER` (a dotted path) through `import_string` and caches the instance. |
| `authentication.py` | DRF `ProviderAuthentication` and reusable `authenticate_token`. |
| `sync.py` | The single `AuthIdentity` → Django `User` + `UserAccount` mapping, with the legacy email-keyed `UserAccount` recovery. |
| `identity_cache.py` | Short-lived cache of verified identities, keyed by a hash of the credential. |
| `helpers.py` | Identity helpers for Channels and plain Django views. |

`settings.AUTH_PROVIDER` defaults to `apps.core.auth.providers.firebase.FirebaseProvider`.
`settings.FIREBASE_CREDENTIALS_PATH` optionally points at the service-account JSON; when empty the
Firebase provider looks in the historical locations under `backend/`.

### 2. Frontend (`frontend/src/services/auth/`)

| Module | Responsibility |
|--------|----------------|
| `AuthUser.js` | Immutable `uid` / `email` / `emailVerified` / `displayName` / `photoURL` object. |
| `AuthService.js` | The provider interface: state subscription, current user, ID token, sign-up/in, Google, sign-out, password reset, verification email, reload, error description. |
| `FirebaseAuthService.js` | The only frontend module that imports `firebase/auth` (besides the app configuration in `firebase.js`). It maps Firebase users to `AuthUser` and known `auth/*` errors to messages. |
| `firebase.js` | Firebase app/auth initialisation from `VITE_FIREBASE_*`; the historical project configuration is the fallback. |
| `index.js` | `createAuthService()` selects the implementation from `VITE_AUTH_PROVIDER` (default `firebase`; an unknown value throws). |

`AuthContext` subscribes through `authService.onAuthStateChanged` and exposes `user`, `loading`,
`isGuest` (`loading || !user`), `isEmailVerified`, `canCreateProjects`, and the sign-in/out actions.
Components use `useAuth()`; only the provider modules know which SDK supplies the user.

---

## 3.2 Client-Side Authentication Lifecycle

* Sign-up, sign-in, Google sign-in, password reset and resend-verification go through the
  `AuthService` implementation. Sign-up sends the provider's verification email.
* After a successful sign-in or sign-up, `AuthContext` syncs the account with Django using the provider
  credential (`syncUserWithToken` in `frontend/src/datasources/userDataSource.js`). The endpoint path is
  still `POST /api/auth/firebase-login/`; its request (`{"token": ...}`) and response are
  provider-neutral.
* The credential is fetched dynamically before every authenticated API request. A `401 Unauthorized`
  in [apiClient.js](../frontend/src/utils/apiClient.js) forces a token refresh and retries once.
* Email verification is re-read from the provider (`refreshUser`) on focus and every five seconds while
  the banner/status is shown, so a verified user is enabled **without a full-page reload**. The next
  authenticated request carries the refreshed credential, which also bypasses the backend cache described
  in 3.6.
* `AuthContext.isGuest` is true while the provider state is still loading, matching the guest UI used by
  the existing screens.

---

## 3.3 Backend Token Verification & Identity Sync

All protected REST endpoints accept:

```
Authorization: Bearer <credential>
```

`ProviderAuthentication` (the DRF default) calls `authenticate_token`:

1. Reads and strips the `Bearer` header.
2. Looks in the identity cache (3.6); a hit re-loads the Django user and rejects an inactive one.
3. Otherwise calls `get_auth_provider().verify_token(token, check_revoked=True)`, synchronises the
   identity through `sync_identity`, and caches it.
4. Attaches `request.auth_identity` (an `AuthIdentity`) for views and permissions. The older
   `request.firebase_uid` / `request.email_verified` attributes no longer exist.

`sync_identity` keeps the historical mapping:

* Django `User.username = identity.subject` (the provider's stable uid), created on first sight;
* `UserAccount.username = identity.subject`, with the legacy email-keyed row recovered and rewritten;
* the email is updated on both rows when the provider reports a new one;
* an inactive Django user raises `AccountDisabledError`.

**Two verification paths are preserved on purpose:**

| Path | `check_revoked` | Purpose |
|------|-----------------|---------|
| `ProviderAuthentication` (every authenticated API request) | `True` | A revoked credential is rejected immediately. |
| `AuthSyncView` (`POST /api/auth/firebase-login/`) | `False` | The login/sync request may arrive before a just-issued token is visible to the revocation checker; this is the historical login behaviour. |

Provider failures become 401 responses with stable messages (`expired`, `revoked/disabled`, `invalid`,
`provider unavailable`). `AuthSyncView` keeps the existing error contract:
`account_disabled`, `invalid_token`, `token_expired`, plus the existing internal-error path.

The response keeps its fields: `uid`, `email`, `email_verified`, `created` (and `success`, `message`).

---

## 3.4 User Account Management & Email Verification

### 1. The `IsEmailVerified` DRF Permission Gate

[IsEmailVerified](../backend/apps/core/permissions.py) checks the provider-verified identity rather than
reading a Firebase claim from the request:

```python
def _is_email_verified(request) -> bool:
    identity = getattr(request, "auth_identity", None)
    return bool(identity is not None and identity.email_verified)
```

`IsEmailVerifiedIfAuthenticated` remains the global default: guests are allowed, authenticated users
with an unverified email are blocked. Project creation/saves and database `.osi` saves remain subject to
these permissions.

### 2. Account Deletion

`DELETE /api/auth/delete-account/` uses the configured provider:

1. In one transaction, the user's projects and Django user are hard-deleted and then
   `get_auth_provider().delete_user(subject)` runs. If the provider cannot delete the account the rows
   are rolled back and the endpoint returns `502` with code `provider_error`. If the rows cannot be
   deleted the provider is not called, so the user can still sign in and try again.
2. `identity_cache.invalidate_subject(subject)` drops every cached credential for that user.

Deleting a Firebase user that is already gone is treated as success (idempotent provider cleanup).

---

## 3.5 Guest Mode vs. Authenticated Mode

To encourage immediate engineering exploration, Osdag-Web implements a zero-barrier **Guest Mode**.

| Feature | Guest Mode | Authenticated (Verified) Mode |
|---------|------------|------------------------------|
| **Sign-In Required** | No (no provider session) | Yes (provider credential) |
| **Project CRUD** | Disabled | Fully Enabled (saved in PostgreSQL) |
| **Calculations / CAD** | Fully Enabled (Celery) | Fully Enabled (Celery) |
| **OSI Save Format** | Generated from current inputs and downloaded locally | Generated from current or saved project inputs and downloaded locally |
| **OSI Import** | File upload parsed in-memory | File upload parsed in-memory; saved projects load their stored inputs |
| **Custom Materials** | Unavailable | Saved in `CustomMaterials` DB table |

---

## 3.6 Security Assessment & Scopes of Improvement

### 1. Performance Overhead of Credential Verification (Resolved)

* **The Problem:** Verifying a provider credential on every request is CPU-heavy (signature checks and,
  for Firebase, public-key retrieval).
* **Resolution:** Verified identities are cached through Django's cache framework (Redis in production)
  with a key derived from a SHA-256 hash of the credential. The stored value is the provider-neutral
  `AuthIdentity`, not a Firebase payload. The TTL is the shorter of the credential's remaining lifetime
  and five minutes (`TOKEN_CACHE_MAX_SECONDS = 300`), so a revoked credential is re-checked at most five
  minutes later. The login/sync endpoint deliberately bypasses this cache.

### 2. Outgoing Network Reliability Dependency (Accepted Risk)

* **The Problem:** If the server cannot reach the provider's APIs (firewall or DNS failures), credential
  verification fails and API requests are rejected.
* **Status:** Deferred/Accepted. Osdag-Web operates on a single bare-metal setup and relies on external
  provider validation. Moving to a local identity provider (for example Keycloak) is the future option;
  the provider abstraction makes that a new `AuthProvider` implementation.

### 3. Logical Email Verification Bypasses (Resolved)

* **The Problem:** The `SaveOsiFromInputs` endpoint previously bypassed email verification checks when
  the `inline` flag was `True`; other endpoints lacked strict checks for authenticated callers.
* **Resolution:** `IsEmailVerifiedIfAuthenticated` is the global default. Guests are allowed, but any
  authenticated request must carry an identity with `email_verified=True`. User-centric views
  (`ProjectAPI`, `ProjectDetailAPI`, `ProjectByNameAPI`, `ProjectOsiDownload`) use `IsEmailVerified`.

### 4. Cache Invalidation on Immediate Email Verification (Accepted Risk / Client Mitigation)

* **The Problem:** The identity cache can hold `email_verified=False` for up to five minutes. A user who
  verifies their email while the old credential is still cached would remain blocked until the cache
  entry expires.
* **Resolution/Mitigation:** The client force-refreshes the provider credential after verification
  (`getIdToken(true)` is used by the API retry path, and `refreshUser` updates the auth context). A new
  credential string produces a cache miss, so the backend re-verifies and stores
  `email_verified=True`. The cache also drops entries when their own credential expiry is reached.

### 5. Orphaned Database Records on Account Deletion (Resolved)

* **The Problem:** Deleting a user directly in the provider used to leave the Django `User`,
  `UserAccount` and `Project` rows behind.
* **Resolution:** The authenticated `DELETE /api/auth/delete-account/` endpoint removes the Django
  rows and the provider account in one transaction and then invalidates cached identities. A failure on
  either side is reported and leaves both in place so the operation can be retried. Deleting an account only in the
  provider console still bypasses this path; a provider-side webhook remains the future work for that
  case.

### 6. Task-Status WebSocket Is Not Authenticated (Accepted Risk)

* **The Concern:** `ws/tasks/<task_id>/` (`TaskStatusConsumer`) authorises by the task id in the URL
  only. It does not read a credential or check that the task belongs to the connecting user. Anyone who
  knows or guesses an active task id can subscribe to its status and result.
* **Why It Stays:** Task ids are unpredictable UUIDs. Guests are allowed to run designs, so requiring a
  credential would break the existing guest flow and change the client protocol. This is therefore a
  deliberate, documented limitation, not an oversight.
* **Guidance:** Do not add authentication to this consumer as part of an unrelated change. A fix is a
  separate protocol change (signed task tokens or an authenticated subscribe message) that must keep the
  guest design flow working. The PSO WebSocket is different: `ws/optimize/plate-girder/` accepts the
  provider credential in its `start_optimization` message and resolves the user id through the shared
  auth helper.

---

## 3.7 OAuth & Email/Password Provider Merging & Conflict Resolution

Osdag-Web supports signing in via Google (OAuth 2.0) and traditional Email/Password credentials. The
conflict handling is unchanged by the provider abstraction:

```mermaid
graph TD
    UserAction[User Logs In / Registers] --> ProviderCheck{Provider Type}

    ProviderCheck -->|Google OAuth| GoogleFlow[Provider verifies Google token]
    GoogleFlow --> GoogleEmailVerify{Email already in use by Email/Pass?}
    GoogleEmailVerify -->|Yes| AutoLink[Provider links Google credentials to existing account]
    GoogleEmailVerify -->|No| CreateGoogleUser[Create new account with Google UID]

    ProviderCheck -->|Email & Password| EmailPassFlow[User signs up with Email/Password]
    EmailPassFlow --> EmailCheck{Email already exists via Google?}
    EmailCheck -->|Yes| BlockEmailPass[Provider rejects with auth/email-already-in-use]
    EmailCheck -->|No| CreateEmailUser[Create new account with Email UID]

    AutoLink --> DjangoSync[Backend verifies the credential]
    CreateGoogleUser --> DjangoSync
    CreateEmailUser --> DjangoSync

    DjangoSync --> get_or_create[User.objects.get_or_create: username=subject]
    get_or_create --> db_synced[User and UserAccount mapped to the same subject]
```

### 1. Conflict Resolution (Provider Layer)

The provider enforces **"one account per email address"** at the project level:

* **Scenario A: Email/Password first, Google second.** Signing in with Google using the same verified
  email links the Google credential to the existing account, which keeps the same subject.
* **Scenario B: Google first, Email/Password second.** The provider rejects the signup with
  `auth/email-already-in-use`. `FirebaseAuthService.describeError` turns it into: *"This email is
  already registered. Please log in or use 'Login with Google'"*.

### 2. Backend Conflict Resolution

The backend is agnostic of the sign-in method; it only sees the verified `AuthIdentity`. Because the
provider links both methods under the same subject, `sync_identity` always maps them to the same Django
`User` and `UserAccount` rows:

```python
user, created = User.objects.get_or_create(
    username=identity.subject,
    defaults={"email": identity.email or ""},
)
```

An email changed or linked during authentication is written to both the Django user and the
`UserAccount` row on the next request.
