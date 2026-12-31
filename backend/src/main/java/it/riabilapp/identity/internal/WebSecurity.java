package it.riabilapp.identity.internal;

import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;

@Configuration(proxyBeanMethods = false)
class WebSecurity {
    @Bean
    SecurityFilterChain security(HttpSecurity http) throws Exception {
        return http.authorizeHttpRequests(rules -> rules
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers("/", "/index.html", "/assets/**", "/api/v1/session", "/actuator/health").permitAll()
                        .requestMatchers("/api/v1/catalog").hasRole("DEMO")
                        .requestMatchers(HttpMethod.GET, "/api/v1/agenda", "/api/v1/reports/patients").hasAuthority("schedule.read")
                        .requestMatchers(HttpMethod.GET, "/api/v1/reports/patients/*").hasAuthority("daily.manage")
                        .requestMatchers(HttpMethod.POST, "/api/v1/appointments").hasAuthority("schedule.book")
                        .requestMatchers(HttpMethod.POST, "/api/v1/appointments/*/reschedule").hasAuthority("schedule.reschedule")
                        .requestMatchers(HttpMethod.POST, "/api/v1/appointments/*/cancel").hasAuthority("schedule.cancel")
                        .requestMatchers(HttpMethod.POST, "/api/v1/appointments/*/performance").hasAuthority("performance.record")
                        .requestMatchers(HttpMethod.POST, "/api/v1/payments").hasAuthority("billing.record")
                        .requestMatchers("/api/v1/admin/obligations").hasAuthority("subscriptions.manage")
                        .requestMatchers(HttpMethod.POST, "/api/v1/admin/corrections").hasAuthority("billing.correct")
                        .requestMatchers(HttpMethod.POST, "/api/v1/admin/payments").hasAuthority("billing.record")
                        .requestMatchers(HttpMethod.GET, "/api/v1/admin/report").hasAuthority("billing.report")
                        .requestMatchers("/api/v1/rules/**").hasAuthority("rules.manage")
                        .requestMatchers("/api/v1/communications", "/api/v1/communications/**").hasAuthority("communications.manage")
                        .requestMatchers(HttpMethod.POST, "/api/v1/manual-contacts/*/outcome").hasAuthority("communications.manage")
                        .requestMatchers(HttpMethod.GET, "/api/v1/groups").hasAuthority("groups.read")
                        .requestMatchers(HttpMethod.POST, "/api/v1/group-schedules", "/api/v1/group-schedules/*/materializations", "/api/v1/group-sessions/*/cancel").hasAuthority("groups.schedule")
                        .requestMatchers(HttpMethod.POST, "/api/v1/subscriptions", "/api/v1/enrollments").hasAuthority("subscriptions.manage")
                        .requestMatchers(HttpMethod.POST, "/api/v1/participations/*/attendance").hasAuthority("attendance.record")
                        .requestMatchers(HttpMethod.GET, "/api/v1/recoveries").hasAuthority("recovery.match")
                        .requestMatchers(HttpMethod.POST, "/api/v1/participations/*/personal-absence", "/api/v1/recovery-offers/*/attendance",
                                "/api/v1/prolonged-absences", "/api/v1/prolonged-absences/preview").hasAuthority("attendance.record")
                        .requestMatchers(HttpMethod.POST, "/api/v1/recovery-match-runs", "/api/v1/recovery-rights/*/availability").hasAuthority("recovery.match")
                        .requestMatchers(HttpMethod.POST, "/api/v1/recovery-offers/*/response", "/api/v1/recovery-rights/*/waiver").hasAuthority("recovery.respond")
                        .requestMatchers(HttpMethod.POST, "/api/v1/recovery-offers/*/delivery", "/api/v1/recovery-simulator/**").hasAuthority("recovery.simulate")
                        .requestMatchers("/api/v1/daily", "/api/v1/daily/**").hasAuthority("daily.manage")
                        .requestMatchers("/api/v1/participations/*/correction", "/api/v1/attendance-corrections","/api/v1/attendance-corrections/*/keep").hasAuthority("attendance.record")
                        .anyRequest().denyAll())
                .exceptionHandling(errors -> errors.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .formLogin(login -> login.loginPage("/").loginProcessingUrl("/login")
                        .defaultSuccessUrl("/", true).failureUrl("/?accesso=fallito").permitAll())
                .logout(logout -> logout.logoutSuccessUrl("/").permitAll())
                .build();
    }
}
