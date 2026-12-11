# Apps de ArtCraft en Android (Termux, sin PC)

Receta para convertir las versiones web oficiales de las apps de
[ArtCraft](https://github.com/storytold) en **APK de Android**, compilando todo **en la propia
tablet o teléfono con Termux**. No hace falta PC, Android Studio ni Gradle.

Probado en una Galaxy Tab S10 Ultra (GPU Mali-G720, Android 17) con 15 apps:
FilmCraft, EffectCraft, VectorCraft, FigCraft, DesignCraft, WordCraft, GridCraft, DeckCraft,
PdfCraft, LightCraft, TextureCraft, MaterialCraft, SoundCraft, CADCraft y PhotoCraft.
Todas compilan, se instalan y abren sin errores.

> No es un proyecto oficial de ArtCraft. Aquí no hay apps ni APK, solo los scripts: cada quien
> descarga las versiones oficiales y compila las suyas. Ver [NOTICE](NOTICE).

## Cómo funciona
- **`descargar.sh <id> <versión>`** baja `‹id›-web-‹versión›.zip` del release oficial en GitHub y
  verifica su SHA256 con el `SHA256SUMS.txt` del mismo release.
- **`build.sh <id> <Etiqueta> <versión>`** mete esa web intacta en un APK con un WebView. La app
  se sirve desde los assets en `https://‹id›.local/`, sin servidor ni internet. El script usa
  `aapt2`, `javac`, `d8` y `apksigner`.
- **`todo.sh`** hace las dos cosas para todas las apps de `apps.txt`. Los APK quedan en `dist/`.

El `.wasm` y el JavaScript oficiales **no se modifican**. Solo se agregan dos scripts al `index.html`:

| Archivo | Qué hace |
|---|---|
| `shell/shaders.js` | Parche para GPUs **Mali** (ver abajo). Sin él, las apps que dibujan con WebGL se ven rotas. |
| `shell/craft.js` | Abrir y guardar con los selectores de Android: rellena `showSaveFilePicker` y `showOpenFilePicker` (File System Access API), que el WebView no trae y que PdfCraft, GridCraft, WordCraft, VectorCraft y FilmCraft necesitan para guardar o abrir. Además, botón **⌨** con atajos (Esc, Deshacer, Rehacer, Abrir, Guardar, Copiar, Pegar, teclado en pantalla). Guardar abre el selector de Android, Atrás cierra ventanas y hay ventanas propias en lugar de las del navegador. |

## El problema de Mali
Las apps usan wgpu con el backend GL (WebGL2). El GLSL ES que genera naga declara arreglos
(`float[6]`, `vec4[4]`) y usa constructores de arreglo (`float[2](a, b)`) sin calificador de
precisión. El compilador de Mali los rechaza con
`S0032: no default precision defined for variable 'float[2]'`, mientras que otros drivers lo
toleran. El resultado: PhotoCraft mostraba la imagen semitransparente y caía a «CPU Rendering».

`shaders.js` envuelve `shaderSource` y, antes de compilar:
1. pone `highp` en las declaraciones de arreglos sin precisión;
2. cambia cada constructor `T[N](…)` por una función auxiliar `highp T[N] _pcmk_T_N(…)` que llena
   el arreglo elemento por elemento, porque un constructor de arreglo no admite calificador.

## Uso
```bash
# 1. Entorno (Java, aapt2, d8, apksigner, adb y android.jar de Android 36):
#    ver scripts/instalar-entorno.sh en
#    https://github.com/javieratcservicios/apps-desde-la-tablet
# 2. Compilar todas (≈1.1 GB de APK en total):
bash todo.sh
#    o una sola:
bash descargar.sh filmcraft 0.21.1 && bash build.sh filmcraft FilmCraft 0.21.1
# 3. Instalar (adb inalámbrico, o abre el APK desde Archivos):
adb install -r dist/FilmCraft.apk
```
El paquete queda como `local.craft.<id>`. Para cambiarlo: `PREFIJO=org.mio bash build.sh …`.
La primera vez se crea `shell/craft.keystore` para firmar. Guárdalo, porque sin él no podrás
actualizar las apps instaladas.

Para una versión nueva, cambia el número en `apps.txt` (o en el comando) y vuelve a compilar.

## Límites conocidos
- No hay versión web de StencilCraft, LoopCraft ni AniCraft.
- El lanzador ArtCraft compila, pero no sirve dentro del WebView: su catálogo viene de internet y
  queda bloqueado por CORS.
- EffectCraft avisa de un fallo en la caché OPFS, pero funciona.
- El pellizco y el arrastre con dedo son los de egui. Para dibujo de precisión, mejor S Pen.

## Licencia
Los scripts y la plantilla de este repo tienen licencia [MIT](LICENSE). Las apps conservan la suya
(MIT OR Apache-2.0, de ArtCraft).
