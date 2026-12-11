# Random Monkeys — Diseño del modo incremental (v1 · 2026-12-06)

Documento de diseño del cambio de planes (D54). Es el **punto intermedio** antes de tocar la sala: fija las reglas de
rigor, los monos con su matemática, la gestión, las capas tipo Antimatter Dimensions y lo que ya se midió.
Código: `js/incremental/modelo.js` (matemática pura), `tools/escalera_quijote.mjs`, `tools/simular_partida.mjs`.

## 0. Horizonte
Un juego incremental donde gestionás una granja de monos que teclean al azar para escribir el Quijote, empezando por
«EN UN LUGAR DE LA MANCHA». Cada mejora cambia **probabilidades reales**, y el juego siempre muestra cuánto falta de
verdad. A lo lejos: gente compitiendo por la mejor granja (§9).

**Meta de tiempo (D64, 2026-12-07; antes eran 2 meses):** la primera línea tarda **unas 2 semanas**, como el primer
Infinity de Antimatter Dimensions, y los **2 meses** quedan para la oración completa. Hitos festejados todo el camino. Después se itera sobre lo ya logrado (§6).

**Meta final (D60, 2026-12-07): el Quijote entero**, en ortografía moderna (Proyecto Gutenberg #2000, D61). Escalera:
la línea → la oración → el párrafo → el capítulo I → la Primera Parte (1605) → la Segunda Parte (1615). Con unos 2,1
millones de caracteres, P ronda 10^(−3,2 millones) con 33 teclas parejas y 10^(−1,3 millones) con la mejor memoria
(estimado; medir sobre el texto). Es alcanzable sin romper el rigor: como en Antimatter Dimensions, los números pasan
10^308, y la ley dice la verdad para la granja que tenés, aunque esa granja no quepa en el universo.

## 1. Las reglas de rigor (la constitución del juego)
1. **Nunca una letra fija.** Toda letra o palabra sale de una distribución al azar. Las mejoras cambian esa
   distribución (pesos, memoria, diccionario) o el ritmo, nunca el resultado.
2. **La ley siempre dice la verdad.** La probabilidad de la frase, la tasa λ (apariciones esperadas por segundo) y el
   tiempo esperado salen del estado real (como hoy en `js/law.js`). Si una mejora no cambia P, la ley lo muestra.
3. **Castellano sí, el texto no.** Un mono puede saber cómo se escribe el castellano, pero no el Quijote. Tope de
   memoria: 4 letras. (Es sobre lo que **saben** los monos, no sobre qué texto se escribe: el objetivo es el Quijote real.) **Única excepción, carísima: el Mono Cervantes** (§4.2), que aprendió de su propio libro, y la
   ley lo marca aparte.
4. **Simular a escala sin mentir.** Los monos de la sala teclean letras reales. El resto de la granja no se teclea uno
   por uno: se sortea con las distribuciones exactas. El mejor comienzo nuevo en un paso dt es
   `max{k : U < 1 − e^(−λ_k·dt)}` con un único U (ver un comienzo de largo k implica ver todos los más cortos: el sorteo
   es exacto, no un promedio).
5. **Todo número que se muestra sale del modelo** (`modelo.js`), y cada mono nuevo trae su fórmula y su test.

Lo que **no** es trampa, aunque acerque mucho la frase: teclados con menos teclas, carteles, diccionarios filtrados,
memoria de castellano y más monos. Todo eso es azar sesgado, y la ley lo mide.

## 2. El bucle
```
monos teclean ──► palabras (≥2 letras) ──► plata ──► contratar / mejorar ──► más ritmo y mejor P
      │                                                                          │
      └──────────────► comienzos de la frase (hitos al azar) ◄────────────────────┘
```
- **Plata = maravedís (D62).** La moneda es el maravedí, la de la España de Cervantes. En el texto «plata» quiere
  decir maravedís.
- **Plata:** cada palabra del diccionario que aparece en una hoja (como tramo, como el detector actual) paga
  `10^(largo−2)`: «EN» paga 1, «CASA» paga 100. Plata esperada por letra con 33 teclas parejas: 0,093.
- **El pulso del juego: el mejor comienzo.** «E», «EN», «EN », «EN U»… Cada letra nueva es un hito al azar, más
  difícil que el anterior. Es lo que se festeja en la sala y la métrica de la competencia.
- **Índice Cervantes** = −log10(tiempo esperado de la línea, en años). Arranca en −28,9 con un chimpancé. Es el número
  que el jugador empuja hacia arriba, como el exponente de Antimatter Dimensions.

## 3. Hojas y sectores (donde está la estrategia)
- Cada **sector** escribe **una hoja**. La próxima letra de la hoja es del mono m con probabilidad `r_m / R` (procesos
  de Poisson superpuestos; es exacto). Por eso **mezclar monos diluye**: medido, 10 orangutanes con memoria 4 dan la
  línea en 10^6,3 años, y si les agregás 100 chimpancés en la misma hoja, en **10^23,8 años**.
- Los **aulladores** escriben palabras enteras: van en hojas de palabras y no se mezclan con los de letras.
- Varios sectores suman tasas: el primer éxito llega con `λ_total = Σ λ_sector`.
- **Monos de apoyo** (capuchino, macaco) no teclean: actúan sobre su sector. **Sinergia** = combinar distribuciones
  (el cartel del macaco filtra el diccionario del aullador).
- Decisión del jugador: qué sector caza la frase y qué sector gana plata. El teclado reducido acerca la frase, pero
  corta la plata de las palabras con otras letras, y si le falta una sola tecla de la frase, P = 0.

## 4. Los monos

### 4.1 Los seis de la sala (especies del títere)
| Mono | Rol | Poder (la matemática) | Problema de mono |
|---|---|---|---|
| **Chimpancé** | base | Teclea parejo las 33 teclas, 1/s. El mono del teorema. | Se distrae, duerme, bosteza (eventos actuales). |
| **Mandril** | fuerza bruta | Ritmo ×4. Ideal para la plata, veneno para una hoja de caza (diluye). | «Más peligroso que mono con navaja»: rompe teclados; teclado roto = ritmo 0 hasta repararlo. |
| **Capuchino** | economista | +50 % de plata en su sector. No toca P. Real: los capuchinos de Yale aprendieron a usar fichas como dinero (Chen y Santos, 2005). | Pide aumento; si no se lo das, hace huelga de brazos caídos. |
| **Macaco** | cultura | Enseña el cartel con la frase. Cada mono del sector lo mira con probabilidad q y ahí elige entre las teclas o palabras de la frase. Con n macacos, q = 1 − 0,65^n. Real: los macacos de Kōjima aprendieron a lavar batatas copiándose. | El «mono número cien» (mito): ver §8. |
| **Aullador** | dictador | Grita palabras enteras al azar del diccionario (4.819). Con un macaco al lado, el diccionario se filtra a las **194 palabras** escritas con las letras de la frase. Es la sinergia más fuerte medida. | Ruidoso: sus gritos pueden despertar o enojar al resto del sector. |
| **Orangután** | bibliotecario | Recuerda las últimas k letras de la hoja y teclea según el castellano (k = 1 a 4, se compra). Lento: 0,5/s. Guiño: el Bibliotecario de Mundodisco («Ook»). | Se ofende si lo mezclan con chimpancés (la dilución se ve en la ley). |

### 4.2 Legendarios (uno de cada uno, muy caros)
- **Mono Cervantes.** Memoria de 4 letras **entrenada sobre el Quijote**: la excepción de la regla 3. Es la mejora más
  grande del juego. Gags con historia real:
  - **Manco de Lepanto:** teclea con una mano, a mitad de ritmo.
  - **Cautivo en Argel** (1575–1580): evento al azar en el que lo capturan y hay que pagar el rescate. Los trinitarios
    pagaron 500 escudos.
  - **Preso en Sevilla:** a veces lo meten preso. Según la leyenda, ahí ideó el Quijote: mientras está preso, su
    memoria vale más.
  - **Avellaneda:** un mono rival publica un Quijote falso (el apócrifo de 1614) y te roba plata o te ensucia la hoja.
- **Los tres monos sabios** (Nikkō):
  - **No ve** teclea sin mirar: siempre exactamente parejo y nunca diluye un cartel.
  - **No oye** es inmune a los gritos del aullador y del jefe.
  - **No habla** es el chiste: no hace nada distinto, porque ningún mono habla (D41). La ley lo confirma.
- **Mono astronauta (Ham, NASA 1961):** el ritmo más alto del juego, pero solo en ventanas cortas («lanzamientos»).
- **Mono de tres cabezas** (Monkey Island): tres teclados, ×3 de ritmo; cada cabeza se distrae por su cuenta.

## 5. Gestión: los monos siguen siendo monos
- **Contratar** a un sector, **mover** de sector, **pausar** (licencia: no teclea y cobra la mitad) y **despedir**
  (indemnización según los días trabajados; despedir a uno recién contratado es casi gratis). Pausar sirve para
  probar combinaciones: la ley muestra al instante cómo cambia λ.
- **Sueldos en bananas** por segundo. Sin bananas, el ritmo cae y aparecen los enojados.
- **Problemas:** teclado roto, siesta, huelga, robo de banana, el jefe, enfermedad (los eventos actuales de la sala
  pasan a tener costo). Todo problema es un cambio de ritmo o de distribución, y la ley lo muestra.
- **Automatización (el juego escala):**
  - **Repartidor de bananas:** reparte solo.
  - **Técnico:** repara teclados.
  - **Contrato fijo:** fija el ritmo de un mono pagando más; no se distrae, pero no recibe bananas extra.
  - **Capataces:** contratan monos solos (§6).

### 5.1 Costos, pausa y sinergias (usuario, 2026-12-07; a medir en F17)
- **Dos costos:** precio de entrada al comprar (sube con cada compra) **y** sueldo por segundo. Lo que contrata un
  reclutador paga una **prima de enganche fija** (el precio base del mono, sin la suba): si no alcanza, el reclutador
  **espera**, nunca contrata fiado. Una prima creciente fundiría al virrey en minutos.
- **Agujero a tapar (simulador):** hoy los reclutadores contratan gratis y siguen aunque la plata esté en 0. Con la
  regla nueva, **sin blanca** se para la contratación; si no alcanza para sueldos, los monos paran (gag: **huelga del
  sindicato simio**; el virrey le escribe al Rey).
- **Pausar** cualquier mono, reclutador o al virrey: juntar plata antes de una compra cara, cortar sueldos de un sector
  mientras otro produce. Es estrategia, y la ley muestra al instante cómo cambia λ.
- **Sinergias** (de a dos, dentro de un sector; la ley dice cuánto mueve cada una, p. ej. «el macaco del sector 2 subió
  P ×40»). Ninguna fija letras:
  - Ya diseñadas: macaco + chimpancés/aulladores (cartel), capuchino (+50 % plata), mandril (×4 ritmo, rompe teclados),
    orangután (memoria).
  - **Mandril + capuchino:** el capuchino cobra el seguro de los teclados rotos; el mandril deja de costar reparaciones.
  - **Macaco + orangután:** el cartel le sirve también al orangután. Verificar que no rompa «castellano sí, el texto no»
    (el cartel es azar sesgado y la ley lo mide; a priori no la rompe).
  - **Tamaño de sector:** el ritmo sube con monos juntos hasta N y después baja (se pelean): hay un tamaño óptimo.
  - Criterio: pocas y legibles; cada una entra solo si el simulador muestra que crea una decisión real.

## 6. Capas tipo Antimatter Dimensions
1. **Reclutadores (las «dimensiones»):** el capataz contrata chimpancés por segundo; el gerente contrata capataces;
   el director, gerentes… Como en Antimatter Dimensions, cada nivel hace crecer al de abajo y los números explotan.
   Medido: con capataces y gerentes la granja pasa de 80 a **1.300 millones de chimpancés en 14 días**.
2. **Borradores (reinicio chico, dentro de la partida):** como los Dimension Boost o las Galaxias de Antimatter
   Dimensions. Tirás el borrador: se reinician plata y monos, pero el mejor comienzo queda, y cada letra lograda da un
   multiplicador permanente de ritmo. Así los 2 meses son decenas de borradores, cada uno más rápido que el anterior.
   Así se itera sobre lo que ya lograste, como pidió el usuario. Rigor: el multiplicador es de ritmo, nunca de P.
3. **Publicar (primer reinicio grande):** cuando sale la línea entera, publicás la primera edición. La granja se reinicia y
   ganás **Ediciones** (multiplicadores permanentes). La meta sigue: la oración, el párrafo, el capítulo I…
4. **Pierre Menard (segundo reinicio grande):** en el cuento de Borges, Menard escribe el Quijote palabra por palabra sin
   copiarlo. Con este reinicio, tus monos reescriben lo que ya publicaste más rápido (desafíos con reglas raras).
5. **El infinito, literal:** los números de JavaScript se desbordan en 1,8×10^308 (igual que la Infinity de
   Antimatter Dimensions). Al llegar a 1,8×10^308 monos, la ley muestra el teorema: con infinitos monos y P > 0, la
   frase sale con probabilidad 1 (Borel–Cantelli). Desde ahí se abre **la Biblioteca de Babel**.
6. **El juego dentro del juego (en Babel):** en la pantalla de un mono descubrís que está jugando *Random Monkeys*,
   con su propia granja. Su granja chiquita escribe las letras de ese mono. Y al final, tu granja era un texto
   escrito por los monos de una granja más grande.

Los números grandes ya se manejan como log10 en todo el modelo, así que el desborde no rompe nada antes de tiempo.

## 7. Lo medido
### 7.1 La escalera («EN UN LUGAR DE LA MANCHA», `node tools/escalera_quijote.mjs`)
| Mejora | log10 letras esperadas |
|---|---|
| 33 teclas parejas | 36,4 |
| Teclado con las 12 teclas de la frase | 25,9 |
| Techo de cualquier teclado de letras sueltas (Gibbs) | 24,0 |
| Memoria de 2 / 4 letras (estimado) | 20,2 / 14,4 |
| Aullador, 4.787 palabras | 22,1 (en palabras) |
| Aullador + cartel (190 palabras) | **13,7** |

La oración completa («…de cuyo nombre no quiero acordarme,») queda en 10^36 aun con lo mejor: es la meta eterna.

### 7.2 Combos por sector (100 monos, `modelo.js`)
| Sector | Tiempo esperado de la línea | Plata/s |
|---|---|---|
| 100 chimpancés | 10^26,9 años | 9,3 |
| 100 chimpancés + 5 macacos | 10^17,2 años | **61,4** |
| 10 orangutanes k=4 solos | 10^6,3 años | 0 |
| 10 orangutanes k=4 + 100 chimpancés | 10^23,8 años | 9,3 |
| 100 aulladores + 5 macacos | 10^4,2 años | 0 |

### 7.3 Simulador (`node tools/simular_partida.mjs 5 21`, jugador automático codicioso)
- Primeras letras: «EN» en 1–5 min, «EN U» en 0,5–4 h, «EN UN LUGAR» en 5,5–7,3 h. **LUGAR sale de golpe** porque
  el aullador grita la palabra entera: un premio gordo de verdad.
- **La línea entera: 13,4 / 14,5 / 17,5 días en 3 de 5 partidas; las otras 2 no llegan en 21 días.** El azar pesa de
  verdad (esperas exponenciales). Hay que pensarlo para la competencia (§9).

**Ajuste a 2 meses** (`node tools/simular_partida.mjs 15 200`): bajando el capataz de palabras a 0,00012
aulladores/s, la línea sale en **15 de 15 partidas**, con una mediana de **56 días** (de 36 a 84). Medianas de los
hitos: «EN U» 4,3 h · «EN UN LUGAR» 7,8 h · «EN UN LUGAR DE» 19 h · «…DE L» 2,8 días · «…LA M» 13 días ·
«…LA MAN» 29 días · línea 56 días. Las primeras horas son rápidas y después cada letra cuesta más: la curva que
buscamos. Ojo: es un jugador codicioso; uno humano que planifica debería tardar menos.

### 7.4 Problemas que encontró el simulador (a corregir antes de la primera versión jugable)
0. **[Resuelto en parte por los Borradores, §7.5]** **Dos meses esperando sin nada que comprar aburren.** Con los precios de hoy, desde el día 10 el jugador
   automático casi no compra: solo espera la letra siguiente. Para que los 2 meses sean juego y no espera, hacen falta
   **reinicios dentro de la partida** (los Borradores de §6). Es lo más importante que hay que resolver.
1. **[Resuelto: no sigue con Borradores + Reparto, §7.8]** **Plata sin destino:** a los 9 días hay 10^18 de plata sin gastar. Los monos cazadores encarecen exponencialmente y
   rinden lineal. Faltan sumideros y reclutadores por tipo.
2. **El jugador automático nunca compra orangutanes:** con memoria 1 no se nota, y la 4 está lejos. Hay que acercar
   la memoria (precios) o mostrar en la ley cuánto va a dar con más memoria.
3. **[Resuelto en F19, §7.8: capuchino ^0,35 y más barato]** **El macaco multiplica ×6,6 la plata** como efecto secundario (concentra las teclas en las letras comunes de la
   frase). Es matemática real, pero le roba el papel al capuchino. Ajustar.
4. **Supuestos:** las entropías del orangután (3,3 / 2,8 / 2,4 / 2,0 bits por letra) son estimadas. Para que sea
   riguroso, hay que medir n-gramas sobre el texto real del Quijote (Proyecto Gutenberg #2000, dominio público). Esa
   descarga la autoriza el usuario.

### 7.5 Borradores en el simulador (F16, 2026-12-07)
Cómo quedaron (`node tools/simular_partida.mjs 15 200`; los números se cambian con variables de entorno, ver el código):
- **Tirar el borrador n** pide haber ganado 10^(9 + 0,5·n) maravedís en él (como el costo creciente de los Dimension
  Boost). Se reinician maravedís, monos, bananas, memoria y reclutadores; quedan el mejor comienzo y lo de tinta.
- **Cada borrador da 1 tinta**, y cada mejora de tinta cuesta 1: **pluma** (ritmo ×1,1 a todos los monos), **imprenta**
  (maravedís ×2; no toca ritmo ni P) o **silbato** (reclutadores ×1,3). El jugador automático reparte en ciclo
  imprenta-pluma-imprenta-silbato. **Releer:** cada letra del mejor comienzo que ya estaba al tirar el borrador da ritmo ×1,05.
- Rigor: todo lo que da la tinta es ritmo, reclutamiento o maravedís. Ninguna letra cambia de probabilidad.

| 15 partidas, 200 días | Sin borradores | Con borradores |
|---|---|---|
| Línea entera | 15/15, mediana **51,4 d** (35–78) | 15/15, mediana **11,2 d** (6,4–14,7) |
| Horas sin nada que comprar | **86 %** | **1,0 %** |
| Peor espera sin hacer nada | 4,2 días | 2,1 h |
| Borradores | — | 30–37; el primero a las 6,4 h |

Salidas completas: `entregables/F16_sin_borradores.txt` y `entregables/F16_con_borradores.txt`.

**Lo que se aprendió (más de 20 combinaciones probadas):**
1. **Las horas vacías vienen de los borradores largos.** Dentro de un borrador, las compras se agotan después de
   ~1 día (los precios suben exponencial y la plata, polinomial). En todas las pruebas, el 100 % de las horas vacías
   cayó en borradores de más de 6 h, y casi todas en los de más de 1 día. Para que nunca falte algo que hacer, cada borrador
   tiene que durar menos de un día.
2. **El ritmo de los reinicios y la velocidad de la línea están atados.** Cada maravedí de más termina en λ
   (bananas, aulladores, macacos). Si los borradores son de menos de un día, la granja crece rápido y la línea sale en 1–2
   semanas. Si se la estira a 2 meses (requisito más alto, bananas más caras), los borradores se alargan y vuelven
   las horas vacías (25–35 %). Ninguna combinación dio las dos cosas.
3. **El equilibrio de la tinta:** si la tinta crece exponencial con lo ganado (como los Infinity Points), el juego
   se dispara: la línea en 10 h. Si crece lineal y las mejoras suben de precio geométrico, se traba: los borradores se
   alargan sin fin. Con premio parejo (1 tinta, mejoras a precio fijo) queda estable: es como los Dimension Boost.
4. **Bonus: la varianza bajó.** De 35–78 días sin borradores a 6,4–14,7 con borradores. El azar sigue siendo exacto,
   pero la granja crece tanto que la espera de la última letra pesa menos.
5. Se corrigió un error del simulador: el precio del capataz subía con los que contrataba el gerente (se volvía
   infinito). Ahora sube solo con los comprados. La línea sin borradores pasó de 56 a 51 días.

**Decidido (D64): camino (a)**, más el virrey del camino (b) (§7.6). Lo que estaba pendiente: o la primera línea pasa a ser un hito de ~2 semanas (como el primer Infinity de
Antimatter Dimensions) y los 2 meses quedan para la oración, o hay que darles más profundidad a las compras dentro del
borrador (más niveles de reclutadores) para poder estirarlo sin horas vacías.

### 7.6 El virrey (2026-12-07)
Un tercer nivel de reclutador: **el virrey contrata gerentes** (0,01 por segundo; precio 2×10^11 maravedís, ×1,8 cada uno).
Con él, los borradores largos siguen teniendo qué comprar, y eso deja subir el requisito a 10^(9 + 0,7·n) sin horas
vacías. Se arregló el mismo error que con el capataz: el precio del gerente sube solo con los comprados.
Resultados (`node tools/simular_partida.mjs 15 120`, salida en `entregables/F16_con_virrey.txt`):

| 15 partidas | Sin borradores | Borradores | Borradores + virrey, requisito +0,7 |
|---|---|---|---|
| Línea entera | 51,4 d (35–78) | 11,2 d (6,4–14,7) | **15,0 d (10,1–18,8)** |
| Horas sin nada que comprar | 86 % | 1,0 % | **0,8 %** |
| Peor espera sin hacer nada | 4,2 d | 2,1 h | **1,9 h** |
| Borradores | — | 30–37 | **24–30** (primero a las 6,4 h) |

Medianas de los hitos con virrey: «EN U» 4,3 h · «EN UN LUGAR» 9 h · «EN UN LUGAR DE» 33 h · «…DE LA» 2,5 d ·
«…LA M» 7,6 d · «…LA MAN» 11 d · línea 15 d. Cumple el criterio de F16 con la meta nueva (D64).

**Ajuste al empezar F17 (la economía pasó a `js/incremental/granja.js`, la misma que usa el juego):** el jugador
automático valoraba mal a los reclutadores cuando había imprenta (no contaba el ×2 de maravedís). Con eso arreglado juega
mejor y la línea bajaba a 9 días. Se bajó «releer» de ×1,05 a ×1,02 por letra: **línea 11,2 d (7,7–15,5), «EN U» 4,3 h,
«EN UN LUGAR» 9,5 h, 1,1 % de horas vacías, peor espera 2,3 h** (15 partidas, `entregables/F17_simulador.txt`). Para
llevarla a 14 días hay que encarecer las bananas (×20), y las horas vacías suben a ~4 %. Se deja así hasta que el
usuario juegue: un humano no juega como el jugador automático.

**Cargos de época (nombres para la pantalla; en el código siguen capataz/gerente/virrey):** capataz → **mayordomo**
(el que manda en la hacienda) → **virrey** (el rey no puede estar en todas partes). Más arriba, para capas futuras:
**Consejo de Indias** y **el Rey** («Felipe III firma tu granja»).

### 7.7 Reparto (D66, F17, 2026-12-07)
Los capataces ya no contratan chimpancés: traen **contratos por valor** (`valor` maravedís de precio base por segundo
cada uno, ×silbato) y el jugador los **reparte** con pesos entre chimpancé, mandril, capuchino y aullador (el capataz de
aulladores desaparece; el macaco se sigue comprando a mano). Cada especie recibe su parte del valor dividida por su
precio base. El **mandril es jefe de fila**: ritmo de su sector ×(1 + mandriles)^a (no toca P: multiplica a todos los
del sector por igual). El **capuchino**: maravedís del sector ×(1 + capuchinos)^c. Parámetros en `CONF` de
`js/incremental/granja.js`, que el simulador lee de ahí (pisables con REP, JEFE, CAPU, VALOR, T_PASO, PRECIO_x, CRECE_x).

Barrido completo en `entregables/F17_reparto_barrido.md`. Lo que se aprendió:
- Con a = c = 0,5 todo iba 4× más rápido (2,5 d). Los exponentes y el paso de la tinta mueven poco (3,7–6,4 d en todo el
  rango probado): la palanca es **`valor`** una vez que los exponentes son chicos.
- «EN UN» en <1 h (§11) no se cumplía ni antes (4,6 h): es el arranque, antes del primer capataz. Se arregló con el
  **macaco a 150** (antes 4000: el cartel llega a los ~20 min) y el **chimpancé ×1,10** (antes ×1,12).
- Paso de tinta 1,5 sube las horas vacías a 3–8 %; 1,0 no.

**Elegido:** a = 0,15 · c = 0,2 · valor 0,03 · requisito 10^(9 + 1·n) · macaco 150 · chimpancé ×1,10 · reparto por
defecto 1:1:1:1 (también para partidas guardadas sin reparto; F19 cambió valor, c y el precio del capuchino: §7.8). Resultado (`node tools/simular_partida.mjs 15 40`,
`entregables/F17_reparto_sim.txt`):

| 15 partidas | Antes (F17, sin Reparto) | Reparto D66 crudo (a = c = 0,5) | **Reparto ajustado** |
|---|---|---|---|
| Línea entera | 11,2 d (7,7–15,5) | 2,5 d | **13,8 d (12,2–15,2)** |
| «EN UN» | 4,6 h | — | **44 min** |
| «EN UN LUGAR» | 9,5 h | — | **10,1 h** |
| Horas vacías | 1,1 % | 0 % | **0,4 %** (peor espera 1,5 h) |

**Una especie sola no alcanza** (5 partidas, 40 días, mismos parámetros): solo chimpancés, solo mandriles, solo
capuchinos o solo aulladores no llegan a la línea en 40 días; capuchinos o aulladores solos dejan además 84–96 % de
horas sin nada que comprar. La estrategia es mezclar.

En el juego aparece con el primer capataz y abre su **cartel pergamino** (D67, `js/incremental/cartel.js`: molde
reusable para las próximas mecánicas; se ve una sola vez, guardado en `monkijote.incremental.v1.carteles`).

### 7.8 Economía con el Reparto (F19, 2026-12-08)
Se midieron de nuevo los problemas 1 y 3 de §7.4 con el Reparto prendido (`node tools/simular_partida.mjs 15 40`).
Métricas nuevas del simulador (se imprimen al final de cada corrida):
- **Sobrante (S27)** = maravedís sin gastar ÷ precio de la compra más cara que el jugador automático haría (la que
  valora, le alcance o no); sin ninguna que quiera, ∞. ≤ 10 es sano. Se descartó la medida ingenua (÷ la compra más cara
  que *le alcanza*): da 25 de mediana pero mide otra cosa: un chimpancé a mano entre 10^9 traídos por contratos cuesta
  poco y no sirve, así que la «compra que alcanza» es casi siempre una que nadie quiere. Se imprime igual, como control.
- **Plata en horas de ingreso**: los maravedís sin gastar divididos por lo que entra en una hora.
- **Macacos frente a capuchinos**: multiplicador de plata de cada uno, hora por hora, y el % de horas en que los
  macacos multiplican más.

**Línea de base** (CONF de F17, `entregables/F19_base.txt`):
- Problema 1, **no sigue**: sobrante S27 mediana 0,19 (máx 1,00) del día 3 en adelante; la plata nunca pasa de 5,5 h
  de ingreso. Los 10^18 de §7.4 eran de antes de los Borradores (que reinician la plata) y del Reparto; hoy los
  10^21 maravedís del final son ingreso alto, no plata quieta.
- Problema 3, **sigue**: el criterio de la fase (en la partida mediana, al llegar a la línea, macacos ≤ capuchinos) ya
  pasaba (×8,16 frente a ×25), pero los macacos ganaban el **77 % de las horas** y los capuchinos los pasaban recién a
  los 12,9 d. El macaco satura en ×8,16 con ~10 (cuestan ~1000) y con (1 + n)^0,2 hacían falta 36 000 capuchinos.

**Barrido** (`entregables/F19_barrido.md`, 19 combinaciones de 5 partidas): la palanca es el exponente del capuchino,
compensado con `valor`; encarecer el macaco no cambia el % (satura igual) y rompe «EN UN» < 1 h; abaratar el capuchino
comprado a mano hace que los primeros de cada borrador valgan la pena. Las primeras horas de cada borrador el macaco
siempre gana: queda como mono de arranque, y el capuchino como el de la plata el resto del borrador. No hizo falta
sumidero ni mecánica nueva (no hay cartel nuevo). La plata y P siguen siendo exactas: solo cambian precios y exponentes.

**Elegido:** `capuExp` 0,2 → **0,35** · `valor` 0,03 → **0,015** · capuchino 1500 ×1,25 → **500 ×1,15**
(`modelo.js`). Con eso bastan 403 capuchinos para pasar a todos los macacos. Resultado (`entregables/F19_sim.txt`):

| 15 partidas, 40 d | F17 (línea de base) | **F19** |
|---|---|---|
| Línea entera | 13,8 d (12,2–15,2) | **14,3 d (12,8–14,7)** |
| «EN UN» / «EN UN LUGAR» | 44 min / 10,1 h | **42 min / 10,1 h** |
| Horas vacías | 0,4 % | **0,1 %** (peor espera 1,1 h) |
| Sobrante S27, mediana día 3+ | 0,19 | **0,18** (máx 1,00) |
| Horas con macacos > capuchinos | 76,8 % | **30,9 %** |
| Partida mediana al llegar a la línea | ×8,16 macacos · ×25 capuchinos | **×8,16 · ×292** |

Una especie sola sigue sin alcanzar a la mezcla (5 partidas, 40 d): chimpancé 0/5, mandril 0/5, capuchino 0/5 (45 %
de horas vacías), aullador 1/5 (34,7 d, 85 % vacías).

De paso: el resumen del Reparto mostraba «contratos por 0 maravedís» con 1 capataz (redondeo a 1 decimal). Los
formatos pasaron a `js/incremental/formato.js` y los números menores que 1 se muestran con 2 cifras («0,015»).

## 8. Banco de ideas y gags (con la regla 2: la ley dice si sirve)
- **El capuchino cobra el cartel (le gustó al usuario, 2026-12-08):** cuando los capuchinos pasan a los macacos en
  plata (§7.8), el capuchino les cobra el cartel con un «¡uh-uh!» y les deja una moneda en el banquito.
- **Inflación de bananas (le gustó al usuario, 2026-12-08):** sumidero de reserva por si vuelve la plata sin destino
  (§7.4, 1): con mucha plata quieta, el mercado sube el precio de la banana a la vista. Medir antes de prenderlo.
- **Panfletos «?» (pedido del usuario, 2026-12-08, hecho):** al lado de cada cosa técnica (λ, se espera en, Índice
  Cervantes, letras por segundo, sectores, cada mono, Reparto, Borrador) un «?» abre un pergamino que lo explica sin
  probabilidades (`js/incremental/ayudas.js`), con la tienda incluida. Abajo se ve el títere de la sala de cada
  especie (el jefe para capataz, mayordomo y virrey; `js/incremental/retrato.js`); el escribano de los carteles también
  pasó al títere (ya no usa el arte de Gemini). Toda mecánica nueva trae su panfleto además de su cartel (D67).
- **Juan de la Cuesta, impresor (le gustó al usuario):** imprimió la primera edición en 1605. Cuando aparece la
  imprenta como mejora de tinta, la ley dice «Juan de la Cuesta, impresor, a su servicio».
- **La ínsula Barataria:** Sancho gobierna una ínsula de mentira en la Segunda Parte. Legendario del virrey: «Sancho,
  gobernador»: reclutador carísimo que dura poco y se va con un discurso («desnudo nací, desnudo me hallo»).
- **Sin blanca:** la blanca era medio maravedí; si la granja llega a cero, queda «sin blanca».
- **La tasa de 1605 (verificado en la tasa del libro):** 83 pliegos a 3,5 maravedís = 290 y medio. Precio de Publicar.
  La Segunda Parte (1615) se tasó a 4 por pliego, 73 pliegos = 292: el precio de Publicar la Segunda Parte.
- **El resello de 1603 (inflación real, pedido del usuario 2026-12-07):** con una cédula del 18 de septiembre de
  1603, Felipe III ordenó **duplicar el valor de la moneda de vellón** acuñada antes de 1602: se le estampaba encima un
  sello nuevo, y la pieza de 4 maravedís pasaba a valer 8. Fue mientras Cervantes terminaba la Primera Parte (salió
  en 1605). La medida se presentó como un reajuste del sistema, pero también buscaba recaudar, y alentó la picaresca:
  se sacaban piezas de Navarra para resellarlas en falso (fuentes: García Guerra, Banco de España; García Quatraro, IFINRA).
  **El gag:** un evento raro, «Real Cédula de 1603». Un sello con corona cae sobre la pantalla y todos tus maravedís
  valen el doble... y todos los precios también. La ley lo dice con números: «P no cambió. Tus monos tampoco. El
  Rey sí cobró». Como en la realidad, el Rey se queda con una parte del resello (un impuesto chico a la plata en mano),
  y eso enseña la inflación sin decirlo. **Variante con estrategia:** el **mono falsificador** trae monedas navarras
  para resellar en falso. Si sale bien, maravedís gratis; si lo pescan, el alguacil te embarga un sector un
  rato. Es azar real, con la probabilidad a la vista antes de aceptar. Nada de esto toca la probabilidad de las letras.
- **La tilde (le gustó al usuario, 2026-12-07):** el teclado arranca sin tildes; ponerlas es una mejora cara que
  agrega Á É Í Ó Ú al azar (más teclas, P más chica). Al comprarla, la ley dice: «tu mono sabe dónde va la tilde, la
  RAE está orgullosa».
- **El mono número cien:** una mejora cara que según el mito (Kōjima, años 50) hace que todos aprendan de golpe. La
  comprás, la ley muestra que P no cambió, y tenés un logro: «Te vendieron un mito». Enseña rigor y da risa.
- **Aunque la mona se vista de seda…:** trajes y accesorios cosméticos para los monos. La ley: «mona se queda».
- **Paignton, 2003:** evento real; los monos del zoológico escribieron casi solo la letra S y usaron el teclado de
  baño. Teclado sucio = distribución concentrada en la S hasta limpiarlo.
- **Selfie de Naruto (el macaco):** un mono escribe una palabra larga y reclama derechos de autor; pagás regalías o
  vas a juicio. Basado en el juicio real (2015–2018).
- **Informe para una academia (Kafka):** Pedro el Rojo, el mono que aprendió a hablar. Logro secreto: «Ningún mono
  habló» (D41).
- **El monolito (2001):** mejora del orangután; la sala se oscurece, suena un golpe de hueso y sube k.
- **El jefe sigue siendo el jefe:** sus visitas suben el ritmo ×1,5 por miedo, como hoy en la ley.
- **Huelga del sindicato simio:** si los sueldos quedan atrás, el sector para. Negociás con bananas o con un
  capuchino.
- **Logro «Fue el mejor de los tiempos»:** escribir un comienzo de otro libro famoso por casualidad (la ley calcula P
  de ese texto también).

## 9. Competencia (más adelante)
- Tabla por **Índice Cervantes** (habilidad: qué tan bien armaste la granja) y por **mejor comienzo** (suerte más
  habilidad). Mostrar las dos.
- Si el azar corre en el navegador, se puede falsear: hace falta un servidor que verifique, o semillas con
  repetición. Por eso el sorteo va con semilla desde el día uno (`rng.js` ya existe).
- Temporadas: todos arrancan el mismo día con la misma frase objetivo.

## 10. Riesgos y opinión del asesor
- **Alcance:** esto ya no es una página de fin de semana, es otro producto. La sala (7.600 líneas, arte, eventos)
  pasa a ser la **ventana a la granja**: muestra 100 monos de verdad de tu granja. La interfaz del juego (sectores,
  compras, ley) es nueva y va primero. No meter arte nuevo hasta que el bucle divierta en una versión fea.
- **El éxito de antes** (≥50 fps, destacada cada 10–60 s) sigue vigente para la sala; el del juego es otro: §11.
- **Varianza:** dos partidas iguales pueden tardar 13 días o más de 21. Es honesto, pero frustra. Propuesta: festejar
  los hitos intermedios y que la ley muestre «tuviste mala suerte: esto se esperaba hace 3 días» (con el número real).

## 10.1 La granja dentro de la sala (D65, F18)
- Pestaña **«Granja»** en la sala (al lado de La ley, Palabras, Bitácora, Créditos) con la tienda de `juego.html`.
- Cada mono comprado **entra caminando, busca un lugar libre, se sienta y tipea letras reales**. Se usan los 6 tipos del
  títere. Capataz, mayordomo y virrey se pasean controlando; son los únicos sprites nuevos, en el estilo de la sala (D63).
- **Capataz, mayordomo y virrey: tres sprites distintos (pedido del usuario, 2026-12-08).** No pueden ser el mismo mono.
  Base: el jefe actual del títere (`JEFE` en `js/titere3d.js`), con otro estilo para cada uno, de menos a más rango
  (ropa, color, sombrero o accesorio) para que se distingan de un vistazo. **Aparecen de vez en cuando en la sala**
  (paseo, inspección), no fijos. Hoy los panfletos «?» usan el mismo jefe para los tres (`AYUDAS` en
  `js/incremental/ayudas.js`, campo `mono`): cambiarlos cuando estén los sprites (hecho en F18b).
- **Poses nuevas del títere (pedido del usuario, 2026-12-08):** los panfletos «?» ya van cambiando entre las poses que
  existen (mira a la cámara, aplaude, se para a señalar, se estira, come, arma el cubo, dobla una hoja, tira un
  avioncito, duerme; `VARIEDAD` en `js/incremental/retrato.js`). Falta, para el arte: **sentado arriba de la mesa** y
  otras que no están horneadas. Se agregan en `POSES` de `js/titere3d.js` y se hornean con
  `node tools/hornear_titere.mjs` (cambia el atlas que usa la sala: revisar la sala después).
- **10^9 monos en 100 lugares:** hasta 100 se ven uno por uno. Después la sala muestra 100, y un cartel o la ventana
  cuenta «En otras salas: 1,3e9 chimpancés». Los de la sala tipean de verdad y el resto se sortea exacto (regla 4).
- Al tirar el borrador, la sala se vacía (los monos se van) y vuelve el chimpancé solo: el reinicio se ve.
- **Hecho en F18a (2026-12-09):**
  - La tienda es una sola (`js/incremental/tienda.js`), montada en `juego.html` y en la pestaña «Granja» de la sala
    (primera pestaña). Misma partida guardada (`monkijote.incremental.v1`): lo de una página abre igual en la otra.
  - Modo granja: si hay partida, desde el arranque; si no, al abrir la pestaña (la sala se vacía y queda el chimpancé
    del principio). Sin partida, la sala de siempre con sus 100.
  - Las 6 especies del títere son los 6 tipos del juego: cada mono entra con la suya. Lugar vacío = silla vacía (los
    eventos lo saltean). Chimpancé y mandril teclean a su ritmo del juego (× bananas, pluma, releer, jefe de fila; tope
    8 teclas/s por mono para que la pantalla se lea) y con los pesos reales del cartel del macaco. Capuchino, macaco y
    aullador se sientan sin teclear (en el juego tampoco escriben letras), pero entran en los eventos.
  - Más de 100: los lugares se reparten en proporción (restos mayores, al menos uno por especie;
    `js/incremental/asientos.js`) y el cartel de madera «La granja de afuera» cuenta el resto exacto, con su «?».
  - Respuesta a cada compra (<1 s): el mono que entra caminando (6 a la vez, de a uno cada 0,45 s); el jefe pasa por
    capataz, mayordomo y virrey; globos de mono y aplauso por la banana; sonido «compra» (dos notas; cuatro si cuesta
    ≥10^6 o es tinta); el número que salta; y el papelito con el antes → después de la ley (`js/incremental/compra.js`:
    la misma fórmula, con decimales de más si el redondeo escondería la diferencia). Lo que no mueve la línea
    (capuchino, capataz…) lo dice («línea: igual») y muestra lo que sí cambia (maravedís, contratos).
  - Los que sobran (borrador tirado, huelga, o la sala de siempre al abrir la Granja por primera vez) se levantan de a
    uno (todos en ≤ 6 s) y salen caminando por la puerta (pedido del usuario, 2026-12-09).
  - El aullador grita palabras reales: a su ritmo del juego (R_w del sector de palabras ÷ aulladores, tope 1/s cada
    uno), sorteadas como en el modelo (con q de los macacos, de las palabras de la frase; si no, del diccionario). La
    palabra sale de golpe en la pantalla grande, en naranja, y el globo es un aullido («¡AUUU!»), nunca la palabra.
    Son letras forzadas: no cuentan para la estadística ni para el detector. Macaco y capuchino esperan arte (F18b).

- **Aspecto aprobado por el usuario (2026-12-09, para F18b):** los tres salen del títere por código, como el médico y el
  barrendero (sin arte de Gemini). Capataz: en camisa arremangada, sin saco, casco amarillo de obra y planilla; en su
  paseo se para junto a un mono y anota. Mayordomo: frac negro, moño, guantes blancos, paño en el brazo; camina
  estirado con una bandeja. Virrey: casaca roja con charreteras doradas, banda cruzada, tricornio con pluma y bastón;
  pasa lento y los monos por donde pasa se paran y aplauden. Aparecen solo si hay al menos uno comprado, más seguido
  cuantos más haya (capataz cada 1–2 min, virrey cada 5–10). Ideas para después: el jefe se acomoda la corbata cuando
  pasa el virrey; el mayordomo deja una banana al dormido.
- **Hecho en F18b (2026-12-09), aspecto aprobado por el usuario en la v3:**
  - `CAPATAZ`, `MAYORDOMO` y `VIRREY` en `js/titere3d.js`, chimpancés derivados de `JEFE` (sin barbita). Una escalera de
    mando, no oficios sueltos: los tres con el mismo uniforme (casaca larga y tricornio) y grados que suben con el color,
    el dorado, la pluma y la altura (`escala`: crece desde el piso). Capataz ×1,04: casaca marrón lisa, nada dorado,
    tricornio simple, botas y vara de madera; parado, vigila con la vara plantada y cada tanto golpea el piso. Mayordomo
    ×1,08: casaca azul noche con galón dorado en puños y solapa, botones dorados, chaleco claro, tricornio con borde
    dorado y bastón de puño dorado; parado, asiente. Virrey ×1,12: casaca roja con borde dorado, charreteras, banda azul
    con la medalla, chorrera, calzas claras con botas, tricornio con galón, escarapela y pluma, y bastón; parado, saluda.
    Descartadas: v1 (obra: casco y planilla; mozo: frac y bandeja) y v2 (hacienda: sombrero, faja, levita): se leían
    como personajes sueltos, por debajo del jefe.
  - Horneados con el barrendero (página «resto»): `<rango>/caminar/{frente,espalda,der}` y `<rango>/parado`. +49 KB
    (atlas ~1980 KB); los 8034 cuadros que ya había salen idénticos píxel a píxel (la sala se ve igual).
  - Paseos: eventos `capataz`, `mayordomo` y `virrey` de `js/eventos.js` (también en la botonera de prueba). Capataz: va
    hasta un mono de las filas de adelante, se para detrás y lo vigila 3,6 s (el mono sigue tecleando: no se le toca el
    ritmo). Mayordomo: por un pasillo hasta una fila del medio, asiente y vuelve. Virrey: lento (18 px/s) por el pasillo
    del medio hasta la fila 9; los monos a menos de 95 unidades del pasillo se paran y aplauden cuando llega a su fila
    (2,4–3,6 s cada uno, modificador «de pie aplaudiendo al virrey ×0», que La ley muestra); unos 40. No entran con apagón.
  - Cuándo (`js/granja_sala.js`, `PASEOS`): solo si la partida tiene alguno de ese rango; cada [a, b] ÷ (1 + log10 n):
    capataz 1–2 min (capataces de los dos tipos), mayordomo 2,5–5 min, virrey 5–10 min; con 10 de un rango, el doble de
    seguido. Comprar uno lo hace pasar ya (reemplaza al jefe de F18a).
  - Los «?» de capataz, capataz de aulladores, mayordomo y virrey muestran su títere (parado y caminando).
  - Comitiva y reacción de la sala, que crecen con el rango (hecho en F18b, pedido del usuario; gags visuales: el ritmo
    solo cambia donde la pose no deja teclear, como en todos los eventos):
    - Capataz, solo: los monos de alrededor del que vigila se hacen los apurados 2,8 s (teclean el doble de rápido en
      pantalla; modificador «haciéndose el apurado ante el capataz x1»: La ley muestra que es de mentira).
    - Mayordomo, con 2 capataces en fila detrás: la fila donde se para se endereza (pose «atento», no teclean) mientras
      asiente; ~0,05 % de las letras con un mayordomo.
    - Virrey, con 2 mayordomos y 2 guardias de a dos detrás (guardia: `GUARDIA`, casaca roja sin dorado, peto, morrión
      y alabarda; ×1,06): va hasta la fila 6 (antes 9: así se ve); toda la sala se para y aplaude cuando llega a su fila y
      sigue de pie hasta que termina de saludar. El jefe, si está libre cuando el virrey entra, sale adelante (más rápido:
      no cruza la comitiva), lo espera al costado una fila más atrás acomodándose el saco, le hace una reverencia
      (`jefe/jreverencia`) y se va cuando la comitiva salió (mientras está ahí, «jefe cerca» como siempre). Costo: la sala
      parada ~560 monos·s por paseo, ~1,2 % de las letras con un virrey (antes, solo el pasillo del medio: ~0,3 %).
    - La comitiva va por el camino del que sigue, detrás a la ida y adelante a la vuelta (no se cruzan); en la parada,
      los de cada par se miran (los guardias cruzan las alabardas). Atlas: +25 KB (2000 KB; tope de la prueba 2050).

## 11. Primera versión jugable (propuesta de fase)
- 1 chimpancé, plata por palabras ≥2 letras, comprar chimpancés y mandriles, un segundo sector con macaco + aullador,
  pausar / despedir, mejor comienzo con festejo, ley con λ e Índice Cervantes, guardado en `localStorage` y progreso
  sin conexión (calculado con la regla 4).
- Criterio de salida: el simulador con los precios de esa versión da «EN UN» en menos de 1 h, «EN UN LUGAR» en
  menos de 1 día y la línea con una mediana de ~2 semanas (D64), menos del 2 % de horas vacías, y el jugador automático compra algo al menos una vez por
  hora de juego. El usuario la juega 30 min y dice si engancha.
- Entran también los Borradores (§7.5–7.6) y la tinta, el virrey y los maravedís. Hecho antes: Borradores en el simulador (F16).

## Cobro por palabra (2026-12-11, pedido del usuario)

**Problema:** la plata entraba como un sueldo fijo (el promedio de `plataPorSeg`) aunque no saliera ninguna palabra:
«empiezo a ganar sin haber hecho ninguna palabra». La mitad de ese promedio viene de palabras de 4 o más letras que
con un mono tardan horas.

**Cambio:** los monos que teclean sentados en la sala cobran cada palabra del diccionario que de verdad sale en sus
letras (cualquier tramo, como cuenta `plataPorLetra`): 10^(largo−2) × capuchinos × imprenta, con un «+N» sobre el mono
(con la palabra si tiene 4 o más letras) y un sonido corto desde 3 letras. La economía deja de pagarles el promedio
(la tienda descuenta `esperado`). Los de afuera, los que caminan y la pestaña dormida siguen con el promedio.
Detalles y la cuenta de por qué la esperanza es exacta: `js/granja_sala.js` (Cobro por palabra).

**Medido (simulador, `tools/simular_partida.mjs`, ahora con POR_PALABRA por defecto):**
- La granja a las 24 h es idéntica con o sin el cambio (tiempo esperado de la línea: 877.000 d en los dos): la línea
  sigue en ~2 semanas (D64).
- El arranque se vuelve desparejo: con 20 maravedís de entrada la compra 10 pasaba de 5,3 a 10–11 min. Con
  `plataInicial` 20 → 60, vuelve a 5,8 min (p10–p90: 1,2–11,7). La peor espera de la primera hora queda en ~5 min
  (antes 1,2): eso es propio del cobro por palabra y no se arregla con plata inicial.
- En la sala (100 chimpancés, 5.955 letras): 144 palabras de 2 letras (esperadas 153), 6 de 3 (7), 1 de 4 (1,6).

### Jornal cada 5 minutos (2026-12-11, pedido del usuario)

Con el cobro por palabra, ver la plata bajar de a poquito por los sueldos se sentía mal. Ahora los sueldos se juntan
(`p.deuda`) y se pagan todos juntos cada `CONF.jornal` = 300 s: mismo total, otro momento. La tienda muestra «Jornal en
3:42, −14» (en rojo si hoy no alcanzaría), con su «?». El reloj de la pared de la sala (más grande: r 11 → 16) se va
pintando de rojo en los 5 minutos; al pagar tiembla, suena una campanilla y unos monos festejan (o protestan si no
alcanzó). Si no alcanza: se paga lo que hay, el resto se pierde y renuncia el que más cobra, y siguen de a uno
mientras la granja pierda plata (reemplaza la renuncia cada 10 s con plata en 0).
Medido: el jugador automático guarda lo del próximo jornal; la compra 10 pasa de 5,8 a 7,2 min y a las 24 h la granja
está igual de cerca de la línea (log10 λ −10,9 con jornal de 1 s o de 300 s).
