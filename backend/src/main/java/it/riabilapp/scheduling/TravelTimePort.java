package it.riabilapp.scheduling;

import java.time.Duration;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

interface TravelTimePort {
    Duration between(String from, String to);
}

@Component
@Profile("demo & !pilot")
class DemoTravelTime implements TravelTimePort {
    @Override
    public Duration between(String from, String to) {
        // Fixture DEC-003: due indirizzi sintetici, nessun margine aggiuntivo.
        return from.equals(to) ? Duration.ZERO : Duration.ofMinutes(30);
    }
}
