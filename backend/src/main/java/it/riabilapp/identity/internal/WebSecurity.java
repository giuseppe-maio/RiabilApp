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
                        .requestMatchers(HttpMethod.GET, "/api/v1/agenda").hasAuthority("schedule.read")
                        .requestMatchers(HttpMethod.POST, "/api/v1/appointments").hasAuthority("schedule.book")
                        .requestMatchers(HttpMethod.POST, "/api/v1/appointments/*/reschedule").hasAuthority("schedule.reschedule")
                        .requestMatchers(HttpMethod.POST, "/api/v1/appointments/*/cancel").hasAuthority("schedule.cancel")
                        .anyRequest().denyAll())
                .exceptionHandling(errors -> errors.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .formLogin(login -> login.loginPage("/").loginProcessingUrl("/login")
                        .defaultSuccessUrl("/", true).failureUrl("/?accesso=fallito").permitAll())
                .logout(logout -> logout.logoutSuccessUrl("/").permitAll())
                .build();
    }
}
