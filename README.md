# Kayock Starship Command

Fly a black-hole rescue, command a seven-station bridge, or take a starship you designed into the original Fleet Combat. **Part IV** adds 14 Flight Operations and a nine-sortie Expedition campaign.

![The debris streams of Stellar Wake, captured in the game's Photo Mode](screenshots/stellar-wake.png)

## Play offline

1. Download **Kayock-Starship-Command-Part-IV.zip** from the [GitHub release](https://github.com/kayock/Kayock-Starship-Command/releases/tag/v1.0.0) and extract the entire ZIP.
2. On Windows, run **Start-Starship.cmd** with Python 3 installed. On Linux or macOS, run `python3 launch-local.py` from the extracted folder. Keep the launcher open while playing.
3. Pick **Stellar Wake** under **Flight Operations** to watch a star pass a black hole, or start with **First Flight** to learn the controls.

For Part IV without Python, open **Kayock-Starship-Part-IV-Standalone.html** from the ZIP. Use the launcher if you want Fleet Combat, the Shipyard, and Part IV to share controller bindings. Saves stay in your browser; keep the same browser profile and address. Gamepad mapping is optional and supports raw inputs as well as standard controllers.

[Flight and setup guide](PART-IV-RELEASE.md) · [Controls and mission tips](START-HERE.txt) · [Verification and platform limits](VERIFICATION.md)

## Run from source

With Node.js and Python 3 installed, run `npm ci` once, then `python3 launch-local.py` (or `Start-Starship.cmd` on Windows). The game opens at `http://127.0.0.1:8747/part-iv/?mission=rescue`. The runtime needs no account or paid API. Run tests with `node --test core.test.js part-iv/*.test.mjs part-iv/*/*.test.mjs`.

## Fleet Combat controls

W/S impulse, A/D yaw, arrow up/down pitch, R/V vertical thrusters, Z/B roll, T target, E autopilot, F fire, H shields, X scan, Q hail, C camera, J galaxy map, P pause. Click visible objects to target them. Use Galactic Operations for diplomacy, navigation and docking. Dock within 35 km at under 5 km/s.

Campaign progress is stored in browser localStorage by vessel name; flight position and hull damage do not persist; subsystem damage and fleet assignments persist. Native local speech voices are optional; synthesized sound effects and subtitles remain available. This is a playable development build, not a finished commercial game.

## Beyond the Frontier and Fleet Commander

Six speaking crew stations, persistent subsystem damage and repairs, event-based planetary expeditions, artifacts, galactic news, fleet commissioning from saved ship designs, and operational armed escorts. Cadet is the default difficulty; Explorer and Sandbox support relaxed play. Tactical Command includes Red Alert (L), torpedoes (G), shield boost, tactical assist, evasion and escort orders. Native speech uses available local browser voices. Campaign export is available in Galactic news. Walkable bridge interiors, independent shuttle flight, campaign import and optional local LLM dialogue are planned, not yet implemented.
