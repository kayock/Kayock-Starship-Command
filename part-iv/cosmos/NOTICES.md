# Horizon scene reference

The Part IV horizon scene is a new GLSL/WebGL2 implementation made specifically for the Kayock flight controls. Its inspiration is Kayock Universe Simulator's Cinematic View (Eric Z Fox/Kayock, MIT), documenting the integration of [blackhole-sim](https://github.com/algometrix/blackhole-sim) by algometrix, MIT, at revision `0ee5541ec4ffcd9ca708f37c080bf00b7f3ef6d1`. No upstream shader, bundled code, texture, Three.js, or lil-gui code is imported by this renderer. The separate Universe Simulator retains its own cinematic notices and licenses.

The game scene models a stylized horizon silhouette, impact-dependent bending of the apparent background, a near-side accretion disk, and an approximate secondary lensed image. It is not a general-relativistic ray tracer or a physically calibrated Kerr/Schwarzschild simulation.
