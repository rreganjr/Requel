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
package com.rreganjr.requel.service.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.security.Principal;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsent;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.DefaultCsrfToken;

/** Issue #565: the OAuth consent page lists what a client asks for and what it already has. */
class OAuth2ConsentControllerTest {

    private final RegisteredClientRepository clients = mock(RegisteredClientRepository.class);
    private final OAuth2AuthorizationConsentService consents = mock(
            OAuth2AuthorizationConsentService.class);
    private final OAuth2ConsentController controller = new OAuth2ConsentController(clients,
            consents);
    private final Principal ron = () -> "ron";

    @Test
    void aNewClientIsAskedForEachScopeButOpenid() {
        RegisteredClient client = client("Claude <Desktop>");
        when(clients.findByClientId("claude")).thenReturn(client);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setAttribute(CsrfToken.class.getName(),
                new DefaultCsrfToken("X-CSRF", "_csrf", "tok\"en"));

        String page = controller.consent(ron, "claude", "openid mcp extra", "st&ate", request);

        assertThat(page).contains("<span class=\"client\">Claude &lt;Desktop&gt;</span>")
                .contains("value=\"mcp\" checked").contains("Act as you through Requel")
                .contains("value=\"extra\" checked").doesNotContain("value=\"openid\"")
                .contains("name=\"_csrf\" value=\"tok&quot;en\"")
                .contains("name=\"state\" value=\"st&amp;ate\"")
                .doesNotContain("Already approved");
    }

    @Test
    void aScopeAlreadyGrantedIsListedNotAskedAgain() {
        RegisteredClient client = client("Claude");
        when(clients.findByClientId("claude")).thenReturn(client);
        when(consents.findById(client.getId(), "ron")).thenReturn(OAuth2AuthorizationConsent
                .withId(client.getId(), "ron").scope("mcp").build());

        String page = controller.consent(ron, "claude", "mcp extra", "s",
                new MockHttpServletRequest());

        assertThat(page).contains("Already approved: <ul><li>mcp</li></ul>")
                .doesNotContain("value=\"mcp\"").contains("value=\"extra\" checked")
                .doesNotContain("name=\"_csrf\"");
    }

    @Test
    void anUnknownClientIsNamedByItsId() {
        String page = controller.consent(ron, "who<am>i", "mcp", "s",
                new MockHttpServletRequest());

        assertThat(page).contains("<span class=\"client\">who&lt;am&gt;i</span>")
                .contains("name=\"client_id\" value=\"who&lt;am&gt;i\"");
    }

    private static RegisteredClient client(String name) {
        return RegisteredClient.withId("id-" + name.hashCode()).clientId("claude").clientName(name)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri("http://localhost/cb").scopes(s -> s.addAll(Set.of("mcp"))).build();
    }
}
