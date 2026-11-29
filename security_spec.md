# Especificación de Seguridad Firestore — Granja Contable

## 1. Invariantes de Datos y Seguridad (Zero-Trust)
1. **Autenticación obligatoria verificada**: Ninguna lectura ni escritura es pública. Solo cuentas de Google con `email_verified == true` pueden interactuar con Firestore.
2. **Aislamiento por membresía de granja**: El acceso a `farms/{farmId}` y cualquiera de sus subcolecciones exige un documento activo en `farms/{farmId}/members/{emailLower}` con `activo == true` y `eliminadoEn == null`.
3. **Separación estricta de datos financieros (Admin-only)**: Las subcolecciones `precios`, `abonos`, `gastos` y `ventas_valores` rechazan cualquier lectura (`get`, `list`) y escritura (`create`, `update`, `delete`) de usuarios con rol `Operario`.
4. **Cero borrado físico**: Ningún documento puede eliminarse físicamente (`allow delete: if false` en todas las rutas). Toda eliminación se registra como borrado lógico mediante `eliminadoEn`.
5. **Integridad de autor y marca de tiempo**: Toda escritura exige `autorUid == request.auth.uid`, `granjaId == farmId` y `serverUpdatedAt == request.time`.
6. **Unicidad de alimento diario**: `alimento_dia` exige ID fijo `${loteId}_${fecha}` para impedir duplicados por lote y día.
7. **Permisos granulares de Operario**:
   - Puede crear `recogidas` y editar/anular lógicamente solo sus propias recogidas.
   - Puede crear/editar `alimento_dia`, `aves_dia`, `clientes` (creación básica), `movimientos_huevo` (`clasificacion` y `otra_salida`), `movimientos_concentrado` (`entrada` con `precioPendiente == true`), `ventas` (cantidades únicamente, `valorPendiente == true`), `cierres_dia` únicamente de tipo `recogida_lote`, `contadores` (incremento consecutivo) y `resumenes_semana`.
   - En `alertas`, el Operario solo puede marcar/desmarcar la lista de verificación (`checklist`).
   - El Operario **NO** puede leer ni escribir `precios`, `abonos`, `gastos` ni `ventas_valores`; **NO** puede cerrar la bodega del día (`tipoCierre == 'bodega'`), **NO** puede modificar `lotes`, `config`, `guias`, `members`, ni ajustar inventario físico (`ajuste`).

## 2. "Dirty Dozen" — Cargas de prueba adversaria (todas deben retornar `PERMISSION_DENIED`)
1. Usuario sin autenticar intenta leer `farms/G1/recogidas`.
2. Usuario autenticado con `email_verified: false` intenta leer `farms/G1/lotes`.
3. Usuario autenticado que NO figura en `farms/G1/members` intenta leer `farms/G1/lotes`.
4. Operario intenta leer `farms/G1/precios` o un documento `precios/AA`.
5. Operario intenta leer `farms/G1/abonos` o `farms/G1/gastos` o `farms/G1/ventas_valores`.
6. Operario intenta hacer `deleteDoc` sobre `farms/G1/recogidas/{id}`.
7. Operario intenta crear un cierre diario de bodega (`cierres_dia` con `tipoCierre: "bodega"`).
8. Operario intenta modificar el campo `rol` de su propio documento en `members/{email}` a `"Administrador"`.
9. Operario intenta actualizar una alerta escribiendo `estado: "atendida"` o `accionTomada` (solo tiene permitido `checklist`).
10. Operario intenta crear una recogida suplantando identidad (`autorUid` distinto de `request.auth.uid`).
11. Operario intenta enviar un "campo fantasma" (`ghostField: true`) en `recogidas` o `ventas` (rechazado por `hasOnly()`).
12. Operario intenta crear `alimento_dia` con un ID arbitrario que no cumple `${loteId}_${fecha}`.
