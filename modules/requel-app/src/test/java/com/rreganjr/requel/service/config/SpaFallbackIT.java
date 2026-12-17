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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import com.rreganjr.AbstractIntegrationTestCase;

/**
 * #609: a client route with a dot in a segment, or deeper than {@link SpaController}'s patterns,
 * loads the app when a browser asks for the page; a missing static file is still a 404.
 */
@AutoConfigureMockMvc
public class SpaFallbackIT extends AbstractIntegrationTestCase {

    private static final String BROWSER_ACCEPT =
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

    @Autowired
    private MockMvc mockMvc;

    @Test
    void aPageWithADotInItsPathLoadsTheApp() throws Exception {
        String[][] pages = { { "/projects/{name}", "Release 2.2" }, { "/projects/{name}/goals", "Release 2.2" },
                { "/projects/{name}/goals/999999.", "Pay for site" },
                { "/projects/{name}/use-cases/1/diagrams/x/y", "v2.0" } };
        for (String[] page : pages) {
            mockMvc.perform(get(page[0], page[1]).header("Accept", BROWSER_ACCEPT))
                    .andExpect(forwardedUrl("/index.html"));
        }
    }

    @Test
    void aMissingStaticFileIsStillA404() throws Exception {
        mockMvc.perform(get("/images/nope.png").accept(MediaType.IMAGE_PNG)).andExpect(status().isNotFound());
        mockMvc.perform(get("/main-nope.js").header("Accept", "*/*")).andExpect(status().isNotFound());
        mockMvc.perform(get("/main-nope.js")).andExpect(status().isNotFound());
    }

    @Test
    void apiRoutesAreNotForwarded() throws Exception {
        mockMvc.perform(get("/api/nope.json").header("Accept", BROWSER_ACCEPT))
                .andExpect(status().is4xxClientError());
    }
}
