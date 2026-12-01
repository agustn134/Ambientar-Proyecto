package com.proyecto.servicios.scheduler;

import com.proyecto.servicios.repositorys.gestopago.TicketCorreoRepository.Ticket;
import com.proyecto.servicios.repositorys.simulacion.SimulacionCorreoTicketRepository;
import com.proyecto.servicios.service.TicketCorreoService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Gemelo de TicketCorreoWorker para el entorno de simulación aislado. Reutiliza
 * TicketCorreoService sin cambios; solo cambia de dónde lee el ticket pendiente.
 * No envía nada si Mailjet no está configurado en este entorno (correo.configurado()). */
@Component @Profile("simulacion") @RequiredArgsConstructor @Slf4j
public class SimulacionCorreoTicketWorker {
    private final SimulacionCorreoTicketRepository repo;
    private final TicketCorreoService correo;
    @Scheduled(fixedDelayString="${gpago.mail.tickets.delay-ms:30000}",initialDelay=30000)
    public void pendientes() {
        if(!correo.configurado())return;
        for(var id:repo.pendientes()) {
            if(!repo.reclamar(id))continue;
            try {
                var t=repo.leer(id);
                correo.enviarSimulado(new Ticket(t.id(),t.correo(),t.producto(),t.servicio(),t.monto(),t.upc(),t.leyenda(),t.referencia(),null,t.fecha()));
                repo.entregado(id);
                log.info("simulacion.ticket.correo.entregado folio={}",id);
            } catch(Exception ex) {
                repo.fallido(id);
                log.warn("simulacion.ticket.correo.pendiente folio={} tipo={}",id,ex.getClass().getSimpleName());
            }
        }
    }
}
