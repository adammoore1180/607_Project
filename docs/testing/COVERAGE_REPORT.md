# Weather Sentry — Code Coverage Report

**Measured:** 2026-11-27T01:01:50.319Z (UTC)  
**Node.js:** v24.22.1  
**Method:** Built-in Node.js V8 coverage (`--experimental-test-coverage`) exported as LCOV.  
**Scope:** Production JavaScript modules **loaded during the tests**; test files and dependencies in `node_modules` excluded.

## Coverage by component

| Component | Lines | Branches | Functions |
|---|---:|---:|---:|
| API | 66.44% | 85.60% | 69.23% |
| Hazard detection | 98.38% | 96.83% | 91.67% |
| Frontend | 92.91% | 96.55% | 77.27% |
| Notifications | 95.74% | 94.44% | 94.12% |
| Warning storage | 100.00% | 95.00% | 100.00% |
| Shared configuration | 100.00% | 100.00% | 100.00% |
| **Combined (unique loaded production files)** | 78.34% | 90.87% | 76.52% |

## Coverage by production source file

| File | Lines | Branches | Functions |
|---|---:|---:|---:|
| `frontend/src/api.js` | 86.11% | 94.74% | 64.29% |
| `frontend/src/utils/dashboardData.js` | 100.00% | 95.65% | 100.00% |
| `frontend/src/utils/weatherPreview.js` | 100.00% | 100.00% | 100.00% |
| `services/api/src/app.js` | 50.26% | 70.45% | 58.33% |
| `services/api/src/auth.js` | 44.23% | 92.59% | 63.64% |
| `services/api/src/db.js` | 23.66% | 100.00% | 0.00% |
| `services/api/src/kafka.js` | 56.52% | 100.00% | 0.00% |
| `services/api/src/liveWeather.js` | 99.58% | 89.66% | 100.00% |
| `services/api/src/routeRoutes.js` | 45.16% | 100.00% | 0.00% |
| `services/api/src/routing.js` | 73.58% | 88.61% | 80.00% |
| `services/api/src/shelters.js` | 64.90% | 83.33% | 80.00% |
| `services/hazard-detection/detectHazards.mjs` | 100.00% | 100.00% | 100.00% |
| `services/hazard-detection/hazardConfig.mjs` | 100.00% | 100.00% | N/A |
| `services/hazard-detection/hazardState.mjs` | 96.34% | 84.00% | 80.00% |
| `services/hazard-detection/processWeatherEvent.mjs` | 100.00% | 100.00% | 100.00% |
| `services/notification/config.mjs` | 100.00% | 100.00% | 100.00% |
| `services/notification/email.mjs` | 89.69% | 88.00% | 90.00% |
| `services/notification/notify.mjs` | 100.00% | 100.00% | 100.00% |
| `services/notification/recipients.mjs` | 100.00% | 100.00% | 100.00% |
| `services/notification/schema.mjs` | 100.00% | 100.00% | 100.00% |
| `services/warning-storage/eventStorage.mjs` | 100.00% | 95.00% | 100.00% |
| `shared/hazardSchema.mjs` | 100.00% | 100.00% | N/A |
| `shared/monitoredCities.mjs` | 100.00% | 100.00% | N/A |
| `shared/userSchema.mjs` | 100.00% | 100.00% | 100.00% |

## Files excluded from measured coverage because tests did not load them (19)

The suite loaded 24 distinct production JavaScript files out of 43 identified JS/JSX/MJS source files. The following files have **no measured coverage** in this run (this does not imply they have 0% line coverage):

- `frontend/src/App.jsx`
- `frontend/src/components/DashboardMap.jsx`
- `frontend/src/components/Icons.jsx`
- `frontend/src/components/Layout.jsx`
- `frontend/src/components/ProtectedRoute.jsx`
- `frontend/src/components/ShelterRouteMap.jsx`
- `frontend/src/main.jsx`
- `frontend/src/pages/AlertHistory.jsx`
- `frontend/src/pages/Dashboard.jsx`
- `frontend/src/pages/Login.jsx`
- `frontend/src/pages/Profile.jsx`
- `frontend/src/pages/Shelters.jsx`
- `frontend/src/pages/Warnings.jsx`
- `services/api/src/server.js`
- `services/api/src/weatherMonitor.js`
- `services/hazard-detection/hazardDetectionService.mjs`
- `services/hazard-detection/setup-kafka-topics.mjs`
- `services/notification/index.mjs`
- `services/warning-storage/storageService.mjs`

## Important scope limitations

- **These are not application-wide coverage percentages.** Node measures only JavaScript files executed/imported by these unit suites. Components/pages never imported during testing are not included in the denominator.
- The API HTTP tests exercise request validation and local read-only routes; they do not test successful Kafka publishing, real Google OAuth, or a live database.
- The notification suite checks email formatting, decision logic, delivery retry/deduplication with stubs, but not SMTP connectivity.
- The storage suite checks message validation and mapping to SQL parameters, not a real PostgreSQL INSERT or Kafka consumer lifecycle.
- The frontend suite tests pure utilities and the HTTP wrapper with stubbed storage/fetch, not React rendering in a browser.
- For end-to-end confidence, supplement these with Docker Compose integration tests, mocked-contract tests for external providers, and browser tests.

## Machine-readable coverage

LCOV files are in `docs/testing/lcov/`: `api.info`, `hazard-detection.info`, `frontend.info`, `notifications.info`, `warning-storage.info`, and `shared-configuration.info`. They are captured from separate runs of the same test cases.

Recreate this report from the repository root with `npm run test:coverage`.
