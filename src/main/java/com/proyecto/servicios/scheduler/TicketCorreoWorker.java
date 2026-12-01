package com.proyecto.servicios.scheduler;

import com.proyecto.servicios.repositorys.gestopago.TicketCorreoRepository;
import com.proyecto.servicios.service.TicketCorreoService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;

@Component @Profile("!simulacion") @RequiredArgsConstructor @Slf4j
public class TicketCorreoWorker {
    private final TicketCorreoRepository repo;
    private final TicketCorreoService correo;
    @Scheduled(fixedDelayString="${gpago.mail.tickets.delay-ms:30000}",initialDelay=30000)
    public void pendientes() {
        if(!correo.configurado())return;
        for(var id:repo.pendientes()) {
            if(!repo.reclamar(id))continue;
            try {correo.enviar(repo.leer(id));repo.entregado(id);log.info("ticket.correo.entregado folio={}",id);}
            catch(Exception ex) {repo.fallido(id);log.warn("ticket.correo.pendiente folio={} tipo={}",id,ex.getClass().getSimpleName());}
        }
    }
}
