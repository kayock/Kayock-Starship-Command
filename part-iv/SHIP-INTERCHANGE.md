# Starship Designer interchange v1

Export a JSON blueprint in Kayock Starship Designer, then open Ship Assignment in Part IV and import that file. No account, upload or network service is involved. The bundle can open the actual Designer from Shipyard; its JSON files also work in the standalone flight page.

The exact export envelope is `{"format":"kayock-starship-v1","design":{...}}`. The `name` and 0-based hull-family index `family` are required. The optional fields `size, role, engine, wing, bridge, weapon, module, armor, color, accent` use the Designer's own validator and defaults. Names are limited to 70 characters and cannot contain invisible controls. `size` is an integer 50–200, colors are six-digit hex, and component values come from the Designer's enumerations. Maximum file size is 32 KiB. Extra fields (including geometry, scripts, URLs or external asset references) are rejected.

Part IV rebuilds the hull from a built-in silhouette mapped from the Designer family, applies both colors and bounded visual scale, and displays calculated length and configuration. The Designer exports a chassis recipe, not a mesh, absolute width/height, mass, attachment coordinates or shield performance. Configuration names describe the blueprint; flight balance and mission equipment stay the same on every ship. The default Wayfarer model is unchanged.

The next practice preference is browser-local. Every new mission or campaign sortie keeps a validated copy in its flight save, so later imports do not change old flights. Assign a hull to an expedition between sorties; this keeps crew, hull damage, repair kits and history. Original saves without an assignment still use Wayfarer. Files opened at different paths or through different browsers may have different storage.
