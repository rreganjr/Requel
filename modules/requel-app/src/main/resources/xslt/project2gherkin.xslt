<?xml version="1.0" encoding="UTF-8"?>
<!--
  Issue #496: render a Requel project as one Gherkin 6 feature file, the plain-text format BDD tools
  (Cucumber, behave, Reqnroll) read. The format contract is doc/guides/emit-gherkin-format.md.

  - Feature: the project; its description is the Feature description.
  - Rule: each use case, in creation order; its text is the Rule description. No tags and no
    Background on a Rule: the Cucumber grammar supports neither reliably.
  - Scenario: each scenario the use case uses, the primary one first, then the others in creation
    order. Scenarios in no use case are left out.
  - Steps: a sub-scenario used as a step is flattened into its steps. A step of a precondition is
    Given; a step whose actor role is the primary actor or a named actor is When; a system step is
    Then; a step with no role takes the keyword before it (When if it is first). A step with the
    same keyword as the one before it is And. Step text is the name as it reads in that use case
    (#468), so a shared step reads right in each.
  - Tags on each Scenario: the use case's key and the scenario's key (#542), then the use case's
    tags and the scenario's own. A tag's colour is dropped and spaces become "-".
  - The "tag" parameter keeps only the use cases with that tag (any case, spaces read as "-",
    with or without its category) and puts it on the Feature, in lower case.

  Byte-identical for an unchanged project, like the ticket emit (#275): lists sorted by the
  numeric part of the id, no dates, names and texts through normalize-space, and every IDREF
  resolved through "require", so a reference to nothing stops the transform.

  A description that would read as Gherkin (one starting with Feature:, Rule:, Scenario: and the
  like, or with @, #, | or three quotes) gets a backslash in front, so it stays a description.
-->
<xsl:stylesheet version="1.0" xmlns:rp="http://www.rreganjr.com/requel"
	xmlns:xsl="http://www.w3.org/1999/XSL/Transform" exclude-result-prefixes="rp">

	<xsl:output method="text" encoding="UTF-8" media-type="text/x-gherkin" />

	<!-- The project version (#275 content fingerprint), passed in by the run path. -->
	<xsl:param name="projectVersion" select="''" />
	<!-- #496: only the use cases with this tag; empty for the whole project. -->
	<xsl:param name="tag" select="''" />

	<xsl:variable name="nl" select="'&#10;'" />
	<xsl:variable name="tab" select="'&#9;'" />
	<xsl:variable name="upper" select="'ABCDEFGHIJKLMNOPQRSTUVWXYZ'" />
	<xsl:variable name="lower" select="'abcdefghijklmnopqrstuvwxyz'" />
	<!-- The tag asked for, the way tags are compared: lower case, spaces as "-". -->
	<xsl:variable name="want" select="translate(translate(normalize-space($tag), ' ', '-'), $upper, $lower)" />

	<xsl:key name="by-id" match="*[@id]" use="@id" />
	<xsl:key name="tags-of" match="rp:tags/rp:tagAssignment" use="@entityRef" />

	<xsl:template match="/rp:project">
		<xsl:text># Requel project version: </xsl:text>
		<xsl:choose>
			<xsl:when test="string-length($projectVersion) > 0"><xsl:value-of select="$projectVersion" /></xsl:when>
			<xsl:otherwise>unknown</xsl:otherwise>
		</xsl:choose>
		<xsl:value-of select="$nl" />
		<xsl:if test="string-length($want) > 0">
			<xsl:text>@</xsl:text><xsl:value-of select="$want" />
			<xsl:value-of select="$nl" />
		</xsl:if>
		<xsl:text>Feature: </xsl:text><xsl:value-of select="normalize-space(rp:name)" />
		<xsl:value-of select="$nl" />
		<xsl:call-template name="description">
			<xsl:with-param name="text" select="rp:description" />
			<xsl:with-param name="indent" select="'  '" />
		</xsl:call-template>
		<!-- A use case is in the file when no tag was asked for, or it has that tag, matched with or
		     without the tag's category and with its colour dropped. -->
		<xsl:for-each select="rp:usecases/rp:usecase[string-length($want) = 0
				or key('tags-of', @id)[
					translate(translate(substring-before(concat(@token, '['), '['), ' ', '-'), $upper, $lower) = $want
					or substring-after(translate(translate(substring-before(concat(@token, '['), '['), ' ', '-'), $upper, $lower), ':') = $want]]">
			<xsl:sort select="substring-after(@id, '_')" data-type="number" />
			<xsl:call-template name="rule" />
		</xsl:for-each>
	</xsl:template>

	<!-- A use case as a Rule, with its scenarios. -->
	<xsl:template name="rule">
		<xsl:value-of select="$nl" />
		<xsl:text>  Rule: </xsl:text><xsl:value-of select="normalize-space(rp:name)" />
		<xsl:value-of select="$nl" />
		<xsl:call-template name="description">
			<xsl:with-param name="text" select="rp:text" />
			<xsl:with-param name="indent" select="'    '" />
		</xsl:call-template>
		<xsl:variable name="usecase" select="string(@id)" />
		<xsl:variable name="primary" select="string(rp:primaryActorRef)" />
		<xsl:for-each select="rp:scenarioRef">
			<xsl:call-template name="scenario">
				<xsl:with-param name="ref" select="string(.)" />
				<xsl:with-param name="usecase" select="$usecase" />
				<xsl:with-param name="primary" select="$primary" />
			</xsl:call-template>
		</xsl:for-each>
		<xsl:for-each select="rp:additionalScenarios/rp:scenarioRef">
			<xsl:sort select="substring-after(., '_')" data-type="number" />
			<xsl:call-template name="scenario">
				<xsl:with-param name="ref" select="string(.)" />
				<xsl:with-param name="usecase" select="$usecase" />
				<xsl:with-param name="primary" select="$primary" />
			</xsl:call-template>
		</xsl:for-each>
	</xsl:template>

	<!-- A scenario a use case uses, with its tags and its flattened steps. -->
	<xsl:template name="scenario">
		<xsl:param name="ref" />
		<xsl:param name="usecase" />
		<xsl:param name="primary" />
		<xsl:variable name="scenario" select="key('by-id', $ref)" />
		<xsl:call-template name="require">
			<xsl:with-param name="nodes" select="$scenario" />
			<xsl:with-param name="what" select="concat('scenario ', $ref)" />
		</xsl:call-template>
		<xsl:variable name="tags">
			<xsl:call-template name="tags">
				<xsl:with-param name="usecase" select="$usecase" />
				<xsl:with-param name="scenario" select="$ref" />
			</xsl:call-template>
		</xsl:variable>
		<xsl:value-of select="$nl" />
		<xsl:if test="string-length(normalize-space($tags)) > 0">
			<xsl:text>    </xsl:text><xsl:value-of select="normalize-space($tags)" />
			<xsl:value-of select="$nl" />
		</xsl:if>
		<xsl:text>    Scenario: </xsl:text>
		<xsl:call-template name="reads-as">
			<xsl:with-param name="entity" select="$scenario" />
			<xsl:with-param name="primary" select="$primary" />
		</xsl:call-template>
		<xsl:value-of select="$nl" />
		<xsl:call-template name="description">
			<xsl:with-param name="text" select="$scenario/rp:text" />
			<xsl:with-param name="indent" select="'      '" />
		</xsl:call-template>
		<!-- The steps, flattened to one "keyword TAB text" line each, then given their keywords in
		     order: XSLT 1.0 can't carry "the keyword before" across a recursive walk any other way. -->
		<xsl:variable name="flat">
			<xsl:call-template name="flatten">
				<xsl:with-param name="scenario" select="$scenario" />
				<xsl:with-param name="given" select="$scenario/@scenarioType = 'PreCondition'" />
				<xsl:with-param name="primary" select="$primary" />
			</xsl:call-template>
		</xsl:variable>
		<xsl:call-template name="steps">
			<xsl:with-param name="lines" select="string($flat)" />
			<xsl:with-param name="previous" select="''" />
		</xsl:call-template>
	</xsl:template>

	<!-- Tags for a scenario: the use case's key, the scenario's key, the use case's tags, then the
	     scenario's tags the use case doesn't already have. -->
	<xsl:template name="tags">
		<xsl:param name="usecase" />
		<xsl:param name="scenario" />
		<xsl:if test="string-length(key('by-id', $usecase)/@key) > 0">
			<xsl:text> @</xsl:text><xsl:value-of select="key('by-id', $usecase)/@key" />
		</xsl:if>
		<xsl:if test="string-length(key('by-id', $scenario)/@key) > 0">
			<xsl:text> @</xsl:text><xsl:value-of select="key('by-id', $scenario)/@key" />
		</xsl:if>
		<xsl:for-each select="key('tags-of', $usecase)">
			<xsl:sort select="@token" />
			<xsl:text> </xsl:text><xsl:call-template name="tag-text" />
		</xsl:for-each>
		<xsl:for-each select="key('tags-of', $scenario)[not(@token = key('tags-of', $usecase)/@token)]">
			<xsl:sort select="@token" />
			<xsl:text> </xsl:text><xsl:call-template name="tag-text" />
		</xsl:for-each>
	</xsl:template>

	<!-- A tag assignment as a Gherkin tag: its colour dropped, spaces as "-". -->
	<xsl:template name="tag-text">
		<xsl:text>@</xsl:text>
		<xsl:value-of select="translate(normalize-space(substring-before(concat(@token, '['), '[')), ' ', '-')" />
	</xsl:template>

	<!-- One line per leaf step, "keyword TAB text"; the keyword is empty for a step with no role. -->
	<xsl:template name="flatten">
		<xsl:param name="scenario" />
		<xsl:param name="given" />
		<xsl:param name="primary" />
		<xsl:for-each select="$scenario/rp:steps/rp:stepRef">
			<xsl:variable name="step" select="key('by-id', string(.))" />
			<xsl:call-template name="require">
				<xsl:with-param name="nodes" select="$step" />
				<xsl:with-param name="what" select="concat('step ', ., ' of scenario ', $scenario/@id)" />
			</xsl:call-template>
			<xsl:choose>
				<xsl:when test="local-name($step) = 'scenario'">
					<xsl:call-template name="flatten">
						<xsl:with-param name="scenario" select="$step" />
						<xsl:with-param name="given" select="$given or $step/@scenarioType = 'PreCondition'" />
						<xsl:with-param name="primary" select="$primary" />
					</xsl:call-template>
				</xsl:when>
				<xsl:otherwise>
					<xsl:choose>
						<xsl:when test="$given or $step/@scenarioType = 'PreCondition'">Given</xsl:when>
						<xsl:when test="$step/@actorRole = 'PRIMARY_ACTOR' or $step/@actorRole = 'NAMED'">When</xsl:when>
						<xsl:when test="$step/@actorRole = 'SYSTEM'">Then</xsl:when>
					</xsl:choose>
					<xsl:value-of select="$tab" />
					<xsl:call-template name="reads-as">
						<xsl:with-param name="entity" select="$step" />
						<xsl:with-param name="primary" select="$primary" />
					</xsl:call-template>
					<xsl:value-of select="$nl" />
				</xsl:otherwise>
			</xsl:choose>
		</xsl:for-each>
	</xsl:template>

	<!-- The flattened lines as Gherkin steps, each "And" when its keyword is the one before it. -->
	<xsl:template name="steps">
		<xsl:param name="lines" />
		<xsl:param name="previous" />
		<xsl:if test="string-length($lines) > 0">
			<xsl:variable name="line" select="substring-before($lines, $nl)" />
			<xsl:variable name="own" select="substring-before($line, $tab)" />
			<xsl:variable name="keyword">
				<xsl:choose>
					<xsl:when test="string-length($own) > 0"><xsl:value-of select="$own" /></xsl:when>
					<xsl:when test="string-length($previous) > 0"><xsl:value-of select="$previous" /></xsl:when>
					<xsl:otherwise>When</xsl:otherwise>
				</xsl:choose>
			</xsl:variable>
			<xsl:text>      </xsl:text>
			<xsl:choose>
				<xsl:when test="$keyword = $previous">And</xsl:when>
				<xsl:otherwise><xsl:value-of select="$keyword" /></xsl:otherwise>
			</xsl:choose>
			<xsl:text> </xsl:text><xsl:value-of select="substring-after($line, $tab)" />
			<xsl:value-of select="$nl" />
			<xsl:call-template name="steps">
				<xsl:with-param name="lines" select="substring-after($lines, $nl)" />
				<xsl:with-param name="previous" select="string($keyword)" />
			</xsl:call-template>
		</xsl:if>
	</xsl:template>

	<!-- A description line, escaped when it would read as Gherkin; nothing for no text. -->
	<xsl:template name="description">
		<xsl:param name="text" />
		<xsl:param name="indent" />
		<xsl:variable name="t" select="normalize-space($text)" />
		<xsl:if test="string-length($t) > 0">
			<xsl:value-of select="$indent" />
			<xsl:if test="starts-with($t, 'Feature:') or starts-with($t, 'Rule:')
					or starts-with($t, 'Background:') or starts-with($t, 'Scenario:')
					or starts-with($t, 'Scenario Outline:') or starts-with($t, 'Scenario Template:')
					or starts-with($t, 'Scenarios:') or starts-with($t, 'Example:')
					or starts-with($t, 'Examples:') or starts-with($t, 'Business Need:')
					or starts-with($t, 'Ability:') or starts-with($t, '@') or starts-with($t, '#')
					or starts-with($t, '|') or starts-with($t, '&quot;&quot;&quot;')
					or starts-with($t, '```')">
				<xsl:text>\</xsl:text>
			</xsl:if>
			<xsl:value-of select="$t" />
			<xsl:value-of select="$nl" />
		</xsl:if>
	</xsl:template>

	<!--
	  #468: a step's or scenario's name as it reads, with its actor role filled in: the primary
	  actor of the use case it is shown in ("the primary actor" when there is none), "the system",
	  or the actor a NAMED role names. A name with no role reads as written. The ticket emit's
	  rule, in lower case so a step reads "Then the system ...".
	-->
	<xsl:template name="reads-as">
		<xsl:param name="entity" />
		<xsl:param name="primary" select="''" />
		<xsl:choose>
			<xsl:when test="$entity/@actorRole = 'PRIMARY_ACTOR' and string-length($primary) > 0">
				<xsl:call-template name="ref-name"><xsl:with-param name="ref" select="$primary" /></xsl:call-template>
				<xsl:text> </xsl:text>
			</xsl:when>
			<xsl:when test="$entity/@actorRole = 'PRIMARY_ACTOR'"><xsl:text>the primary actor </xsl:text></xsl:when>
			<xsl:when test="$entity/@actorRole = 'SYSTEM'"><xsl:text>the system </xsl:text></xsl:when>
			<xsl:when test="$entity/@actorRole = 'NAMED'">
				<xsl:call-template name="ref-name"><xsl:with-param name="ref" select="$entity/rp:actorRef" /></xsl:call-template>
				<xsl:text> </xsl:text>
			</xsl:when>
		</xsl:choose>
		<xsl:value-of select="normalize-space($entity/rp:name)" />
	</xsl:template>

	<xsl:template name="ref-name">
		<xsl:param name="ref" />
		<xsl:variable name="entity" select="key('by-id', string($ref))" />
		<xsl:call-template name="require">
			<xsl:with-param name="nodes" select="$entity" />
			<xsl:with-param name="what" select="concat('entity ', $ref)" />
		</xsl:call-template>
		<xsl:value-of select="normalize-space($entity/rp:name)" />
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
