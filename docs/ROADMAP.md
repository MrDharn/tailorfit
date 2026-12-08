# 10-week plan

| Week | Goal | Done when |
|---|---|---|
| 1 | Accounts, Supabase project, run this codebase end to end on a real phone | Sign up → scan → review runs on iOS and Android |
| 2 | Fix first-run build issues; bundle MediaPipe model/WASM into the app | Scan works in airplane mode |
| 3–4 | **Accuracy study** (protocol below) and calibration | ≥ 90% of bust/waist/hip within 2 cm on 20+ women of varied sizes and skin tones |
| 5 | Scan UX polish: voice countdown, better silhouette guide, retake hints, low-light detection | A first-time tester finishes a scan in under 3 minutes unaided |
| 6 | Catalogue with your real designs/fabrics; tune pricing numbers with your costs | You can add a design yourself in the dashboard in 5 minutes |
| 7 | Payments live in Stripe test mode, then live mode; Apple Pay + Google Pay | A real test order shows on your dashboard with PDF |
| 8 | Order alerts (email/WhatsApp), customer order tracking polish, privacy policy + terms | |
| 9 | TestFlight + Play internal testing with 10 real customers | Fix what they trip on |
| 10 | Store submission (allow 1–2 weeks of Apple review: start in week 9) | |

Realistic: 10 weeks is achievable only if the accuracy study in weeks 3–4 passes. If it does not, the fallback is already built: "I'll type my own measurements" plus the editable review screen, so you can still launch while improving the scan.

# Accuracy protocol (the 2 cm target)

1. Recruit 20–30 volunteers: sizes UK 8–28, a range of heights (150–185 cm), skin tones, and clothing (leggings + fitted top).
2. A tailor measures each person with a tape: bust (fullest), waist (natural), hip (fullest), shoulder, arm length, nape-to-waist, waist-to-floor. Two readings, average. Record in a sheet.
3. The same person does the in-app scan alone, as a customer would. Save the AI values (the `edited_fields` column shows what she changed; for this test do not edit).
4. Compute error = AI − tape for each measurement. Report mean error (bias) and the share within ±2 cm.
5. **Calibrate:** if bust is consistently +3 cm, set `bustK` to about 0.97 in `shared/measurements.ts` (`DEFAULT_CALIBRATION`), run `./scripts/sync-shared.sh`, and re-test on a fresh group so you don't overfit.
6. Typical trouble spots: loose clothing, hair or dress hiding the waist, phone tilted, standing too close (wide-angle distortion), arms touching the torso in the side photo, very deep glute or bust shape that the ellipse under-reads. If girths stay off, the next step is replacing the ellipse with a fitted shape using extra side-view points, or adding a "torso depth" prompt, not a custom AI.
7. Decision rule: bust/waist/hip ≥ 90% within 2 cm → ship the AI scan as the default. Below that → ship it as "suggested measurements" and make the review step mandatory with a tape-measure tip.
