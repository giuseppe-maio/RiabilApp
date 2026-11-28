package it.riabilapp.recovery;

import it.riabilapp.identity.OrganizationContext;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("demo & !pilot")
@EnableScheduling
class SimulatorWorker {
    private final OrganizationContext orgs;
    private final RecoveryLifecycle life;
    SimulatorWorker(OrganizationContext orgs, RecoveryLifecycle life) {this.orgs=orgs;this.life=life;}

    @Scheduled(fixedDelay=5000,initialDelay=5000)
    @Transactional
    public void reconcile() {
        orgs.openForAgendaWrite("centro.demo");
        life.sweep(life.now(),false);
    }
}
