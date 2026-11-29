# Granja Contable — Manual rápido de uso

Aplicación contable y de registros productivos para granjas de gallinas ponedoras comerciales en Colombia. Funciona **sin internet** con almacenamiento local (IndexedDB + caché persistente) y sincroniza **en tiempo real** entre todos los teléfonos de la granja mediante **Firebase (Cloud Firestore y Google Auth, plan gratuito Spark)**.

---

## 1. Instalar la aplicación en el teléfono (PWA)

### En Android (Google Chrome)
1. Abre la aplicación en Chrome.
2. En el menú **Más > Ajustes** verás el botón **"Instalar en el celular"**, o toca los **3 puntos (⋮)** arriba a la derecha en Chrome.
3. Elige **"Instalar aplicación"** o **"Agregar a la pantalla principal"**.
4. Desde ese momento puedes abrir **Granja Contable** desde el ícono en tu celular aunque estés en modo avión o sin señal en el galpón.

### En iPhone / iPad (Safari)
1. Abre la aplicación en Safari.
2. Toca el botón **Compartir** (el cuadrado con la flecha hacia arriba).
3. Elige **"Agregar a inicio"** y luego **Agregar**.

---

## 2. Acceso con Google, roles y bloqueo local con PIN

1. **Primer inicio de sesión**: La primera persona que entra con su cuenta de Google crea la granja y queda automáticamente como **Administrador**.
2. **Invitar operarios o administradores**: Desde **Más > Personas**, el Administrador escribe el **correo de Google** y el rol (**Administrador** u **Operario**). Cuando esa persona inicie sesión con Google en su teléfono, quedará unida a la granja con su rol (sin poder ver ni editar precios, cartera o gastos si es Operario). Si alguien intenta entrar sin estar en la lista, verá **"No tienes acceso a esta granja"**.
3. **Bloqueo local del teléfono con PIN de 4 dígitos**: En **Más > Personas** puedes activar un PIN local de 4 números como bloqueo privado de la pantalla de tu celular (no cambia de rol; los permisos dependen siempre de la cuenta de Google).
4. **Configuración en Firebase Console (requerida para producción)**:
   - Activa **Authentication > Sign-in method > Google**.
   - En **Authentication > Settings > Authorized domains**, asegúrate de incluir:
     - `localhost`
     - `ais-dev-5snluveh7lsppll52ubiwg-355593534539.us-east1.run.app`
     - `ais-pre-5snluveh7lsppll52ubiwg-355593534539.us-east1.run.app`

---

## 3. Sincronización en tiempo real, modo sin conexión y plan gratuito Spark

- **Indicador superior**: Muestra **"Conectado"** (verde) cuando sincroniza en vivo, **"Enviando..."** al guardar, o **"Sin conexión: X cambios por enviar"** (amarillo) cuando estás sin señal en el galpón. Todo cambio entra al instante en el teléfono y sube automáticamente al recuperar internet.
- **Facturas y recibos consecutivos**: Al tener internet, la numeración única se asigna automáticamente con transacción en la nube. Sin internet quedan como **"Pendiente de número"** y se numeran al reconectar (o puedes activar **"Facturar sin internet"** con series por teléfono en **Más > Ajustes**).
- **Ahorro en plan gratuito Spark (50.000 lecturas / 20.000 escrituras diarias)**: La app escucha en tiempo real los últimos **14 días** y guarda resúmenes semanales. En **Semana** o **Más > Sincronización en la nube** puedes pulsar **"Ver historial completo (>14 días)"** cuando necesites consultar registros antiguos.
- **Migración inicial de datos previos**: Si ya tenías registros locales antes de conectar la nube, el Administrador puede subirlos con seguridad en **Más > Sincronización en la nube > Subir mis datos locales a la nube** (en lotes con pausa automática al tope gratuito diario).
- **Respaldo manual `.granja`**: Se conserva como respaldo secundario en **Más > Sincronización en la nube**.

---

## 4. Prueba rápida con dos cuentas (Administrador + Operario)

1. Abre la app con tu cuenta principal de Google (**Administrador**) y crea tu granja.
2. En **Más > Personas**, agrega un segundo correo de Google con rol **Operario**.
3. Abre una ventana de incógnito o un segundo teléfono con ese segundo correo:
   - El **Operario** podrá registrar recogidas, alimento del día, salidas de bodega y despachos (sin ver precios, cobros ni gastos).
   - Al guardar una recogida como Operario, aparecerá en vivo en la pantalla del Administrador junto con un aviso breve, y el Administrador podrá asignar valor al despacho pendiente.

---

## 5. Exportación a Excel y copias de respaldo

- En **Más > Descargar Excel (.xlsx)** puedes exportar todo un lote, un rango de fechas o toda la granja en un archivo `.xlsx` con las hojas `Iniciar`, `Manejos`, `Levante`, `PROD`, `INVENTARIOS`, `Sem-L`, `ECONO`, `Pr-Sem` y `Guías`.
- En **Más > Ajustes y respaldos** puedes guardar copias completas en formato `.json`.

---

## 6. Desarrollo y pruebas técnicas

```bash
npm install
npm test        # Ejecuta pruebas unitarias del motor de cálculos, fusión y sincronización nube
npm run build   # Compila la PWA lista para producción
```

