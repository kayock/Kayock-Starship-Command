# Release verification

The playable runtime files are byte-for-byte unchanged from the tested Stellar Wake build; only the standalone file name, documentation and screenshots changed. The final ZIP was separately checked for integrity, extracted, and compared to the tested package.

- 136 source tests passed, including validation for saves and controller input.
- Portable Quadro P2000: Stellar Wake from entry to after-image, photo export, failure/retry; original black-hole rescue through launch, docking, extraction and save/reload. Canvas fallback: Stellar Wake through the same mission route.
- SwiftShader: 14 render starts and the recorded Saitek P220 input fixture. Earlier physical Windows steering feedback is not a new Windows test.
- Original Fleet Combat: ship controls and weapons, original rescue reward, browser-save restoration, and navigation to Part IV.
- Cumulative build checks also covered the two-baseline pulsar survey, representative Expedition and Bridge workflows, and restoring a relay jump in flight. Those checks were not every route on one complete playthrough.
- No live installation, network exposure or GitHub changes.

## Final release replay

The exact launcher runtime was served at 127.0.0.1:8747 and its main game script was compared byte-for-byte to the extracted copy. The final packaging step added documentation and test reports without changing the game files or launcher.

- On Portable's Quadro P2000, the exact launcher replayed the original rescue, failure and retry, save/reload, the link back from Fleet Combat, and representative Bridge station actions. The standalone reloaded Expedition profile two, advanced training to rescue, and left practice saves alone.
- In the opening black-hole Chase view, at 999 × 581 CSS pixels, the final launcher drew about 30 times per second on Low and 60 on Medium, High, and Cinematic. Each measurement was four seconds after a short warm-up. This is not a Windows benchmark, a long-run guarantee, or a measurement of GPU completion rates.
- The JSON reports are in Verification/.
 - The exact standalone also resumed the free-flight warp checkpoint and arrived with the reserve intact.
