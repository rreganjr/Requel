/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
package com.rreganjr.requel.service.config;

import com.rreganjr.requel.service.auth.ApiTokenRepository;
import com.rreganjr.requel.service.auth.JwtAuthenticationFilter;
import com.rreganjr.requel.service.auth.JwtService;
import com.rreganjr.requel.service.auth.PasswordChangeRequiredFilter;
import com.rreganjr.requel.service.auth.UserDtoMapper;
import com.rreganjr.requel.user.UserRepository;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.ArrayList;
import java.util.List;

/**
 * Spring Security configuration for the CQRS API layer.
 * Stateless JWT-based auth, CORS for Angular dev server.
 */
@Configuration
public class ApiSecurityConfig {

    private final JwtService jwtService;
    private final ApiTokenRepository apiTokenRepository;
    private final UserRepository userRepository;
    private final UserDtoMapper userDtoMapper;

    /**
     * Additional CORS allowed origins beyond same-origin (e.g. http://localhost:4200 for the
     * Angular dev server). Empty unless something sets {@code spring.cors.allowed-origins}: the dev
     * profile's application-dev.properties does, and {@code SPRING_CORS_ALLOWED_ORIGINS} overrides
     * it. Before #293 a legacy XML placeholder configurer fed every profile's file to this field in
     * every run, so the dev origin was allowed in production and the environment variable was
     * ignored.
     */
    @Value("${spring.cors.allowed-origins:}")
    private List<String> additionalAllowedOrigins;

    public ApiSecurityConfig(JwtService jwtService, ApiTokenRepository apiTokenRepository,
            UserRepository userRepository, UserDtoMapper userDtoMapper) {
        this.jwtService = jwtService;
        this.apiTokenRepository = apiTokenRepository;
        this.userRepository = userRepository;
        this.userDtoMapper = userDtoMapper;
    }

    // @Order(4): after the OAuth chains (see AuthorizationServerConfig). This chain's matcher is
    // /api/**, which is broader than the MCP resource-server chain's /api/mcp/** and /api/gateway/**
    // (Slice 2, #390), so it must have a HIGHER order number (lower precedence) than that chain.
    // Chain layering:
    //   1 = AS endpoints, 2 = interactive login/consent, 3 = /api/mcp/** + /api/gateway/** resource
    //   server (OAuth tokens as well as PATs and login JWTs), 4 = this /api/** JWT chain,
    //   5 = Actuator endpoints (#449), last = FallbackSecurityConfig (#449).
    @Bean
    @Order(4)
    public SecurityFilterChain apiSecurityFilterChain(HttpSecurity http) throws Exception {
        http
            .securityMatcher("/api/**")
            .csrf(AbstractHttpConfigurer::disable)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/auth/login").permitAll()
                .requestMatchers("/api/dev/**").permitAll()
                // Personal access token management (#73, #85): authentication is enforced here;
                // the finer-grained ManageApiTokens permission is checked in ApiTokenController
                // (via getPermissionStrings), which resolves the live user for both JWT and PAT
                // callers and returns 403 when the permission is absent.
                .requestMatchers("/api/auth/tokens", "/api/auth/tokens/**")
                    .authenticated()
                .requestMatchers("/api/users/organizations").authenticated()
                .requestMatchers("/api/users/**").hasRole("SystemAdminUserRole")
                .requestMatchers("/api/commands/NewUser").hasRole("SystemAdminUserRole")
                // Admin-only reads (#319: the installation dictionary). Must stay ahead of the
                // /api/** catch-all below.
                .requestMatchers("/api/admin/**").hasRole("SystemAdminUserRole")
                .requestMatchers("/api/projects/**").authenticated()
                .requestMatchers("/api/**").authenticated()
            )
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
            .addFilterBefore(jwtAuthenticationFilter(), UsernamePasswordAuthenticationFilter.class)
            // #381: after authentication, before the authorization rules above.
            .addFilterBefore(new PasswordChangeRequiredFilter(), AuthorizationFilter.class)
            .anonymous(AbstractHttpConfigurer::disable);

        return http.build();
    }

    /**
     * #449: the Actuator endpoints. Before this chain nothing matched {@code /actuator/**}, so every
     * exposed endpoint answered anonymous callers. {@code health} stays anonymous (CI and the
     * container smoke test poll it; its details show only to a system admin, see
     * {@code management.endpoint.health.*}); every other endpoint, now {@code info} and
     * {@code metrics} and anything an operator exposes later, needs {@code SystemAdminUserRole},
     * authenticated by the same login JWT or personal access token as {@code /api/admin/**}.
     * <p>
     * {@code @Order(5)}: its matcher doesn't overlap the earlier chains'. No
     * {@link PasswordChangeRequiredFilter} here: a caller who must change their password holds only
     * that authority, so the role check already refuses them, and health stays reachable.
     */
    @Bean
    @Order(5)
    public SecurityFilterChain managementSecurityFilterChain(HttpSecurity http) throws Exception {
        http
            .securityMatcher(EndpointRequest.toAnyEndpoint())
            .csrf(AbstractHttpConfigurer::disable)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(EndpointRequest.to(HealthEndpoint.class)).permitAll()
                .anyRequest().hasRole("SystemAdminUserRole"))
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
            .addFilterBefore(jwtAuthenticationFilter(), UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /**
     * A new filter per chain. Deliberately not a {@code @Bean}: Spring Boot registers every
     * {@code Filter} bean with the servlet container, which would run it on every request outside
     * the security chains too.
     */
    private JwtAuthenticationFilter jwtAuthenticationFilter() {
        return new JwtAuthenticationFilter(jwtService, apiTokenRepository, userRepository, userDtoMapper);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        // In production the Angular app is served from the same origin, so no explicit
        // allowed-origins are needed. The dev profile adds http://localhost:4200 through
        // spring.cors.allowed-origins in application-dev.properties; SPRING_CORS_ALLOWED_ORIGINS
        // sets it anywhere else.
        List<String> origins = new ArrayList<>(additionalAllowedOrigins);
        if (!origins.isEmpty()) {
            config.setAllowedOrigins(origins);
        }
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }
}
