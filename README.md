# Kayock Starship Command — Fleet Commander Edition

Design your ship in 3D, launch it, explore eight star systems, fight raiders, hail vessels, dock at stations, trade cargo, undertake missions and build diplomatic reputation. Runs in a browser on Windows or Ubuntu. No paid APIs.

## Run

Install Node.js and Python 3, then run `npm ci` and `python -m http.server 8003 --bind 127.0.0.1`. Open http://127.0.0.1:8003/. On Ubuntu use `python3` if needed. Serve the complete directory, including installed Three.js dependencies. Do not open index.html directly as a file.

## Flight controls

W/S impulse, A/D yaw, arrow up/down pitch, R/V vertical thrusters, Z/B roll, T target, E autopilot, F fire, H shields, X scan, Q hail, C camera, J galaxy map, P pause. Click visible objects to target them. Use Galactic Operations for diplomacy, navigation and docking. Dock within 35 km at under 5 km/s.

Campaign progress is stored in browser localStorage by vessel name; flight position and hull damage do not persist; subsystem damage and fleet assignments persist. Native local speech voices are optional; synthesized sound effects and subtitles remain available. This is a playable development build, not a finished commercial game.

## Beyond the Frontier and Fleet Commander

Six speaking crew stations, persistent subsystem damage and repairs, event-based planetary expeditions, artifacts, galactic news, fleet commissioning from saved ship designs, and operational armed escorts. Cadet is the default difficulty; Explorer and Sandbox support relaxed play. Tactical Command includes Red Alert (L), torpedoes (G), shield boost, tactical assist, evasion and escort orders. Native speech uses available local browser voices. Campaign export is available in Galactic news. Walkable bridge interiors, independent shuttle flight, campaign import and optional local LLM dialogue are planned, not yet implemented.
