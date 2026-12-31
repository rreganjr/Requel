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

import com.rreganjr.requel.service.api.dto.DomainDraftDto;
import com.rreganjr.requel.service.api.dto.DomainDraftReviewDto;
import com.rreganjr.requel.service.api.dto.DomainDto;
import com.rreganjr.requel.service.api.dto.DomainSummaryDto;

/**
 * #514: domains, read by anyone signed in, and their drafts (#646). A domain is loaded with the LoadDomain
 * command, or published from its draft.
 */
@RestController
@RequestMapping("/api/domains")
public class DomainQueryController {

	private final DomainQueryService service;
	private final DomainDraftQueryService drafts;

	public DomainQueryController(DomainQueryService service, DomainDraftQueryService drafts) {
		this.service = service;
		this.drafts = drafts;
	}

	@GetMapping
	public List<DomainSummaryDto> listDomains() {
		return service.listDomains();
	}

	@GetMapping("/{key}")
	public DomainDto getDomain(@PathVariable String key) {
		return service.getDomain(key);
	}

	/** #646: SystemAdmin only, as the reads below. */
	@GetMapping("/{key}/draft")
	public DomainDraftDto getDraft(@PathVariable String key) {
		return drafts.draft(key);
	}

	@GetMapping("/{key}/draft/preview")
	public DomainDto previewDraft(@PathVariable String key) {
		return drafts.preview(key);
	}

	@GetMapping("/{key}/draft/review")
	public DomainDraftReviewDto reviewDraft(@PathVariable String key) {
		return drafts.review(key);
	}
}
