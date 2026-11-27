# Weather Sentry — Browser UI Test Results

**Started:** 2026-11-27T01:02:37.735Z
**Status:** PASS
**Total:** 8 passed, 0 failed, 0 not executed.

Tests use **real Chromium and rendered React pages**. Backend HTTP calls are deliberately stubbed so this is browser UI testing, not Kafka or database testing.

| Browser test | Result |
|---|---|
| test_guest_landing_and_navigation | PASS |
| test_protected_profile_redirects_guest_to_login | PASS |
| test_warnings_form_sends_numeric_weather_and_shows_success | PASS |
| test_warnings_form_displays_api_failure_without_success_message | PASS |
| test_history_page_renders_hazard_row | PASS |
| test_shelters_page_requires_login_to_route | PASS |
| test_dashboard_can_filter_by_city | PASS |
| test_mobile_navigation_reaches_history | PASS |

## Reproduce on Windows PowerShell

```powershell
python -m pip install -r tests/browser/requirements.txt
python -m playwright install chromium
docker compose up -d --build
npm run test:browser
```

See `docs/testing/BROWSER_TEST_OUTPUT.txt` for unedited test output and failures.
