from django.test import SimpleTestCase


class HealthTests(SimpleTestCase):
    def test_public_health_response(self):
        response = self.client.get("/api/v1/health/", headers={"Accept": "text/html,*/*"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/json")
        self.assertEqual(response.json(), {"status": "ok"})

    def test_post_is_not_allowed(self):
        response = self.client.post("/api/v1/health/")
        self.assertEqual(response.status_code, 405)
