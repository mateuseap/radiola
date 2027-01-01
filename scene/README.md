# The room

`radiola.py` builds and lights the room in Blender 5.3. `pack.py` turns the raw light into the pictures of `public/scene` (the app) and `site/scene` (the page).

Materials, all CC0 from [Poly Haven](https://polyhaven.com), in a folder of your choice (`ASSETS`):

- `rosewood_veneer_02` and `painted_plaster_wall` in 4K, and the model `potted_plant_02` in 2K, as glTF, each in a folder with its name
- `hdri/room.hdr`: `lebombo` in 1K
- `fonts/Yellowtail-Regular.ttf`, from Google Fonts (Apache 2.0)

```sh
blender -b --factory-startup -P scene/radiola.py -- ASSETS PLATES look:wide:all        # a quick photograph
blender -b --factory-startup -P scene/radiola.py -- ASSETS PLATES data layer:wide:lamp empty:wide:lamp arm:wide:lamp mask:wide
blender -b --factory-startup -P scene/pack.py -- PLATES OUT wide
```

The film that opens the page: `open:wide:72`, `open:tall:48`, `door:wide:36`, `door:tall:36` and `needle`, then `film.py` turns the light into pictures with the same tone curve of the app. They need `ASSETS/art`, the painted things of the demo (cover, label, dial, backs) as PNG and `open.json` with the lights.

Cameras: `wide` and `tall` (narrow windows). Lights: `sky`, `sun1`, `sun2`, `sun3`, `lamp`, `dial`. A whole camera takes about ten minutes on a laptop RTX 5060.
