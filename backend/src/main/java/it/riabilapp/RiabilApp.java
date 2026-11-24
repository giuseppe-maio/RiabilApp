package it.riabilapp;

import java.util.Arrays;
import org.flywaydb.core.Flyway;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class RiabilApp {
    public static void main(String[] args) {
        if (Arrays.equals(args, new String[]{"migrate-demo"})) {
            demoMigrations(System.getenv("DB_URL"), System.getenv("DB_USER"), System.getenv("DB_PASSWORD")).migrate();
            return;
        }
        SpringApplication.run(RiabilApp.class, args);
    }

    static Flyway demoMigrations(String url, String user, String password) {
        return Flyway.configure().dataSource(url, user, password)
                .defaultSchema("riabil").createSchemas(false)
                .locations("classpath:db/migration", "classpath:db/demo")
                .cleanDisabled(true).load();
    }
}
