package it.riabilapp;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

class AgendaDemoWeekIT extends DemoHttpSupport {
    @Test
    void suggestsOnlyLocalWorkingWeeksAndRespectsExplicitDates() throws Exception {
        var today = LocalDate.now(ZoneId.of(solo.options.get("timezone").asString()));
        var monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        var preferred = today.getDayOfWeek().getValue() >= 6 ? monday.plusWeeks(1) : monday;
        var route = "/agenda?period=week&preferPopulatedWeek=true";
        assertEquals(preferred.toString(), solo.get(route).get("date").asString());

        center.book(center.booking(preferred + "T09:00",0,0,0,0)).expect(201);
        solo.book(solo.booking(preferred.plusDays(5) + "T09:00",0,0,-1,-1)).expect(201);
        var previous = preferred.minusWeeks(2);
        solo.book(solo.booking(previous.plusDays(4) + "T09:00",0,0,-1,-1)).expect(201);
        var homeWeek = solo.get(route);
        assertEquals(previous.toString(), homeWeek.get("date").asString());
        assertEquals(1, homeWeek.get("appointments").size());
        assertEquals(preferred.toString(), center.get(route).get("date").asString());
        assertEquals(0, solo.get(route + "&date=" + preferred).get("appointments").size());
    }
}
