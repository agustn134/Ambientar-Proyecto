package com.proyecto.servicios.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Límite de tasa de ventana deslizante en memoria del proceso, parametrizable y
 * reutilizable por cualquier identidad (clave arbitraria: ID de usuario, correo
 * normalizado, etc.), no global ni por IP. Mismo patrón que FondeoDemoRateLimiter,
 * generalizado para no duplicar la lógica en cada característica que lo necesite.
 * Limitación conocida: en varias instancias cada una lleva su propio conteo.
 */
public class VentanaDeslizanteRateLimiter {
    private final int maxSolicitudes;
    private final Duration ventana;
    private final Clock clock;
    private final ConcurrentHashMap<Object, Deque<Instant>> intentos = new ConcurrentHashMap<>();

    public VentanaDeslizanteRateLimiter(int maxSolicitudes, Duration ventana) {
        this(maxSolicitudes, ventana, Clock.systemUTC());
    }

    VentanaDeslizanteRateLimiter(int maxSolicitudes, Duration ventana, Clock clock) {
        this.maxSolicitudes = maxSolicitudes;
        this.ventana = ventana;
        this.clock = clock;
    }

    /** true si la solicitud puede proceder (y queda registrada); false si excede el límite. */
    public synchronized boolean permitir(Object clave) {
        Instant ahora = clock.instant();
        if (!intentos.containsKey(clave) && intentos.size() >= 10000) {
            intentos.entrySet().removeIf(e -> e.getValue().isEmpty()
                || Duration.between(e.getValue().peekLast(), ahora).compareTo(ventana) > 0);
            if (intentos.size() >= 10000) return false;
        }
        Deque<Instant> cola = intentos.computeIfAbsent(clave, k -> new ConcurrentLinkedDeque<>());
        synchronized (cola) {
            while (!cola.isEmpty() && Duration.between(cola.peekFirst(), ahora).compareTo(ventana) > 0) {
                cola.pollFirst();
            }
            if (cola.size() >= maxSolicitudes) return false;
            cola.addLast(ahora);
            return true;
        }
    }
}
