# FAQ — Preguntas frecuentes

Texto de referencia en lenguaje de usuario. La página "Preguntas frecuentes"
de la app se arma desde `src/lib/i18n/dictionaries.ts` (`faq.items`, en español
e inglés): si cambia una respuesta, actualizar los dos lugares.

### ¿Qué es Safexy?  *(agregado por feedback de usuaria, issue #7)*

Safexy es una garantía de alquiler digital: en vez de entregar un depósito en
efectivo o un seguro, bloqueás el dinero en una cuenta digital protegida y solo
se libera cuando garante y locador acuerdan cómo repartirlo. El nombre juega con
"safe" (seguro): tu depósito queda seguro hasta que se aclara todo.

### ¿Qué es USDC?

USDC es un dólar digital emitido por Circle: está respaldado 1 a 1 con dólares y
su valor ronda siempre 1 USDC = 1 USD. En Safexy los montos se expresan en USDC;
se depositan y se retiran como dólares o pesos según la cotización del momento.

### ¿Cómo se calcula el monto en USDC?

1 USDC equivale a 1 dólar: si el depósito pedido es de 400 USD, se bloquean 400
USDC. La conversión a pesos se hace al depositar o retirar, según la cotización
de ese día.

### ¿Qué es una garantía en SAFEXY?

Es dinero que ponés a favor de otra persona como respaldo de un alquiler. Queda
protegido: ni vos ni la otra persona pueden sacarlo por su cuenta.

### ¿Quién puede quedarse con el dinero?

Nadie por su cuenta. El dinero sólo se mueve cuando las dos partes están de
acuerdo en cómo repartirlo, o cuando el locador decide devolvértelo.

### ¿Qué es el alias?

Tu nombre corto y público, tipo `@juan.perez`. Sirve para que te envíen una
garantía sin pasarte datos bancarios ni direcciones raras. Lo podés cambiar
cuando quieras: tus garantías no se rompen.

### ¿Qué pasa si el locador no acepta la garantía?

Queda pendiente. Si pasa más de un mes desde el inicio del período sin
respuesta, se cancela sola y tu dinero vuelve a estar disponible.

### ¿Puedo cancelar una garantía que ya fue aceptada?

Si todavía no depositaste, sí. Una vez depositada, no de forma unilateral: podés
pedir la devolución y el locador tiene que aprobarla. Si la rechaza, tiene que
decirte por qué.

### ¿Puedo recuperar sólo una parte?

Sí, podés pedir una devolución parcial. El resto sigue protegido.

### ¿Qué pasa cuando termina el período?

La garantía pasa a "Vencida". Desde ahí pueden devolverla o extenderla por un
período nuevo.

### ¿Cuánto cuesta?

Cobramos 0,5 % del monto que se te devuelve, en el momento de la devolución.
Sobre 1000 USDC devueltos son 5 USDC: recibís 995. Sobre lo que recibe el
locador no se cobra nada.

### ¿Dónde está mi dinero mientras tanto?

Bloqueado en un contrato automático que nadie puede modificar a mano, ni
nosotros. Si querés ver la operación exacta, en cada movimiento hay un "Detalle
técnico" con el comprobante.

### ¿Necesito saber de cripto?

No. Sólo necesitás tu cuenta, tu alias y tu saldo.

### ¿Y si tenemos un conflicto?

SAFEXY no decide quién tiene razón. Sólo ejecuta lo que ustedes dos acuerden; si
no hay acuerdo, el dinero sigue protegido.
