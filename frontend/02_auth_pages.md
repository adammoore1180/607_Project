# Step 2 — Authentication (Register / Login)

```
STEP 2.1  AuthContext
    state: user, token, loading
    ON app load: read token from storage → GET /api/auth/me → set user (or clear token)
    login(email, password)   → POST /api/auth/login    → save token, set user
    register(form)           → POST /api/auth/register → save token, set user → go to /locations (onboarding)
    logout()                 → clear token, user, disconnect socket

STEP 2.2  Register page
    fields: full name, email, password, confirm password
    validate (email format, password length, passwords match)
    on submit → register() → show errors from API (e.g. "email already registered")

STEP 2.3  Login page
    fields: email, password → login() → redirect to saved destination or "/"

STEP 2.4  First-time onboarding (after register)
    1. add at least one location
    2. set accessibility needs + "do you have a vehicle?"
    3. choose which alerts to receive
```
