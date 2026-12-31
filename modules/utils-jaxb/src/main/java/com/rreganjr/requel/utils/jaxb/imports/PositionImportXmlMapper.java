/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025, 2026 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.utils.jaxb.imports;

import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.imports.annotation.PositionImportDraft;
import java.util.HashSet;
import java.util.List;
import java.util.stream.Collectors;

public class PositionImportXmlMapper {

    public PositionImportDraft toDraft(PositionImportXml xml) {
        return toDraft(xml, null);
    }

    public PositionImportDraft toDraft(PositionImportXml xml, String elementName) {
        if (xml == null) {
            throw new ImportException("position XML payload is required");
        }
        List<PositionImportDraft.ArgumentDraft> argumentDrafts = xml.getArguments().stream()
                .map(arg -> new PositionImportDraft.ArgumentDraft(arg.getId(), arg.getCreatedBy(),
                        arg.getText(), arg.getSupportLevel()))
                .collect(Collectors.toList());
        String text = xml.getText();
        return PositionImportDraft.builder()
                .externalId(xml.getId())
                .createdByExternalId(xml.getCreatedBy())
                .text(text)
                .positionType(elementName)
                .proposedWord(xml.getProposedWord())
                .proposedName(xml.getProposedName())
                .expectedName(xml.getExpectedName())
                .expectedSecondName(xml.getExpectedSecondName())
                .merges(xml.getMerges().stream()
                        .map(merge -> new PositionImportDraft.MergeDraft(merge.getProposedName(),
                                merge.getExpectedName(), merge.getExpectedSecondName()))
                        .toList())
                .actorRole(xml.getActorRole())
                .actorName(xml.getActorName())
                .useCaseName(xml.getUseCaseName())
                .domainKey(xml.getDomainKey())
                .domainVersion(xml.getDomainVersion())
                .optionRef(xml.getOptionRef())
                .domainScenarioName(xml.getDomainScenarioName())
                .questionRef(xml.getQuestionRef())
                .fills(xml.getFills())
                .itemKey(xml.getItemKey())
                .argumentExternalIds(new HashSet<>())
                .arguments(argumentDrafts)
                .build();
    }
}
