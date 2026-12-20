<?xml version="1.0" encoding="UTF-8"?>
<!--
  Issue #512: render a Requel project as one ReqIF 1.2 file, the OMG format DOORS, Polarion and
  codebeamer import. The format contract is doc/guides/emit-reqif-format.md.

  - Each goal, story, actor, use case, scenario, step and glossary term is a SPEC-OBJECT whose
    IDENTIFIER is its #542 key, so a re-imported export updates the target tool's objects instead
    of duplicating them. Every other identifier is a fixed name or is built from keys.
  - Every object has the ReqIF Implementation Guide attributes ReqIF.ForeignID (the key),
    ReqIF.Name and ReqIF.Text (XHTML), which target tools map without a mapping step. Reviewable
    entities add Tags, Status (#501), Approved by and Approved at; a scenario adds Scenario type.
  - The model's links are SPEC-RELATIONS, one relation type per kind, declared only when used.
  - One SPECIFICATION holds the tree: Goals, Actors, Stories, Use Cases (each with the scenarios
    it uses and their steps, sub-scenarios nested), Other scenarios and Glossary.

  LAST-CHANGE and the header's CREATION-TIME are the run time ($generatedAt, set by Requel), so a
  re-import always updates. Otherwise the output is byte-identical for an unchanged project, like
  the other generators (#275): lists sorted by the numeric part of the id, names through
  normalize-space, and every IDREF resolved through "require".

  An export from before 2.2 has no keys, and stops the transform.
-->
<xsl:stylesheet version="1.0" xmlns:rp="http://www.rreganjr.com/requel"
	xmlns="http://www.omg.org/spec/ReqIF/20110401/reqif.xsd" xmlns:xhtml="http://www.w3.org/1999/xhtml"
	xmlns:xsl="http://www.w3.org/1999/XSL/Transform" exclude-result-prefixes="rp">

	<xsl:output method="xml" encoding="UTF-8" indent="yes" media-type="application/reqif+xml" />

	<!-- The project version (#275 content fingerprint), passed in by the run path. -->
	<xsl:param name="projectVersion" select="''" />
	<!-- #512: when the run started, ISO-8601 UTC, passed in by the run path. -->
	<xsl:param name="generatedAt" select="''" />

	<xsl:variable name="now">
		<xsl:choose>
			<xsl:when test="string-length($generatedAt) > 0"><xsl:value-of select="$generatedAt" /></xsl:when>
			<xsl:otherwise>1970-01-01T00:00:00Z</xsl:otherwise>
		</xsl:choose>
	</xsl:variable>
	<xsl:variable name="nl" select="'&#10;'" />

	<xsl:key name="by-id" match="*[@id]" use="@id" />
	<xsl:key name="tags-of" match="rp:tags/rp:tagAssignment" use="@entityRef" />
	<!-- Scenarios a use case uses, and scenarios used as a step: the rest are "other scenarios". -->
	<xsl:key name="used-scenario" match="rp:usecase/rp:scenarioRef | rp:usecase/rp:additionalScenarios/rp:scenarioRef
			| rp:scenario/rp:steps/rp:stepRef" use="string(.)" />

	<xsl:variable name="goals" select="/rp:project/rp:goals/rp:goal" />
	<xsl:variable name="stories" select="/rp:project/rp:stories/rp:story" />
	<xsl:variable name="actors" select="/rp:project/rp:actors/rp:actor" />
	<xsl:variable name="usecases" select="/rp:project/rp:usecases/rp:usecase" />
	<xsl:variable name="scenarios" select="/rp:project/rp:scenarios/rp:scenario" />
	<xsl:variable name="steps" select="/rp:project/rp:scenarios/rp:step" />
	<xsl:variable name="terms" select="/rp:project/rp:glossary/rp:term" />
	<xsl:variable name="others" select="$scenarios[not(key('used-scenario', @id))]" />

	<xsl:template match="/rp:project">
		<xsl:for-each select="$goals | $stories | $actors | $usecases | $scenarios | $steps | $terms">
			<xsl:if test="string-length(@key) = 0">
				<xsl:message terminate="yes">
					<xsl:text>ReqIF needs the keys Requel 2.2 gives every requirement; </xsl:text>
					<xsl:value-of select="@id" />
					<xsl:text> has none. Export the project from Requel 2.2 or later.</xsl:text>
				</xsl:message>
			</xsl:if>
		</xsl:for-each>
		<REQ-IF>
			<THE-HEADER>
				<REQ-IF-HEADER IDENTIFIER="RQ-HEADER">
					<COMMENT>
						<xsl:text>Requel project version: </xsl:text>
						<xsl:choose>
							<xsl:when test="string-length($projectVersion) > 0"><xsl:value-of select="$projectVersion" /></xsl:when>
							<xsl:otherwise>unknown</xsl:otherwise>
						</xsl:choose>
					</COMMENT>
					<CREATION-TIME><xsl:value-of select="$now" /></CREATION-TIME>
					<REQ-IF-TOOL-ID>Requel</REQ-IF-TOOL-ID>
					<REQ-IF-VERSION>1.0</REQ-IF-VERSION>
					<SOURCE-TOOL-ID>Requel</SOURCE-TOOL-ID>
					<TITLE><xsl:value-of select="normalize-space(rp:name)" /></TITLE>
				</REQ-IF-HEADER>
			</THE-HEADER>
			<CORE-CONTENT>
				<REQ-IF-CONTENT>
					<xsl:call-template name="datatypes" />
					<xsl:call-template name="spec-types" />
					<SPEC-OBJECTS>
						<xsl:call-template name="chapters" />
						<xsl:for-each select="$goals">
							<xsl:sort select="substring-after(@id, '_')" data-type="number" />
							<xsl:call-template name="object"><xsl:with-param name="type" select="'GOAL'" /></xsl:call-template>
						</xsl:for-each>
						<xsl:for-each select="$actors">
							<xsl:sort select="substring-after(@id, '_')" data-type="number" />
							<xsl:call-template name="object"><xsl:with-param name="type" select="'ACTOR'" /></xsl:call-template>
						</xsl:for-each>
						<xsl:for-each select="$stories">
							<xsl:sort select="substring-after(@id, '_')" data-type="number" />
							<xsl:call-template name="object"><xsl:with-param name="type" select="'STORY'" /></xsl:call-template>
						</xsl:for-each>
						<xsl:for-each select="$usecases">
							<xsl:sort select="substring-after(@id, '_')" data-type="number" />
							<xsl:call-template name="object"><xsl:with-param name="type" select="'USECASE'" /></xsl:call-template>
						</xsl:for-each>
						<xsl:for-each select="$scenarios">
							<xsl:sort select="substring-after(@id, '_')" data-type="number" />
							<xsl:call-template name="object"><xsl:with-param name="type" select="'SCENARIO'" /></xsl:call-template>
						</xsl:for-each>
						<xsl:for-each select="$steps">
							<xsl:sort select="substring-after(@id, '_')" data-type="number" />
							<xsl:call-template name="object"><xsl:with-param name="type" select="'STEP'" /></xsl:call-template>
						</xsl:for-each>
						<xsl:for-each select="$terms">
							<xsl:sort select="substring-after(@id, '_')" data-type="number" />
							<xsl:call-template name="object"><xsl:with-param name="type" select="'TERM'" /></xsl:call-template>
						</xsl:for-each>
					</SPEC-OBJECTS>
					<xsl:call-template name="relations" />
					<xsl:call-template name="specification" />
				</REQ-IF-CONTENT>
			</CORE-CONTENT>
		</REQ-IF>
	</xsl:template>

	<!-- ===== datatypes and types ===================================================== -->

	<xsl:template name="datatypes">
		<DATATYPES>
			<DATATYPE-DEFINITION-DATE IDENTIFIER="RQ-DT-DATE" LAST-CHANGE="{$now}" LONG-NAME="Date" />
			<DATATYPE-DEFINITION-ENUMERATION IDENTIFIER="RQ-DT-SCENARIO-TYPE" LAST-CHANGE="{$now}" LONG-NAME="Scenario type">
				<SPECIFIED-VALUES>
					<xsl:call-template name="enum-value"><xsl:with-param name="id" select="'RQ-EV-SCENARIO-PRECONDITION'" /><xsl:with-param name="name" select="'Precondition'" /><xsl:with-param name="key" select="0" /></xsl:call-template>
					<xsl:call-template name="enum-value"><xsl:with-param name="id" select="'RQ-EV-SCENARIO-PRIMARY'" /><xsl:with-param name="name" select="'Primary'" /><xsl:with-param name="key" select="1" /></xsl:call-template>
					<xsl:call-template name="enum-value"><xsl:with-param name="id" select="'RQ-EV-SCENARIO-OPTIONAL'" /><xsl:with-param name="name" select="'Optional'" /><xsl:with-param name="key" select="2" /></xsl:call-template>
					<xsl:call-template name="enum-value"><xsl:with-param name="id" select="'RQ-EV-SCENARIO-ALTERNATIVE'" /><xsl:with-param name="name" select="'Alternative'" /><xsl:with-param name="key" select="3" /></xsl:call-template>
					<xsl:call-template name="enum-value"><xsl:with-param name="id" select="'RQ-EV-SCENARIO-EXCEPTION'" /><xsl:with-param name="name" select="'Exception'" /><xsl:with-param name="key" select="4" /></xsl:call-template>
				</SPECIFIED-VALUES>
			</DATATYPE-DEFINITION-ENUMERATION>
			<DATATYPE-DEFINITION-ENUMERATION IDENTIFIER="RQ-DT-STATUS" LAST-CHANGE="{$now}" LONG-NAME="Review status">
				<SPECIFIED-VALUES>
					<xsl:call-template name="enum-value"><xsl:with-param name="id" select="'RQ-EV-STATUS-DRAFT'" /><xsl:with-param name="name" select="'Draft'" /><xsl:with-param name="key" select="0" /></xsl:call-template>
					<xsl:call-template name="enum-value"><xsl:with-param name="id" select="'RQ-EV-STATUS-INREVIEW'" /><xsl:with-param name="name" select="'In review'" /><xsl:with-param name="key" select="1" /></xsl:call-template>
					<xsl:call-template name="enum-value"><xsl:with-param name="id" select="'RQ-EV-STATUS-APPROVED'" /><xsl:with-param name="name" select="'Approved'" /><xsl:with-param name="key" select="2" /></xsl:call-template>
				</SPECIFIED-VALUES>
			</DATATYPE-DEFINITION-ENUMERATION>
			<DATATYPE-DEFINITION-STRING IDENTIFIER="RQ-DT-STRING" LAST-CHANGE="{$now}" LONG-NAME="String" MAX-LENGTH="65535" />
			<DATATYPE-DEFINITION-XHTML IDENTIFIER="RQ-DT-XHTML" LAST-CHANGE="{$now}" LONG-NAME="Formatted text" />
		</DATATYPES>
	</xsl:template>

	<xsl:template name="enum-value">
		<xsl:param name="id" />
		<xsl:param name="name" />
		<xsl:param name="key" />
		<!-- OTHER-CONTENT repeats the name: some readers (ReqIFSharp and its viewer) show an
		     enumeration value by OTHER-CONTENT rather than LONG-NAME, and show nothing when it is
		     empty. -->
		<ENUM-VALUE IDENTIFIER="{$id}" LAST-CHANGE="{$now}" LONG-NAME="{$name}">
			<PROPERTIES><EMBEDDED-VALUE KEY="{$key}" OTHER-CONTENT="{$name}" /></PROPERTIES>
		</ENUM-VALUE>
	</xsl:template>

	<xsl:template name="spec-types">
		<SPEC-TYPES>
			<SPEC-OBJECT-TYPE IDENTIFIER="RQ-T-CHAPTER" LAST-CHANGE="{$now}" LONG-NAME="Chapter">
				<SPEC-ATTRIBUTES>
					<ATTRIBUTE-DEFINITION-STRING IDENTIFIER="RQ-A-CHAPTER-CHAPTERNAME" LAST-CHANGE="{$now}" LONG-NAME="ReqIF.ChapterName">
						<TYPE><DATATYPE-DEFINITION-STRING-REF>RQ-DT-STRING</DATATYPE-DEFINITION-STRING-REF></TYPE>
					</ATTRIBUTE-DEFINITION-STRING>
				</SPEC-ATTRIBUTES>
			</SPEC-OBJECT-TYPE>
			<xsl:call-template name="object-type"><xsl:with-param name="type" select="'GOAL'" /><xsl:with-param name="name" select="'Goal'" /></xsl:call-template>
			<xsl:call-template name="object-type"><xsl:with-param name="type" select="'ACTOR'" /><xsl:with-param name="name" select="'Actor'" /></xsl:call-template>
			<xsl:call-template name="object-type"><xsl:with-param name="type" select="'STORY'" /><xsl:with-param name="name" select="'Story'" /></xsl:call-template>
			<xsl:call-template name="object-type"><xsl:with-param name="type" select="'USECASE'" /><xsl:with-param name="name" select="'Use case'" /></xsl:call-template>
			<xsl:call-template name="object-type"><xsl:with-param name="type" select="'SCENARIO'" /><xsl:with-param name="name" select="'Scenario'" /></xsl:call-template>
			<xsl:call-template name="object-type"><xsl:with-param name="type" select="'STEP'" /><xsl:with-param name="name" select="'Step'" /></xsl:call-template>
			<xsl:call-template name="object-type"><xsl:with-param name="type" select="'TERM'" /><xsl:with-param name="name" select="'Glossary term'" /></xsl:call-template>
			<xsl:call-template name="relation-types" />
			<SPECIFICATION-TYPE IDENTIFIER="RQ-T-SPECIFICATION" LAST-CHANGE="{$now}" LONG-NAME="Requel project" />
		</SPEC-TYPES>
	</xsl:template>

	<!-- A spec object type: the three standard attributes, then the review ones (not on a step),
	     then the scenario type (only on a scenario). -->
	<xsl:template name="object-type">
		<xsl:param name="type" />
		<xsl:param name="name" />
		<SPEC-OBJECT-TYPE IDENTIFIER="RQ-T-{$type}" LAST-CHANGE="{$now}" LONG-NAME="{$name}">
			<SPEC-ATTRIBUTES>
				<xsl:call-template name="string-def"><xsl:with-param name="id" select="concat('RQ-A-', $type, '-FOREIGNID')" /><xsl:with-param name="name" select="'ReqIF.ForeignID'" /></xsl:call-template>
				<xsl:call-template name="string-def"><xsl:with-param name="id" select="concat('RQ-A-', $type, '-NAME')" /><xsl:with-param name="name" select="'ReqIF.Name'" /></xsl:call-template>
				<ATTRIBUTE-DEFINITION-XHTML IDENTIFIER="RQ-A-{$type}-TEXT" LAST-CHANGE="{$now}" LONG-NAME="ReqIF.Text">
					<TYPE><DATATYPE-DEFINITION-XHTML-REF>RQ-DT-XHTML</DATATYPE-DEFINITION-XHTML-REF></TYPE>
				</ATTRIBUTE-DEFINITION-XHTML>
				<xsl:if test="$type != 'STEP'">
					<xsl:call-template name="string-def"><xsl:with-param name="id" select="concat('RQ-A-', $type, '-TAGS')" /><xsl:with-param name="name" select="'Tags'" /></xsl:call-template>
					<ATTRIBUTE-DEFINITION-ENUMERATION IDENTIFIER="RQ-A-{$type}-STATUS" LAST-CHANGE="{$now}" LONG-NAME="Status" MULTI-VALUED="false">
						<TYPE><DATATYPE-DEFINITION-ENUMERATION-REF>RQ-DT-STATUS</DATATYPE-DEFINITION-ENUMERATION-REF></TYPE>
					</ATTRIBUTE-DEFINITION-ENUMERATION>
					<xsl:call-template name="string-def"><xsl:with-param name="id" select="concat('RQ-A-', $type, '-APPROVEDBY')" /><xsl:with-param name="name" select="'Approved by'" /></xsl:call-template>
					<ATTRIBUTE-DEFINITION-DATE IDENTIFIER="RQ-A-{$type}-APPROVEDAT" LAST-CHANGE="{$now}" LONG-NAME="Approved at">
						<TYPE><DATATYPE-DEFINITION-DATE-REF>RQ-DT-DATE</DATATYPE-DEFINITION-DATE-REF></TYPE>
					</ATTRIBUTE-DEFINITION-DATE>
				</xsl:if>
				<xsl:if test="$type = 'SCENARIO'">
					<ATTRIBUTE-DEFINITION-ENUMERATION IDENTIFIER="RQ-A-SCENARIO-TYPE" LAST-CHANGE="{$now}" LONG-NAME="Scenario type" MULTI-VALUED="false">
						<TYPE><DATATYPE-DEFINITION-ENUMERATION-REF>RQ-DT-SCENARIO-TYPE</DATATYPE-DEFINITION-ENUMERATION-REF></TYPE>
					</ATTRIBUTE-DEFINITION-ENUMERATION>
				</xsl:if>
			</SPEC-ATTRIBUTES>
		</SPEC-OBJECT-TYPE>
	</xsl:template>

	<xsl:template name="string-def">
		<xsl:param name="id" />
		<xsl:param name="name" />
		<ATTRIBUTE-DEFINITION-STRING IDENTIFIER="{$id}" LAST-CHANGE="{$now}" LONG-NAME="{$name}">
			<TYPE><DATATYPE-DEFINITION-STRING-REF>RQ-DT-STRING</DATATYPE-DEFINITION-STRING-REF></TYPE>
		</ATTRIBUTE-DEFINITION-STRING>
	</xsl:template>

	<!-- A relation type for each kind the project has a relation of. -->
	<xsl:template name="relation-types">
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'SUPPORTS'" /><xsl:with-param name="name" select="'Supports'" /><xsl:with-param name="used" select="$goals/rp:goalRelations/rp:goalRelation[@relationType = 'Supports']" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'CONFLICTS'" /><xsl:with-param name="name" select="'Conflicts'" /><xsl:with-param name="used" select="$goals/rp:goalRelations/rp:goalRelation[@relationType = 'Conflicts']" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'REFINES'" /><xsl:with-param name="name" select="'Refines'" /><xsl:with-param name="used" select="$goals/rp:goalRelations/rp:goalRelation[@relationType = 'Refines']" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'DUPLICATES'" /><xsl:with-param name="name" select="'Duplicates'" /><xsl:with-param name="used" select="$goals/rp:goalRelations/rp:goalRelation[@relationType = 'Duplicates']" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'DEPENDS-ON'" /><xsl:with-param name="name" select="'Depends on'" /><xsl:with-param name="used" select="$goals/rp:goalRelations/rp:goalRelation[@relationType = 'DependsOn']" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'OBSTRUCTS'" /><xsl:with-param name="name" select="'Obstructs'" /><xsl:with-param name="used" select="$goals/rp:goalRelations/rp:goalRelation[@relationType = 'Obstructs']" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'MEASURES'" /><xsl:with-param name="name" select="'Measures'" /><xsl:with-param name="used" select="$goals/rp:goalRelations/rp:goalRelation[@relationType = 'Measures']" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'ACTOR-GOAL'" /><xsl:with-param name="name" select="'Actor has goal'" /><xsl:with-param name="used" select="$actors/rp:goals/rp:goalRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'STORY-GOAL'" /><xsl:with-param name="name" select="'Story realizes goal'" /><xsl:with-param name="used" select="$stories/rp:goals/rp:goalRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'STORY-PRIMARY-ACTOR'" /><xsl:with-param name="name" select="'Story primary actor'" /><xsl:with-param name="used" select="$stories/rp:primaryActorRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'STORY-ACTOR'" /><xsl:with-param name="name" select="'Story actor'" /><xsl:with-param name="used" select="$stories/rp:actors/rp:actorRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'USECASE-GOAL'" /><xsl:with-param name="name" select="'Use case realizes goal'" /><xsl:with-param name="used" select="$usecases/rp:goals/rp:goalRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'USECASE-PRIMARY-ACTOR'" /><xsl:with-param name="name" select="'Use case primary actor'" /><xsl:with-param name="used" select="$usecases/rp:primaryActorRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'USECASE-ACTOR'" /><xsl:with-param name="name" select="'Use case actor'" /><xsl:with-param name="used" select="$usecases/rp:actors/rp:actorRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'USECASE-STORY'" /><xsl:with-param name="name" select="'Use case elaborates story'" /><xsl:with-param name="used" select="$usecases/rp:stories/rp:storyRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'USECASE-SCENARIO'" /><xsl:with-param name="name" select="'Use case scenario'" /><xsl:with-param name="used" select="$usecases/rp:scenarioRef | $usecases/rp:additionalScenarios/rp:scenarioRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'SCENARIO-STEP'" /><xsl:with-param name="name" select="'Scenario step'" /><xsl:with-param name="used" select="$scenarios/rp:steps/rp:stepRef" /></xsl:call-template>
		<xsl:call-template name="relation-type"><xsl:with-param name="kind" select="'TERM-CANONICAL'" /><xsl:with-param name="name" select="'Term is a synonym of'" /><xsl:with-param name="used" select="$terms/@canonicalTerm" /></xsl:call-template>
	</xsl:template>

	<xsl:template name="relation-type">
		<xsl:param name="kind" />
		<xsl:param name="name" />
		<xsl:param name="used" />
		<xsl:if test="$used">
			<SPEC-RELATION-TYPE IDENTIFIER="RQ-RT-{$kind}" LAST-CHANGE="{$now}" LONG-NAME="{$name}" />
		</xsl:if>
	</xsl:template>

	<!-- ===== spec objects ============================================================ -->

	<xsl:template name="chapters">
		<xsl:call-template name="chapter"><xsl:with-param name="id" select="'RQ-CH-GOALS'" /><xsl:with-param name="name" select="'Goals'" /></xsl:call-template>
		<xsl:call-template name="chapter"><xsl:with-param name="id" select="'RQ-CH-ACTORS'" /><xsl:with-param name="name" select="'Actors'" /></xsl:call-template>
		<xsl:call-template name="chapter"><xsl:with-param name="id" select="'RQ-CH-STORIES'" /><xsl:with-param name="name" select="'Stories'" /></xsl:call-template>
		<xsl:call-template name="chapter"><xsl:with-param name="id" select="'RQ-CH-USECASES'" /><xsl:with-param name="name" select="'Use Cases'" /></xsl:call-template>
		<xsl:if test="$others">
			<xsl:call-template name="chapter"><xsl:with-param name="id" select="'RQ-CH-OTHER-SCENARIOS'" /><xsl:with-param name="name" select="'Other scenarios'" /></xsl:call-template>
		</xsl:if>
		<xsl:call-template name="chapter"><xsl:with-param name="id" select="'RQ-CH-GLOSSARY'" /><xsl:with-param name="name" select="'Glossary'" /></xsl:call-template>
	</xsl:template>

	<xsl:template name="chapter">
		<xsl:param name="id" />
		<xsl:param name="name" />
		<SPEC-OBJECT IDENTIFIER="{$id}" LAST-CHANGE="{$now}" LONG-NAME="{$name}">
			<VALUES>
				<ATTRIBUTE-VALUE-STRING THE-VALUE="{$name}">
					<DEFINITION><ATTRIBUTE-DEFINITION-STRING-REF>RQ-A-CHAPTER-CHAPTERNAME</ATTRIBUTE-DEFINITION-STRING-REF></DEFINITION>
				</ATTRIBUTE-VALUE-STRING>
			</VALUES>
			<TYPE><SPEC-OBJECT-TYPE-REF>RQ-T-CHAPTER</SPEC-OBJECT-TYPE-REF></TYPE>
		</SPEC-OBJECT>
	</xsl:template>

	<!-- One goal, story, actor, use case, scenario, step or term, as its spec object. -->
	<xsl:template name="object">
		<xsl:param name="type" />
		<xsl:variable name="name">
			<xsl:choose>
				<xsl:when test="$type = 'STEP' or $type = 'SCENARIO'">
					<xsl:call-template name="reads-as"><xsl:with-param name="entity" select="." /></xsl:call-template>
				</xsl:when>
				<xsl:otherwise><xsl:value-of select="normalize-space(rp:name)" /></xsl:otherwise>
			</xsl:choose>
		</xsl:variable>
		<SPEC-OBJECT IDENTIFIER="{@key}" LAST-CHANGE="{$now}" LONG-NAME="{$name}">
			<VALUES>
				<xsl:call-template name="string-value"><xsl:with-param name="def" select="concat('RQ-A-', $type, '-FOREIGNID')" /><xsl:with-param name="value" select="string(@key)" /></xsl:call-template>
				<xsl:call-template name="string-value"><xsl:with-param name="def" select="concat('RQ-A-', $type, '-NAME')" /><xsl:with-param name="value" select="string($name)" /></xsl:call-template>
				<xsl:if test="string-length(normalize-space(rp:text)) > 0">
					<ATTRIBUTE-VALUE-XHTML>
						<DEFINITION><ATTRIBUTE-DEFINITION-XHTML-REF>RQ-A-<xsl:value-of select="$type" />-TEXT</ATTRIBUTE-DEFINITION-XHTML-REF></DEFINITION>
						<THE-VALUE><xhtml:div><xsl:call-template name="paragraphs"><xsl:with-param name="text" select="translate(rp:text, '&#13;', '')" /></xsl:call-template></xhtml:div></THE-VALUE>
					</ATTRIBUTE-VALUE-XHTML>
				</xsl:if>
				<xsl:if test="$type != 'STEP'">
					<xsl:variable name="tags">
						<xsl:for-each select="key('tags-of', @id)">
							<xsl:sort select="@token" />
							<xsl:if test="position() > 1"><xsl:text> </xsl:text></xsl:if>
							<xsl:value-of select="translate(normalize-space(substring-before(concat(@token, '['), '[')), ' ', '-')" />
						</xsl:for-each>
					</xsl:variable>
					<xsl:if test="string-length($tags) > 0">
						<xsl:call-template name="string-value"><xsl:with-param name="def" select="concat('RQ-A-', $type, '-TAGS')" /><xsl:with-param name="value" select="string($tags)" /></xsl:call-template>
					</xsl:if>
					<ATTRIBUTE-VALUE-ENUMERATION>
						<DEFINITION><ATTRIBUTE-DEFINITION-ENUMERATION-REF>RQ-A-<xsl:value-of select="$type" />-STATUS</ATTRIBUTE-DEFINITION-ENUMERATION-REF></DEFINITION>
						<VALUES>
							<ENUM-VALUE-REF>
								<xsl:choose>
									<xsl:when test="@reviewStatus = 'Approved'">RQ-EV-STATUS-APPROVED</xsl:when>
									<xsl:when test="@reviewStatus = 'InReview'">RQ-EV-STATUS-INREVIEW</xsl:when>
									<xsl:otherwise>RQ-EV-STATUS-DRAFT</xsl:otherwise>
								</xsl:choose>
							</ENUM-VALUE-REF>
						</VALUES>
					</ATTRIBUTE-VALUE-ENUMERATION>
					<xsl:if test="@reviewStatus = 'Approved' and string-length(@approvedBy) > 0">
						<xsl:call-template name="string-value"><xsl:with-param name="def" select="concat('RQ-A-', $type, '-APPROVEDBY')" /><xsl:with-param name="value" select="string(@approvedBy)" /></xsl:call-template>
					</xsl:if>
					<!-- The export writes yyyy-MM-ddTHH:mm:ss, an xsd:dateTime; anything else is left out. -->
					<xsl:if test="@reviewStatus = 'Approved' and string-length(@approvedAt) >= 19 and substring(@approvedAt, 11, 1) = 'T'">
						<ATTRIBUTE-VALUE-DATE THE-VALUE="{@approvedAt}">
							<DEFINITION><ATTRIBUTE-DEFINITION-DATE-REF>RQ-A-<xsl:value-of select="$type" />-APPROVEDAT</ATTRIBUTE-DEFINITION-DATE-REF></DEFINITION>
						</ATTRIBUTE-VALUE-DATE>
					</xsl:if>
				</xsl:if>
				<xsl:if test="$type = 'SCENARIO'">
					<ATTRIBUTE-VALUE-ENUMERATION>
						<DEFINITION><ATTRIBUTE-DEFINITION-ENUMERATION-REF>RQ-A-SCENARIO-TYPE</ATTRIBUTE-DEFINITION-ENUMERATION-REF></DEFINITION>
						<VALUES>
							<ENUM-VALUE-REF>
								<xsl:choose>
									<xsl:when test="@scenarioType = 'PreCondition'">RQ-EV-SCENARIO-PRECONDITION</xsl:when>
									<xsl:when test="@scenarioType = 'Optional'">RQ-EV-SCENARIO-OPTIONAL</xsl:when>
									<xsl:when test="@scenarioType = 'Alternative'">RQ-EV-SCENARIO-ALTERNATIVE</xsl:when>
									<xsl:when test="@scenarioType = 'Exception'">RQ-EV-SCENARIO-EXCEPTION</xsl:when>
									<xsl:otherwise>RQ-EV-SCENARIO-PRIMARY</xsl:otherwise>
								</xsl:choose>
							</ENUM-VALUE-REF>
						</VALUES>
					</ATTRIBUTE-VALUE-ENUMERATION>
				</xsl:if>
			</VALUES>
			<TYPE><SPEC-OBJECT-TYPE-REF>RQ-T-<xsl:value-of select="$type" /></SPEC-OBJECT-TYPE-REF></TYPE>
		</SPEC-OBJECT>
	</xsl:template>

	<xsl:template name="string-value">
		<xsl:param name="def" />
		<xsl:param name="value" />
		<ATTRIBUTE-VALUE-STRING THE-VALUE="{$value}">
			<DEFINITION><ATTRIBUTE-DEFINITION-STRING-REF><xsl:value-of select="$def" /></ATTRIBUTE-DEFINITION-STRING-REF></DEFINITION>
		</ATTRIBUTE-VALUE-STRING>
	</xsl:template>

	<!-- Each non-blank line of the text as an xhtml:p, trimmed; the serializer escapes <, & and >.
	     A paragraph per line, rather than br between lines, so indenting the output never adds
	     whitespace inside the text. -->
	<xsl:template name="paragraphs">
		<xsl:param name="text" />
		<xsl:variable name="line">
			<xsl:choose>
				<xsl:when test="contains($text, $nl)"><xsl:value-of select="substring-before($text, $nl)" /></xsl:when>
				<xsl:otherwise><xsl:value-of select="$text" /></xsl:otherwise>
			</xsl:choose>
		</xsl:variable>
		<xsl:if test="string-length(normalize-space($line)) > 0">
			<xhtml:p><xsl:value-of select="normalize-space($line)" /></xhtml:p>
		</xsl:if>
		<xsl:if test="contains($text, $nl)">
			<xsl:call-template name="paragraphs"><xsl:with-param name="text" select="substring-after($text, $nl)" /></xsl:call-template>
		</xsl:if>
	</xsl:template>

	<!--
	  #468: a step's or scenario's name as it reads, with its actor role filled in. A step can be
	  shared by use cases with different primary actors, so here a primary-actor role reads as
	  "the primary actor"; the system reads as "the system" and a named role as the actor's name.
	-->
	<xsl:template name="reads-as">
		<xsl:param name="entity" />
		<xsl:choose>
			<xsl:when test="$entity/@actorRole = 'PRIMARY_ACTOR'"><xsl:text>the primary actor </xsl:text></xsl:when>
			<xsl:when test="$entity/@actorRole = 'SYSTEM'"><xsl:text>the system </xsl:text></xsl:when>
			<xsl:when test="$entity/@actorRole = 'NAMED'">
				<xsl:variable name="actor" select="key('by-id', string($entity/rp:actorRef))" />
				<xsl:call-template name="require">
					<xsl:with-param name="nodes" select="$actor" />
					<xsl:with-param name="what" select="concat('actor ', $entity/rp:actorRef)" />
				</xsl:call-template>
				<xsl:value-of select="normalize-space($actor/rp:name)" />
				<xsl:text> </xsl:text>
			</xsl:when>
		</xsl:choose>
		<xsl:value-of select="normalize-space($entity/rp:name)" />
	</xsl:template>

	<!-- ===== relations =============================================================== -->

	<xsl:template name="relations">
		<xsl:if test="$goals/rp:goalRelations/rp:goalRelation or $actors/rp:goals/rp:goalRef
				or $stories/rp:goals/rp:goalRef or $stories/rp:actors/rp:actorRef or $stories/rp:primaryActorRef
				or $usecases/rp:goals/rp:goalRef or $usecases/rp:actors/rp:actorRef or $usecases/rp:primaryActorRef
				or $usecases/rp:stories/rp:storyRef or $usecases/rp:scenarioRef
				or $usecases/rp:additionalScenarios/rp:scenarioRef or $scenarios/rp:steps/rp:stepRef
				or $terms/@canonicalTerm">
			<SPEC-RELATIONS>
				<xsl:for-each select="$goals">
					<xsl:sort select="substring-after(@id, '_')" data-type="number" />
					<xsl:variable name="from" select="." />
					<xsl:for-each select="rp:goalRelations/rp:goalRelation">
						<xsl:sort select="substring-after(@toGoal, '_')" data-type="number" />
						<xsl:sort select="@relationType" />
						<xsl:call-template name="relation">
							<xsl:with-param name="from" select="$from" />
							<xsl:with-param name="ref" select="string(@toGoal)" />
							<xsl:with-param name="kind">
								<xsl:choose>
									<xsl:when test="@relationType = 'DependsOn'">DEPENDS-ON</xsl:when>
									<xsl:otherwise><xsl:value-of select="translate(@relationType, 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')" /></xsl:otherwise>
								</xsl:choose>
							</xsl:with-param>
						</xsl:call-template>
					</xsl:for-each>
				</xsl:for-each>
				<xsl:for-each select="$actors">
					<xsl:sort select="substring-after(@id, '_')" data-type="number" />
					<xsl:for-each select="rp:goals/rp:goalRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'ACTOR-GOAL'" /></xsl:call-template>
					</xsl:for-each>
				</xsl:for-each>
				<xsl:for-each select="$stories">
					<xsl:sort select="substring-after(@id, '_')" data-type="number" />
					<xsl:for-each select="rp:goals/rp:goalRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'STORY-GOAL'" /></xsl:call-template>
					</xsl:for-each>
					<xsl:for-each select="rp:primaryActorRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'STORY-PRIMARY-ACTOR'" /></xsl:call-template>
					</xsl:for-each>
					<xsl:for-each select="rp:actors/rp:actorRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'STORY-ACTOR'" /></xsl:call-template>
					</xsl:for-each>
				</xsl:for-each>
				<xsl:for-each select="$usecases">
					<xsl:sort select="substring-after(@id, '_')" data-type="number" />
					<xsl:for-each select="rp:goals/rp:goalRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'USECASE-GOAL'" /></xsl:call-template>
					</xsl:for-each>
					<xsl:for-each select="rp:primaryActorRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'USECASE-PRIMARY-ACTOR'" /></xsl:call-template>
					</xsl:for-each>
					<xsl:for-each select="rp:actors/rp:actorRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'USECASE-ACTOR'" /></xsl:call-template>
					</xsl:for-each>
					<xsl:for-each select="rp:stories/rp:storyRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'USECASE-STORY'" /></xsl:call-template>
					</xsl:for-each>
					<xsl:for-each select="rp:scenarioRef | rp:additionalScenarios/rp:scenarioRef">
						<xsl:sort select="substring-after(., '_')" data-type="number" />
						<xsl:call-template name="ref-relation"><xsl:with-param name="kind" select="'USECASE-SCENARIO'" /></xsl:call-template>
					</xsl:for-each>
				</xsl:for-each>
				<xsl:for-each select="$scenarios">
					<xsl:sort select="substring-after(@id, '_')" data-type="number" />
					<xsl:variable name="from" select="." />
					<!-- In step order; the position keeps a step used twice from clashing with itself. -->
					<xsl:for-each select="rp:steps/rp:stepRef">
						<xsl:call-template name="relation">
							<xsl:with-param name="from" select="$from" />
							<xsl:with-param name="ref" select="string(.)" />
							<xsl:with-param name="kind" select="'SCENARIO-STEP'" />
							<xsl:with-param name="position" select="position()" />
						</xsl:call-template>
					</xsl:for-each>
				</xsl:for-each>
				<xsl:for-each select="$terms[@canonicalTerm]">
					<xsl:sort select="substring-after(@id, '_')" data-type="number" />
					<xsl:call-template name="relation">
						<xsl:with-param name="from" select="." />
						<xsl:with-param name="ref" select="string(@canonicalTerm)" />
						<xsl:with-param name="kind" select="'TERM-CANONICAL'" />
					</xsl:call-template>
				</xsl:for-each>
			</SPEC-RELATIONS>
		</xsl:if>
	</xsl:template>

	<!-- A relation from the entity that owns the current reference element to what it references.
	     The loops over references are written out at each call site: XSLTC drops nodes when a
	     for-each sorts a node-set passed in with xsl:with-param. -->
	<xsl:template name="ref-relation">
		<xsl:param name="kind" />
		<xsl:call-template name="relation">
			<xsl:with-param name="from" select="ancestor::*[@key][1]" />
			<xsl:with-param name="ref" select="string(.)" />
			<xsl:with-param name="kind" select="$kind" />
		</xsl:call-template>
	</xsl:template>

	<xsl:template name="relation">
		<xsl:param name="from" />
		<xsl:param name="ref" />
		<xsl:param name="kind" />
		<xsl:param name="position" select="''" />
		<xsl:variable name="to" select="key('by-id', $ref)" />
		<xsl:call-template name="require">
			<xsl:with-param name="nodes" select="$to" />
			<xsl:with-param name="what" select="concat($kind, ' target ', $ref, ' of ', $from/@id)" />
		</xsl:call-template>
		<SPEC-RELATION IDENTIFIER="R-{$from/@key}-{$kind}{$position}-{$to/@key}" LAST-CHANGE="{$now}">
			<SOURCE><SPEC-OBJECT-REF><xsl:value-of select="$from/@key" /></SPEC-OBJECT-REF></SOURCE>
			<TARGET><SPEC-OBJECT-REF><xsl:value-of select="$to/@key" /></SPEC-OBJECT-REF></TARGET>
			<TYPE><SPEC-RELATION-TYPE-REF>RQ-RT-<xsl:value-of select="$kind" /></SPEC-RELATION-TYPE-REF></TYPE>
		</SPEC-RELATION>
	</xsl:template>

	<!-- ===== the specification tree ================================================== -->

	<xsl:template name="specification">
		<SPECIFICATIONS>
			<SPECIFICATION IDENTIFIER="RQ-SPEC" LAST-CHANGE="{$now}" LONG-NAME="{normalize-space(/rp:project/rp:name)}">
				<TYPE><SPECIFICATION-TYPE-REF>RQ-T-SPECIFICATION</SPECIFICATION-TYPE-REF></TYPE>
				<CHILDREN>
					<SPEC-HIERARCHY IDENTIFIER="H-RQ-CH-GOALS" LAST-CHANGE="{$now}">
						<OBJECT><SPEC-OBJECT-REF>RQ-CH-GOALS</SPEC-OBJECT-REF></OBJECT>
						<xsl:if test="$goals">
							<CHILDREN>
								<xsl:for-each select="$goals">
									<xsl:sort select="substring-after(@id, '_')" data-type="number" />
									<xsl:call-template name="member-node" />
								</xsl:for-each>
							</CHILDREN>
						</xsl:if>
					</SPEC-HIERARCHY>
					<SPEC-HIERARCHY IDENTIFIER="H-RQ-CH-ACTORS" LAST-CHANGE="{$now}">
						<OBJECT><SPEC-OBJECT-REF>RQ-CH-ACTORS</SPEC-OBJECT-REF></OBJECT>
						<xsl:if test="$actors">
							<CHILDREN>
								<xsl:for-each select="$actors">
									<xsl:sort select="substring-after(@id, '_')" data-type="number" />
									<xsl:call-template name="member-node" />
								</xsl:for-each>
							</CHILDREN>
						</xsl:if>
					</SPEC-HIERARCHY>
					<SPEC-HIERARCHY IDENTIFIER="H-RQ-CH-STORIES" LAST-CHANGE="{$now}">
						<OBJECT><SPEC-OBJECT-REF>RQ-CH-STORIES</SPEC-OBJECT-REF></OBJECT>
						<xsl:if test="$stories">
							<CHILDREN>
								<xsl:for-each select="$stories">
									<xsl:sort select="substring-after(@id, '_')" data-type="number" />
									<xsl:call-template name="member-node" />
								</xsl:for-each>
							</CHILDREN>
						</xsl:if>
					</SPEC-HIERARCHY>
					<SPEC-HIERARCHY IDENTIFIER="H-RQ-CH-USECASES" LAST-CHANGE="{$now}">
						<OBJECT><SPEC-OBJECT-REF>RQ-CH-USECASES</SPEC-OBJECT-REF></OBJECT>
						<xsl:if test="$usecases">
							<CHILDREN>
								<xsl:for-each select="$usecases">
									<xsl:sort select="substring-after(@id, '_')" data-type="number" />
									<xsl:variable name="path" select="concat('H-', @key)" />
									<SPEC-HIERARCHY IDENTIFIER="{$path}" LAST-CHANGE="{$now}">
										<OBJECT><SPEC-OBJECT-REF><xsl:value-of select="@key" /></SPEC-OBJECT-REF></OBJECT>
										<xsl:if test="rp:scenarioRef or rp:additionalScenarios/rp:scenarioRef">
											<CHILDREN>
												<xsl:for-each select="rp:scenarioRef">
													<xsl:call-template name="scenario-node"><xsl:with-param name="ref" select="string(.)" /><xsl:with-param name="parent" select="$path" /><xsl:with-param name="depth" select="0" /></xsl:call-template>
												</xsl:for-each>
												<xsl:for-each select="rp:additionalScenarios/rp:scenarioRef">
													<xsl:sort select="substring-after(., '_')" data-type="number" />
													<xsl:call-template name="scenario-node"><xsl:with-param name="ref" select="string(.)" /><xsl:with-param name="parent" select="$path" /><xsl:with-param name="depth" select="0" /></xsl:call-template>
												</xsl:for-each>
											</CHILDREN>
										</xsl:if>
									</SPEC-HIERARCHY>
								</xsl:for-each>
							</CHILDREN>
						</xsl:if>
					</SPEC-HIERARCHY>
					<xsl:if test="$others">
						<SPEC-HIERARCHY IDENTIFIER="H-RQ-CH-OTHER-SCENARIOS" LAST-CHANGE="{$now}">
							<OBJECT><SPEC-OBJECT-REF>RQ-CH-OTHER-SCENARIOS</SPEC-OBJECT-REF></OBJECT>
							<CHILDREN>
								<xsl:for-each select="$others">
									<xsl:sort select="substring-after(@id, '_')" data-type="number" />
									<xsl:call-template name="scenario-node"><xsl:with-param name="ref" select="string(@id)" /><xsl:with-param name="parent" select="'H'" /><xsl:with-param name="depth" select="0" /></xsl:call-template>
								</xsl:for-each>
							</CHILDREN>
						</SPEC-HIERARCHY>
					</xsl:if>
					<SPEC-HIERARCHY IDENTIFIER="H-RQ-CH-GLOSSARY" LAST-CHANGE="{$now}">
						<OBJECT><SPEC-OBJECT-REF>RQ-CH-GLOSSARY</SPEC-OBJECT-REF></OBJECT>
						<xsl:if test="$terms">
							<CHILDREN>
								<xsl:for-each select="$terms">
									<xsl:sort select="substring-after(@id, '_')" data-type="number" />
									<xsl:call-template name="member-node" />
								</xsl:for-each>
							</CHILDREN>
						</xsl:if>
					</SPEC-HIERARCHY>
				</CHILDREN>
			</SPECIFICATION>
		</SPECIFICATIONS>
	</xsl:template>

	<!-- A chapter and its members, a flat list by creation order. Written out per chapter: XSLTC
	     drops nodes when a for-each sorts a node-set passed in with xsl:with-param. -->
	<xsl:template name="member-node">
		<SPEC-HIERARCHY IDENTIFIER="H-{@key}" LAST-CHANGE="{$now}">
			<OBJECT><SPEC-OBJECT-REF><xsl:value-of select="@key" /></SPEC-OBJECT-REF></OBJECT>
		</SPEC-HIERARCHY>
	</xsl:template>

	<!--
	  A scenario under its parent node, with its steps in order and sub-scenarios nested. The
	  identifier is the parent's plus this key, so a step or scenario used in two places gets a node
	  in each; a step's position is added, so one used twice in a scenario does too.
	-->
	<xsl:template name="scenario-node">
		<xsl:param name="ref" />
		<xsl:param name="parent" />
		<xsl:param name="depth" />
		<xsl:param name="position" select="''" />
		<xsl:variable name="scenario" select="key('by-id', $ref)" />
		<xsl:call-template name="require">
			<xsl:with-param name="nodes" select="$scenario" />
			<xsl:with-param name="what" select="concat('scenario ', $ref)" />
		</xsl:call-template>
		<xsl:if test="$depth > 20">
			<xsl:message terminate="yes">
				<xsl:text>Scenario </xsl:text><xsl:value-of select="$ref" />
				<xsl:text> is nested more than 20 deep; a scenario may be using itself as a step.</xsl:text>
			</xsl:message>
		</xsl:if>
		<xsl:variable name="path" select="concat($parent, '-', $scenario/@key, $position)" />
		<SPEC-HIERARCHY IDENTIFIER="{$path}" LAST-CHANGE="{$now}">
			<OBJECT><SPEC-OBJECT-REF><xsl:value-of select="$scenario/@key" /></SPEC-OBJECT-REF></OBJECT>
			<xsl:if test="$scenario/rp:steps/rp:stepRef">
				<CHILDREN>
					<xsl:for-each select="$scenario/rp:steps/rp:stepRef">
						<xsl:variable name="step" select="key('by-id', string(.))" />
						<xsl:call-template name="require">
							<xsl:with-param name="nodes" select="$step" />
							<xsl:with-param name="what" select="concat('step ', ., ' of scenario ', $ref)" />
						</xsl:call-template>
						<xsl:choose>
							<xsl:when test="local-name($step) = 'scenario'">
								<xsl:call-template name="scenario-node">
									<xsl:with-param name="ref" select="string(.)" />
									<xsl:with-param name="parent" select="$path" />
									<xsl:with-param name="depth" select="$depth + 1" />
									<xsl:with-param name="position" select="concat('.', position())" />
								</xsl:call-template>
							</xsl:when>
							<xsl:otherwise>
								<SPEC-HIERARCHY IDENTIFIER="{$path}-{$step/@key}.{position()}" LAST-CHANGE="{$now}">
									<OBJECT><SPEC-OBJECT-REF><xsl:value-of select="$step/@key" /></SPEC-OBJECT-REF></OBJECT>
								</SPEC-HIERARCHY>
							</xsl:otherwise>
						</xsl:choose>
					</xsl:for-each>
				</CHILDREN>
			</xsl:if>
		</SPEC-HIERARCHY>
	</xsl:template>

	<!-- Stop the transform when a lookup found nothing; the run path reports it as a 422. -->
	<xsl:template name="require">
		<xsl:param name="nodes" />
		<xsl:param name="what" />
		<xsl:if test="count($nodes) = 0">
			<xsl:message terminate="yes">
				<xsl:text>The report references </xsl:text><xsl:value-of select="$what" />
				<xsl:text>, which is not in the project.</xsl:text>
			</xsl:message>
		</xsl:if>
	</xsl:template>
</xsl:stylesheet>
