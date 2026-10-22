# Step 5 — Alert preferences and accessibility needs

```
STEP 5.1  ON load → GET /api/preferences and GET /api/needs

STEP 5.2  Alert preferences section
    FOR each hazard type (Flood, Heatwave, Severe Storm):
        toggle enabled
        minimum severity dropdown (Advisory / Watch / Warning)
        channel: Email (SMS disabled / "coming soon" unless implemented)

STEP 5.3  Accessibility & needs section
    checkboxes: wheelchair access, medical support, pet-friendly shelter
    "I have access to a vehicle" toggle   -- drives walking vs driving routes
    preferred language
    notes

STEP 5.4  Save → PUT /api/preferences + PUT /api/needs → success toast
    explain to user: "Shelter recommendations will only include places that meet these needs"
```
