/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.rreganjr.requel.imports.ImportException;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Issue #583: the {@code <relationships>} reader. */
class RelationshipStaxImporterTest {

    private final RelationshipStaxImporter importer = new RelationshipStaxImporter();

    @Test
    void readsEachRelationshipWithItsEndsAndUseCases() {
        List<RelationshipImportXml> relationships = read("""
                <project xmlns="http://www.rreganjr.com/requel">
                  <relationships>
                    <relationship id="REL_1" from="ACT_3" to="SEL_4" key="RL-7Q2K9M" createdBy="USR_1"
                        reviewStatus="Approved">
                      <annotations><annotationRef>ANN_1</annotationRef></annotations>
                      <glossaryTerms><glossaryTermRef>TRM_1</glossaryTermRef></glossaryTerms>
                      <text>Shops using</text>
                      <technology>HTTPS</technology>
                      <useCases><useCaseRef>UC_5</useCaseRef><useCaseRef>UC_6</useCaseRef></useCases>
                    </relationship>
                    <relationship id="REL_2" from="SEL_4" to="SEL_7"/>
                  </relationships>
                </project>
                """);

        assertThat(relationships).extracting(RelationshipImportXml::getId).containsExactly("REL_1", "REL_2");
        RelationshipImportXml uses = relationships.get(0);
        assertThat(uses.getFrom()).isEqualTo("ACT_3");
        assertThat(uses.getTo()).isEqualTo("SEL_4");
        assertThat(uses.getKey()).isEqualTo("RL-7Q2K9M");
        assertThat(uses.getCreatedBy()).isEqualTo("USR_1");
        assertThat(uses.getText()).isEqualTo("Shops using");
        assertThat(uses.getTechnology()).isEqualTo("HTTPS");
        assertThat(uses.getUseCaseRefs()).containsExactly("UC_5", "UC_6");
        assertThat(uses.getAnnotationRefs()).containsExactly("ANN_1");
        assertThat(uses.getGlossaryTermRefs()).containsExactly("TRM_1");
        assertThat(uses.toReviewState()).isNotNull();
        assertThat(relationships.get(1).getUseCaseRefs()).isEmpty();
    }

    @Test
    void aFileWithoutTheSectionHasNone() {
        assertThat(read("""
                <project xmlns="http://www.rreganjr.com/requel">
                  <actors><actor id="ACT_1"><name>Clerk</name></actor></actors>
                </project>
                """)).isEmpty();
        RelationshipImportXml built = new RelationshipImportXml("REL_9", "ACT_1", "SEL_2");
        assertThat(built.getFrom()).isEqualTo("ACT_1");
        assertThat(built.getTo()).isEqualTo("SEL_2");
    }

    @Test
    void malformedXmlIsAnImportError() {
        assertThatThrownBy(() -> read("<project xmlns=\"http://www.rreganjr.com/requel\"><relationships>"))
                .isInstanceOf(ImportException.class);
    }

    private List<RelationshipImportXml> read(String xml) {
        return importer.readRelationships(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
    }
}
