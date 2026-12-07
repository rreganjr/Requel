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
package com.rreganjr.requel.service.domain;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.rreganjr.requel.service.api.dto.DomainDto;
import com.rreganjr.requel.service.api.dto.DomainSummaryDto;

/**
 * #514: domains, browse-only, for anyone signed in. A domain is loaded with the LoadDomain
 * command.
 */
@RestController
@RequestMapping("/api/domains")
public class DomainQueryController {

	private final DomainQueryService service;

	public DomainQueryController(DomainQueryService service) {
		this.service = service;
	}

	@GetMapping
	public List<DomainSummaryDto> listDomains() {
		return service.listDomains();
	}

	@GetMapping("/{key}")
	public DomainDto getDomain(@PathVariable String key) {
		return service.getDomain(key);
	}
}
