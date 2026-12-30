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
        // DEC-003 uses two synthetic addresses with no extra buffer.
        return from.equals(to) ? Duration.ZERO : Duration.ofMinutes(30);
    }
}
