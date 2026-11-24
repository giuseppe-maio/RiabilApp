package it.riabilapp;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

class ModulesTest {
    @Test
    void verifiesModuleBoundaries() {
        ApplicationModules.of(RiabilApp.class).verify();
    }
}
