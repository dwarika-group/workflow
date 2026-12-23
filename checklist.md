# Face setup checklist

## Research
- [x] Search current practice: face quality checks, multi-angle templates, template updating, thresholds, frame voting, anti-spoof, lighter face models
- [x] Write up findings and model recommendation in the report

## Server
- [x] Add `designation` to the device employee socket payload
- [x] Server tests pass on the test database (one known flaky test, `moveRedisKeys`, passes on its own)

## Device app: face setup
- [x] Scan set-up employees first, then suggest only from not-set-up employees
- [x] Suggestion: employee card snackbar (128×128 photo, name, designation, Confirm) and "Tap confirm if this is you"
- [x] Save a 128×128 avatar copy of each server photo; delete it with the photo or employee
- [x] Confirm starts the head-turn capture straight away (no OTP)
- [x] Capture up to 150 frames in 5 seconds, with progress along the viewfinder border
- [x] Check each frame: anti-spoof, matches the server photo, matches the other frames
- [x] Keep the best 30 by quality, head-angle spread and no near-duplicates
- [x] Save them as `SETUP` rows in the faces table (1 SERVER + 30 SETUP + up to 69 LOCAL)
- [x] Restart on face lost or too few frames; abandon after 10 seconds with no face
- [x] Finishing setup records attendance with the normal feedback, no extra learning
- [x] Learned (LOCAL) rows capped at 69, oldest removed first

## Device app: lighting and glare
- [x] Measure light into the camera, backlight, too dark, glare, uneven light and blur on every frame
- [x] Drop failing frames before the anti-spoof check
- [x] One error snackbar at a time in priority order, shown after 1 second and hidden 1 second after it clears
- [x] Log every measurement

## Renames
- [x] Rename the `android` folder to `device`
- [x] Remove what's left of the old `android` folder
- [x] Rename the CI jobs and outputs to web, api, device, redis

## Checks
- [x] Device unit tests and debug build pass
- [x] Server type check passes
- [x] Repo format check passes
- [x] Client tests pass
- [x] Final report
