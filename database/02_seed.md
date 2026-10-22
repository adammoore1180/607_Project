# Step 2 — Seed data (for demos and repeatable tests)

Goal: load enough realistic data that the simulated flood in Calgary produces real warnings.

```
STEP 2.1  INSERT test users
    - "Alex"   : has_vehicle = false, wheelchair_access = true,  home in a Calgary flood-prone area (near Bow/Elbow rivers)
    - "Priya"  : has_vehicle = true,  pet_friendly = true,      home in Calgary
    - "Sam"    : has_vehicle = false, medical_support = true,   home in Red Deer (outside Calgary hazard → should NOT be alerted)
    Passwords stored only as bcrypt hashes

STEP 2.2  INSERT user_locations for each user (lat/long), mark one as primary

STEP 2.3  INSERT alert_preferences
    - everyone: FLOOD, HEATWAVE, SEVERE_STORM enabled via EMAIL, min_severity = WATCH
    - one user disables HEATWAVE (to test filtering)

STEP 2.4  INSERT emergency_resources (Calgary + Red Deer + Edmonton)
    - mix of open/closed, full/not full, accessible/not accessible
    - include at least one shelter that is closest BUT inaccessible → Recommendation must skip it for Alex

STEP 2.5  INSERT simulated weather scenarios (could also live as JSON files in backend/simulation/)
    - scenario "calgary_flood"   : rainfall_mm 80 in 24h, river_level_m above threshold
    - scenario "edmonton_heat"   : temperature 36°C for 3 days
    - scenario "red_deer_storm"  : wind_speed_kmh 100
    - scenario "normal_day"      : nothing exceeds thresholds (negative test)
```
