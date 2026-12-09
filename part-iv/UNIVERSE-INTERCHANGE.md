# Free Exploration and Universe Simulator

Use **Save JSON** in the 2D Kayock Universe Simulator, not the separate Cinematic Preview. In Part IV select **Free Exploration · Science Sandbox**, then **Import Universe Simulator JSON** and **Launch this sector**. The local file is never uploaded, and neither application needs the other running.

The source format is a bare array of 1 to 64 objects containing unique `id`, `name`, `mass` (kg), `radius` (m), `x/y` (m), `vx/vy` (m/s), and `color`. This branch accepts bounded finite source values, requires positive mass and radius, retains displayed SI properties, and limits input to 64 KiB. Hex colors are used as-is; other color strings become a generic blue. The 2D export does not specify orbital elements, object types, relativity or 3D positions; those aren't claimed as imported.

The flight view recenters on the most massive body, maps the original plane to X/Z, compresses distances, and exaggerates visible radii. Close and coincident bodies can overlap, just as their snapshots can. The exported coordinates and velocities remain visible in the science panel; the imported bodies don't orbit in flight. In this game scene, flight physics and a proximity guard are independent from Universe Simulator's Newtonian integration.

With no imported file, choose **Ringed Frontier**, **Three Suns**, or **Dark Current**, with any 32-bit unsigned seed. Each fixed sector changes reproducibly with the seed. The pulsar, rings, and accretion effects are cinematic. The black hole has an illustrated no-return zone, not a calculated spacetime solution.

Survey targets using the nose, **B** or **F**, and the distance/speed readouts. The optional approach assist gives way when you touch the controls. There is no required combat, timer or final score. Use the three independent exploration save slots to restore a survey and its sector. The active flight never changes just because a different import or seed is staged for the next launch.
