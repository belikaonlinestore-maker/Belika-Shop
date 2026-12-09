# Belika Store Native Release — 80-step execution checklist

Source of truth: latest web upgrade branch at the time this branch was created. Keep the web and native apps aligned; do not merge this branch into `main` until review and acceptance.

## Phase 1 — Source and parity audit (1–10)
- [ ] 01. Freeze the audited web commit SHA.
- [ ] 02. Inventory all web routes and screen entry points.
- [ ] 03. Inventory customer-facing workflows.
- [ ] 04. Inventory staff and owner workflows.
- [ ] 05. Inventory API endpoints used by the web app.
- [ ] 06. Map shared domain models and validation rules.
- [ ] 07. Map authentication, role and permission rules.
- [ ] 08. Map checkout, payment and delivery rules.
- [ ] 09. Map media, camera, AI and upload workflows.
- [ ] 10. Create a web-to-native parity matrix with acceptance criteria.

## Phase 2 — Native foundation (11–20)
- [ ] 11. Confirm Expo SDK and React Native compatibility.
- [ ] 12. Confirm Android application ID and iOS bundle identifier.
- [ ] 13. Confirm app icons, splash assets and launch presentation.
- [ ] 14. Confirm shared-domain imports work in local and EAS builds.
- [ ] 15. Confirm API base URL selection and production environment.
- [ ] 16. Confirm proxy authentication is never hard-coded into public builds.
- [ ] 17. Add secure credential storage for authentication tokens.
- [ ] 18. Verify persisted cart, wishlist and customer state.
- [ ] 19. Verify network retry, timeout and offline/error states.
- [ ] 20. Establish a repeatable TypeScript and Expo validation command.

## Phase 3 — Customer storefront (21–30)
- [ ] 21. Verify splash and first-launch experience.
- [ ] 22. Verify English and Amharic language switching.
- [ ] 23. Verify home page and promotional carousel.
- [ ] 24. Verify Women, Men and Kids departments.
- [ ] 25. Verify category and subcategory browsing.
- [ ] 26. Verify catalogue search and filtering.
- [ ] 27. Verify sorting, deals and new-arrival filters.
- [ ] 28. Verify product cards and product image loading.
- [ ] 29. Verify product detail gallery and zoom gestures.
- [ ] 30. Verify size, color, stock and variant selection.

## Phase 4 — Shopping and checkout (31–40)
- [ ] 31. Verify quick-add and quantity controls.
- [ ] 32. Verify cart persistence and item editing.
- [ ] 33. Verify wishlist persistence and account sync.
- [ ] 34. Verify product comparison.
- [ ] 35. Verify promo-code validation.
- [ ] 36. Verify pickup and delivery selection.
- [ ] 37. Verify Addis Ababa delivery zones and fee calculation.
- [ ] 38. Verify saved customer addresses and map coordinates.
- [ ] 39. Verify payment methods and receipt handling.
- [ ] 40. Verify order submission against the production API.

## Phase 5 — Customer account and after-sales (41–50)
- [ ] 41. Verify registration.
- [ ] 42. Verify sign-in and sign-out.
- [ ] 43. Verify OTP and password-reset flows.
- [ ] 44. Verify profile editing.
- [ ] 45. Verify order history.
- [ ] 46. Verify order tracking and status refresh.
- [ ] 47. Verify saved addresses.
- [ ] 48. Verify customer notifications.
- [ ] 49. Verify support messages and replies.
- [ ] 50. Verify waitlist and back-in-stock journeys.

## Phase 6 — Staff and owner operations (51–60)
- [ ] 51. Verify role-based access boundaries.
- [ ] 52. Verify owner workspace and dashboard.
- [ ] 53. Verify staff task creation and assignment.
- [ ] 54. Verify branch and department management.
- [ ] 55. Verify product creation and editing.
- [ ] 56. Verify product image capture and upload.
- [ ] 57. Verify product approval workflow.
- [ ] 58. Verify inventory and stock movements.
- [ ] 59. Verify order fulfillment and status changes.
- [ ] 60. Verify walk-in sales and sales reporting.

## Phase 7 — Device capabilities and resilience (61–70)
- [ ] 61. Verify camera permission prompts and denial handling.
- [ ] 62. Verify photo-library permission prompts and denial handling.
- [ ] 63. Verify visual-search request and result handling.
- [ ] 64. Verify payment-receipt image selection.
- [ ] 65. Verify share and external-link actions.
- [ ] 66. Verify Android back navigation and modal dismissal.
- [ ] 67. Verify iOS safe areas, keyboard and gesture behavior.
- [ ] 68. Verify accessibility labels and touch-target sizes.
- [ ] 69. Verify slow-network and offline recovery.
- [ ] 70. Verify large catalog scrolling and memory behavior.

## Phase 8 — Release and parity gates (71–80)
- [ ] 71. Run TypeScript validation.
- [ ] 72. Run Expo configuration validation.
- [ ] 73. Run Android production dependency and permission review.
- [ ] 74. Run iOS production permission and signing review.
- [ ] 75. Produce an Android preview APK.
- [ ] 76. Produce an iOS preview build.
- [ ] 77. Install and test Android on a physical device.
- [ ] 78. Install and test iOS on a physical device or TestFlight.
- [ ] 79. Re-run the web/native parity matrix against the frozen web commit.
- [ ] 80. Publish release notes and submit only after all release gates pass.

## Release status

- Codebase source: latest web-upgrade branch copied into the native development branch.
- Automated typecheck/build workflow: pending setup and execution.
- Android build artifact: not yet verified.
- iOS build artifact: not yet verified.
- Physical-device QA: not yet verified.
- Store publication: not yet completed.

Do not mark a step complete without recorded evidence. Sample catalog entries are demo data; confirm production API data before customer launch.
