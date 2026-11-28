# Granja Contable — Manual rápido de uso

Aplicación contable y de registros productivos para granjas de gallinas ponedoras comerciales en Colombia. Funciona **100 % sin internet**, guarda todo en el teléfono (IndexedDB) y permite sincronizar datos entre celulares de la misma granja sin servidor central.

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

## 2. Usuarios y PIN de 4 dígitos

La aplicación no pide correos ni contraseñas largas. Por defecto trae dos perfiles iniciales (que puedes cambiar o ampliar en **Más > Usuarios y PIN**):
- **Administrador** (PIN inicial: `1234`): acceso completo a lotes, costos, ventas, balances, Excel, borrado y ajustes.
- **Operario** (PIN inicial: `0000`): registro diario de aves, huevos, alimento, agua, vacunas e inventarios, además del tablero básico.

---

## 3. Cómo compartir información entre teléfonos de la misma granja

Cada teléfono guarda su propia copia completa y funciona de manera independiente. Para unir los datos:

### Paso único: emparejar los teléfonos
1. En el teléfono del **Administrador**, entra a **Más > Compartir entre teléfonos**. Verás un código de granja de 8 caracteres y un código QR.
2. En el teléfono del **Operario**, entra a **Más > Compartir entre teléfonos**, toca **Escanear QR** (o escribe el código de 8 letras) y toca **Unirme**.

### Opción principal: compartir archivo `.granja` (WhatsApp, Bluetooth o correo)
1. En **Más > Compartir entre teléfonos**, toca **"Compartir cambios"**.
2. Se genera un archivo cifrado `.granja` únicamente con los cambios recientes. Envíalo por WhatsApp, correo o Bluetooth al otro teléfono.
3. En el otro teléfono, abre **Más > Compartir entre teléfonos**, toca **"Recibir cambios (.granja)"** y selecciona el archivo recibido.
4. La aplicación combina los datos automáticamente, conserva el cambio más reciente y te muestra cuántos registros nuevos o actualizados entraron. Si dos teléfonos modificaron el mismo día sin haberse sincronizado antes, aparecerá una alerta en **Conflictos** con las dos versiones lado a lado para elegir la correcta sin perder información.

### Opción alternativa: sincronizar cerca (mismo Wi-Fi, sin internet)
1. Si ambos teléfonos están conectados al mismo router Wi-Fi, toca **"Iniciar envío cercano"** en un teléfono y escanea el QR desde el otro usando **"Escanear QR cercano"**.

---

## 4. Exportación a Excel y copias de respaldo

- En **Más > Descargar Excel (.xlsx)** puedes exportar todo un lote, un rango de fechas o toda la granja en un archivo `.xlsx` con las hojas `Iniciar`, `Manejos`, `Levante`, `PROD`, `INVENTARIOS`, `Sem-L`, `ECONO`, `Pr-Sem` y `Guías`, con encabezados fijos, formatos en pesos colombianos (COP) y fórmulas de Excel.
- En **Más > Ajustes y respaldos** puedes guardar copias completas en formato `.json` cuando la app muestre el recordatorio semanal.

---

## 5. Desarrollo y pruebas técnicas

```bash
npm install
npm test        # Ejecuta pruebas unitarias del motor de cálculos y fusión P2P
npm run build   # Compila la PWA lista para producción
```
