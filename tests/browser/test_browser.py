"""Real Chromium + React browser tests with API responses mocked at HTTP boundary.

Requires Python Playwright and a running Vite frontend. This checks actual DOM,
navigation, form submission and error rendering; it does NOT assert Kafka/DB behavior.
"""
import json
import os
import unittest
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright, expect

BASE_URL = os.environ.get('WS_BROWSER_BASE_URL', 'http://127.0.0.1:5173').rstrip('/')


class WeatherSentryBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        settings = {'headless': True}
        if os.environ.get('WS_CHROMIUM_PATH'):
            settings['executable_path'] = os.environ['WS_CHROMIUM_PATH']
        try:
            cls.browser = cls.playwright.chromium.launch(**settings)
        except Exception:
            cls.playwright.stop()
            raise

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={'width': 1280, 'height': 900})
        self.page = self.context.new_page()
        self.page.set_default_timeout(12000)
        self.received_demo = []
        self.demo_response_status = 202
        self.stub_all_api()

    def tearDown(self):
        self.context.close()

    def stub_all_api(self):
        def fulfill(route):
            request = route.request
            parsed = urlparse(request.url)
            path = parsed.path
            if path == '/api/weather/demo':
                if request.post_data:
                    self.received_demo.append(json.loads(request.post_data))
                if self.demo_response_status != 202:
                    return route.fulfill(status=503, content_type='application/json',
                                         body=json.dumps({'error': 'Demo weather publisher unavailable'}))
                return route.fulfill(status=202, content_type='application/json',
                                     body=json.dumps({'status': 'queued', 'eventId': 'ui-test-event'}))
            if path == '/api/warnings':
                body = {'data': [], 'count': 0, 'source': 'postgres'}
            elif path == '/api/history':
                body = {'data': [{
                    'id': 'history-test-1', 'hazardType': 'Extreme heat', 'location': 'Calgary',
                    'status': 'active', 'severity': 'warning', 'observedAt': '2026-11-26T12:00:00Z'
                }], 'count': 1}
            elif path == '/api/shelters':
                body = {'data': [], 'asOf': '2026-11-01', 'source': 'test-data'}
            elif path == '/api/weather/live':
                body = {'data': {'location': 'Calgary', 'temperatureC': 18,
                                 'windSpeedKmh': 6, 'observedAt': '2026-11-26T12:00:00Z'},
                        'source': 'open-meteo', 'status': 'queued'}
            elif path == '/api/monitored-cities':
                body = ['Calgary', 'Edmonton', 'Lethbridge', 'Airdrie']
            elif path == '/api/me':
                return route.fulfill(status=401, content_type='application/json',
                                     body=json.dumps({'error': 'Login required.'}))
            else:
                return route.fulfill(status=404, content_type='application/json',
                                     body=json.dumps({'error': 'Unexpected test API route: ' + path}))
            route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
        self.page.route('**/api/**', fulfill)

    def visit(self, path):
        self.page.goto(BASE_URL + path, wait_until='domcontentloaded')

    def test_guest_landing_and_navigation(self):
        self.visit('/login')
        expect(self.page.get_by_role('heading', name='Log in or create an account')).to_be_visible()
        self.page.get_by_role('link', name='Continue as guest').click()
        expect(self.page.get_by_role('status', name=None).filter(has_text='Browsing as a guest')).to_be_visible()
        self.page.get_by_role('navigation', name='Main navigation').get_by_role('link', name='Warnings').click()
        expect(self.page.get_by_role('heading', name='Detected hazards', exact=True)).to_be_visible()

    def test_protected_profile_redirects_guest_to_login(self):
        self.visit('/profile')
        expect(self.page).to_have_url(BASE_URL + '/login')
        expect(self.page.get_by_role('heading', name='Log in or create an account')).to_be_visible()

    def test_warnings_form_sends_numeric_weather_and_shows_success(self):
        self.visit('/warnings')
        form = self.page.locator('form.demo-form')
        form.get_by_label('Location').select_option('Edmonton')
        form.get_by_label('Temperature (°C)').fill('41.5')
        form.get_by_label('Wind speed (km/h)').fill('80')
        form.get_by_role('button', name='Send demo weather').click()
        expect(self.page.get_by_role('status').filter(has_text='Simulated weather queued in Kafka')).to_be_visible()
        self.assertEqual(len(self.received_demo), 1)
        payload = self.received_demo[0]
        self.assertEqual(payload['location'], 'Edmonton')
        self.assertEqual(payload['temperatureC'], 41.5)
        self.assertEqual(payload['windSpeedKmh'], 80)

    def test_warnings_form_displays_api_failure_without_success_message(self):
        self.demo_response_status = 503
        self.visit('/warnings')
        self.page.get_by_role('button', name='Send demo weather').click()
        expect(self.page.get_by_role('alert').filter(has_text='Demo weather publisher unavailable')).to_be_visible()
        self.assertEqual(len(self.received_demo), 1)
        self.assertEqual(self.page.get_by_role('status').filter(has_text='Simulated weather queued').count(), 0)

    def test_history_page_renders_hazard_row(self):
        self.visit('/history')
        expect(self.page.get_by_role('heading', name='Hazard history (demo)')).to_be_visible()
        expect(self.page.get_by_role('row').filter(has_text='Extreme heat')).to_be_visible()
        self.assertIn('Calgary', self.page.get_by_role('row').filter(has_text='Extreme heat').inner_text())

    def test_shelters_page_requires_login_to_route(self):
        self.visit('/shelters')
        expect(self.page.get_by_role('heading', name='Shelter occupancy records')).to_be_visible()
        expect(self.page.get_by_text('Please', exact=False).filter(has_text='log in').first).to_be_visible()
        expect(self.page.get_by_label('Select a city')).to_be_visible()

    def test_dashboard_can_filter_by_city(self):
        self.visit('/')
        expect(self.page.get_by_label('Select city')).to_be_visible()
        self.page.get_by_label('Select city').select_option('Edmonton')
        expect(self.page.get_by_label('Select city')).to_have_value('Edmonton')
        expect(self.page.get_by_role('heading', name='Detected hazards', exact=True)).to_be_visible()

    def test_mobile_navigation_reaches_history(self):
        self.page.set_viewport_size({'width': 390, 'height': 844})
        self.visit('/')
        nav = self.page.get_by_role('navigation', name='Mobile navigation')
        expect(nav).to_be_visible()
        nav.get_by_role('link', name='History').click()
        expect(self.page.get_by_role('heading', name='Hazard history (demo)')).to_be_visible()


if __name__ == '__main__':
    unittest.main(verbosity=2)
