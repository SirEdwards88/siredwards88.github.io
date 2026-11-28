# Sir Edwards — raíz del dominio

Este repositorio publica `https://siredwards88.github.io/` y sirve de soporte a la verificación Android de Sir Edwards Quiz.

- El juego permanece en `https://siredwards88.github.io/sir-edwards-quiz/` (otro repositorio).
- La futura asociación Android se publicará en `/.well-known/assetlinks.json` **solo después** de disponer del nombre de paquete y de la huella SHA-256 reales de la firma.
- No subir aquí claves privadas, contraseñas, keystores ni datos personales.
- `eliminar-cuenta.html` (+ `eliminar-cuenta.js` y `eliminar-cuenta-limpieza.js`): eliminación de cuentas de Quiz desde el navegador, fuera del ámbito de la app Android. Requiere el Worker con la migración 0012. `eliminar-cuenta-limpieza.js` es copia literal de `src/online/account-cleanup.js` de la PWA.
- La activación de GitHub Pages debe comprobarse en Settings → Pages; este repositorio por sí solo no confirma que el sitio esté publicado.
