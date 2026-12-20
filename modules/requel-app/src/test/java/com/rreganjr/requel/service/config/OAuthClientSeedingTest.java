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

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.boot.ApplicationRunner;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;

/**
 * Issue #565: which OAuth clients the authorization server seeds at startup, each by its own
 * switch, and only once. These decide who can get a token without registering.
 */
class OAuthClientSeedingTest {

    /** Clients by client id, as the JDBC repository keeps them. */
    private static final class Clients implements RegisteredClientRepository {
        final Map<String, RegisteredClient> byClientId = new LinkedHashMap<>();
        int saves;

        @Override
        public void save(RegisteredClient client) {
            saves++;
            byClientId.put(client.getClientId(), client);
        }

        @Override
        public RegisteredClient findById(String id) {
            return byClientId.values().stream().filter(c -> c.getId().equals(id)).findFirst().orElse(null);
        }

        @Override
        public RegisteredClient findByClientId(String clientId) {
            return byClientId.get(clientId);
        }
    }

    private final Clients clients = new Clients();
    private final PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();

    private static AuthorizationServerConfig config(String... properties) {
        MockEnvironment environment = new MockEnvironment();
        for (int i = 0; i < properties.length; i += 2) {
            environment.setProperty(properties[i], properties[i + 1]);
        }
        AuthorizationServerConfig config = new AuthorizationServerConfig(environment);
        config.logResolvedOAuthConfig();
        return config;
    }

    private void runTwice(ApplicationRunner runner) throws Exception {
        runner.run(null);
        runner.run(null);
    }

    @Test
    void byDefaultNoClientIsSeeded() throws Exception {
        AuthorizationServerConfig config = config();
        runTwice(config.seedOAuthDevClient(clients));
        runTwice(config.seedOAuthCliClient(clients));
        runTwice(config.seedDcrRegistrarClient(clients, encoder));
        assertThat(clients.byClientId).isEmpty();
    }

    @Test
    void theDevClientIsALoopbackPkceClientSeededOnce() throws Exception {
        runTwice(config("requel.oauth.seed-dev-client", "true").seedOAuthDevClient(clients));

        RegisteredClient dev = clients.findByClientId("requel-dev-client");
        assertThat(clients.saves).isEqualTo(1);
        assertThat(dev.getClientAuthenticationMethods()).containsExactly(ClientAuthenticationMethod.NONE);
        assertThat(dev.getRedirectUris()).allMatch(AuthorizationServerConfig::isLoopbackRedirectUri);
        assertThat(dev.getClientSettings().isRequireProofKey()).isTrue();
        assertThat(dev.getClientSettings().isRequireAuthorizationConsent()).isTrue();
        assertThat(dev.getScopes()).containsExactly("mcp");
    }

    @Test
    void theCliClientIsSeededOnceWhenSwitchedOn() throws Exception {
        runTwice(config("requel.oauth.seed-cli-client", "true").seedOAuthCliClient(clients));
        assertThat(clients.saves).isEqualTo(1);
        assertThat(clients.findByClientId(AuthorizationServerConfig.CLI_CLIENT_ID)).isNotNull();
    }

    @Test
    void theRegistrarNeedsDcrOnAndASecretAndKeepsOnlyItsHash() throws Exception {
        runTwice(config("requel.oauth.dcr.enabled", "true").seedDcrRegistrarClient(clients, encoder));
        assertThat(clients.byClientId).as("no secret, no registrar").isEmpty();

        runTwice(config("requel.oauth.dcr.enabled", "true", "requel.oauth.dcr.registrar-client-id",
                "registrar", "requel.oauth.dcr.registrar-client-secret", "s3cret")
                .seedDcrRegistrarClient(clients, encoder));

        RegisteredClient registrar = clients.findByClientId("registrar");
        assertThat(clients.saves).isEqualTo(1);
        assertThat(registrar.getAuthorizationGrantTypes()).containsExactly(AuthorizationGrantType.CLIENT_CREDENTIALS);
        assertThat(registrar.getScopes()).containsExactlyInAnyOrder("client.create", "client.read");
        assertThat(registrar.getClientSecret()).isNotEqualTo("s3cret");
        assertThat(encoder.matches("s3cret", registrar.getClientSecret())).isTrue();
    }

    @Test
    void aRedirectUriIsLoopbackOnlyForALoopbackHost() {
        assertThat(AuthorizationServerConfig.isLoopbackRedirectUri("http://[::1]:9000/cb")).isTrue();
        assertThat(AuthorizationServerConfig.isLoopbackRedirectUri("http://LOCALHOST/cb")).isTrue();
        assertThat(AuthorizationServerConfig.isLoopbackRedirectUri("http://127.0.0.2/cb")).isFalse();
        assertThat(AuthorizationServerConfig.isLoopbackRedirectUri("urn:ietf:wg:oauth:2.0:oob")).isFalse();
        assertThat(AuthorizationServerConfig.isLoopbackRedirectUri("http://exa mple.com/")).isFalse();
    }

    @Test
    void aRegisteredClientWithNoNameIsNamedMcpClient() {
        RegisteredClient client = AuthorizationServerConfig.buildLoopbackMcpClient(null,
                java.util.List.of("http://127.0.0.1:7000/cb"));
        assertThat(client.getClientName()).isEqualTo("mcp-client");
    }
}
