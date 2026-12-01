package com.proyecto.servicios.security;

import com.proyecto.servicios.exception.FondeoDemoException;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Ventana deslizante por ejecutivo autenticado (no por IP ni global): protege contra fuerza
 * bruta o automatización del fondeo sin bloquear a los demás usuarios ante tráfico de uno solo.
 * Estado en memoria del proceso; en varias instancias cada una lleva su propio conteo, lo cual
 * es una limitación conocida y documentada, aceptable para una demostración en un solo proceso.
 */
@Component
@Profile("!simulacion")
public class FondeoDemoRateLimiter {
    private static final int MAX_SOLICITUDES = 5;
    private static final Duration VENTANA = Duration.ofMinutes(1);

    private final ConcurrentHashMap<Long, Deque<Instant>> intentos = new ConcurrentHashMap<>();
    private final Clock clock;

    public FondeoDemoRateLimiter() { this(Clock.systemUTC()); }
    FondeoDemoRateLimiter(Clock clock) { this.clock = clock; }

    public void exigirDentroDeLimite(long ejecutivoUsuarioId) {
        Instant ahora = clock.instant();
        Deque<Instant> ventana = intentos.computeIfAbsent(ejecutivoUsuarioId, id -> new ConcurrentLinkedDeque<>());
        synchronized (ventana) {
            while (!ventana.isEmpty() && Duration.between(ventana.peekFirst(), ahora).compareTo(VENTANA) > 0) {
                ventana.pollFirst();
            }
            if (ventana.size() >= MAX_SOLICITUDES) {
                throw new FondeoDemoException(429, "LIMITE_SOLICITUDES_FONDEO");
            }
            ventana.addLast(ahora);
        }
    }
}
