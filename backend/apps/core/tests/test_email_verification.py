from django.test import TestCase
from django.core.cache import cache

from apps.core.tests.auth_utils import fake_auth_provider


class EmailVerificationTests(TestCase):
    def setUp(self):
        # Clear cache before each test to ensure tokens aren't cached between tests
        cache.clear()

    def test_unauthenticated_guest_access(self):
        # 1. Project API list -> should fail (401 Unauthorized because user is not authenticated)
        r = self.client.get("/api/projects/")
        self.assertEqual(r.status_code, 401)

        # 2. Save OSI as guest (no auth header, inline=True) -> should succeed
        osi_data = {
            "name": "Test Project",
            "module_id": "Fin Plate Connection",
            "inputs": {"material": "E 250 (Fe 410 W)A"},
            "inline": True,
        }
        r = self.client.post(
            "/api/save-osi-from-inputs/", data=osi_data, content_type="application/json"
        )
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json().get("success"))

    def test_authenticated_unverified_email_blocked(self):
        with fake_auth_provider() as provider:
            provider.add_token(
                "fake_unverified_token",
                subject="user_unverified_123",
                email="unverified@example.com",
                email_verified=False,
            )
            headers = {"HTTP_AUTHORIZATION": "Bearer fake_unverified_token"}

            # 1. Project API list -> should return 403 Forbidden
            r = self.client.get("/api/projects/", **headers)
            self.assertEqual(r.status_code, 403)
            self.assertIn("verify your email", r.json()["error"]["message"])

            # 2. Save OSI even with inline=True -> should return 403 Forbidden
            osi_data = {
                "name": "Test Project",
                "module_id": "Fin Plate Connection",
                "inputs": {"material": "E 250 (Fe 410 W)A"},
                "inline": True,
            }
            r = self.client.post(
                "/api/save-osi-from-inputs/",
                data=osi_data,
                content_type="application/json",
                **headers,
            )
            self.assertEqual(r.status_code, 403)
            self.assertIn("verify your email", r.json()["error"]["message"])

            # 3. Design Preference Sync -> should return 403 Forbidden
            sync_data = {
                "module_id": "Fin Plate Connection",
                "inputs": {"Material": "E 250 (Fe 410 W)A"},
                "operation": "open",
            }
            r = self.client.post(
                "/api/design-preferences/sync/",
                data=sync_data,
                content_type="application/json",
                **headers,
            )
            self.assertEqual(r.status_code, 403)
            self.assertIn("verify your email", r.json()["error"]["message"])

    def test_authenticated_verified_email_allowed(self):
        with fake_auth_provider() as provider:
            provider.add_token(
                "fake_verified_token",
                subject="user_verified_123",
                email="verified@example.com",
                email_verified=True,
            )
            headers = {"HTTP_AUTHORIZATION": "Bearer fake_verified_token"}

            # 1. Project API list -> should succeed with 200 OK (returns empty projects list)
            r = self.client.get("/api/projects/", **headers)
            self.assertEqual(r.status_code, 200)
            self.assertTrue(r.json().get("success"))

            # 2. Save OSI -> should succeed with 200 OK
            osi_data = {
                "name": "Test Project",
                "module_id": "Fin Plate Connection",
                "inputs": {"material": "E 250 (Fe 410 W)A"},
            }
            r = self.client.post(
                "/api/save-osi-from-inputs/",
                data=osi_data,
                content_type="application/json",
                **headers,
            )
            self.assertEqual(r.status_code, 200)
            self.assertTrue(r.json().get("success"))
