<?xml version="1.0" encoding="UTF-8"?>
<!--
  Issue #588: render a Requel project's solution model as a tasks.md, the task list spec-driven
  coding tools work through (Kiro, GitHub Spec Kit). The format contract is
  doc/guides/emit-design-format.md; design.md comes from project2design-md.xslt.

  - A unit is what gets built: each container of a system the project builds, or a built system
    with no containers. External systems are never units.
  - A unit realizes a use case when it, or an element inside it, is an end of a relationship citing
    that use case. design.md uses the same rule.
  - One task per unit and use case it realizes, "- [ ] T001 Implement <use case> in <unit>", each
    citing both keys. Tasks are numbered across the file.
  - Units come in dependency order: a unit another calls comes before its caller (a relationship
    from unit A to unit B means A calls B). Units whose callees are all placed come next, in name
    order; on a cycle, the first remaining unit by name is placed and the order goes on. A unit's
    use cases come in name order.
  - "Depends on" lists, for a task, the tasks for the same use case in the units its unit calls.
  - The use cases no unit realizes are listed at the end, not as tasks.

  Byte-identical for an unchanged project: lists sorted, no dates, texts through normalize-space.
-->
<xsl:stylesheet version="1.0" xmlns:rp="http://www.rreganjr.com/requel"
	xmlns:xsl="http://www.w3.org/1999/XSL/Transform" exclude-result-prefixes="rp">

	<xsl:output method="text" encoding="UTF-8" media-type="text/markdown" />

	<!-- The project version (#275 content fingerprint), passed in by the run path. -->
	<xsl:param name="projectVersion" select="''" />

	<xsl:variable name="nl" select="'&#10;'" />
	<xsl:variable name="upper" select="'ABCDEFGHIJKLMNOPQRSTUVWXYZ'" />
	<xsl:variable name="lower" select="'abcdefghijklmnopqrstuvwxyz'" />

	<xsl:key name="by-id" match="*[@id]" use="@id" />

	<!-- The elements that get built: each container of a built system, and a built system with none. -->
	<xsl:variable name="units" select="/rp:project/rp:solutionElements//rp:solutionElement[
			not(ancestor-or-self::rp:solutionElement[@external = 'true'])
			and (@kind = 'CONTAINER' or (parent::rp:solutionElements and not(.//rp:solutionElement[@kind = 'CONTAINER'])))]" />





	<xsl:template match="/rp:project">
		<!-- ";unit|usecase;" for each use case a unit realizes. -->
		<xsl:variable name="pairs-rtf">
			<xsl:text>;</xsl:text>
			<xsl:for-each select="/rp:project/rp:relationships/rp:relationship[rp:useCases/rp:useCaseRef]">
				<xsl:variable name="from"><xsl:call-template name="unit-of"><xsl:with-param name="node" select="key('by-id', @from)" /></xsl:call-template></xsl:variable>
				<xsl:variable name="to"><xsl:call-template name="unit-of"><xsl:with-param name="node" select="key('by-id', @to)" /></xsl:call-template></xsl:variable>
				<xsl:for-each select="rp:useCases/rp:useCaseRef">
					<xsl:if test="string-length($from) > 0"><xsl:value-of select="concat($from, '|', normalize-space(.), ';')" /></xsl:if>
					<xsl:if test="string-length($to) > 0"><xsl:value-of select="concat($to, '|', normalize-space(.), ';')" /></xsl:if>
				</xsl:for-each>
			</xsl:for-each>
		</xsl:variable>
		<xsl:variable name="pairs" select="string($pairs-rtf)" />

		<!-- ";caller>callee;" for each relationship between two different units. -->
		<xsl:variable name="calls-rtf">
			<xsl:text>;</xsl:text>
			<xsl:for-each select="/rp:project/rp:relationships/rp:relationship">
				<xsl:variable name="from"><xsl:call-template name="unit-of"><xsl:with-param name="node" select="key('by-id', @from)" /></xsl:call-template></xsl:variable>
				<xsl:variable name="to"><xsl:call-template name="unit-of"><xsl:with-param name="node" select="key('by-id', @to)" /></xsl:call-template></xsl:variable>
				<xsl:if test="string-length($from) > 0 and string-length($to) > 0 and $from != $to">
					<xsl:value-of select="concat($from, '>', $to, ';')" />
				</xsl:if>
			</xsl:for-each>
		</xsl:variable>
		<xsl:variable name="calls" select="string($calls-rtf)" />

		<!-- " id id id " in dependency order. -->
		<xsl:variable name="order-rtf">
			<xsl:text> </xsl:text>
			<xsl:call-template name="order">
				<xsl:with-param name="calls" select="$calls" />
				<xsl:with-param name="remaining">
					<xsl:text> </xsl:text>
					<xsl:for-each select="$units"><xsl:value-of select="concat(@id, ' ')" /></xsl:for-each>
				</xsl:with-param>
			</xsl:call-template>
		</xsl:variable>
		<xsl:variable name="order" select="string($order-rtf)" />

		<!-- ";unit|usecase;" for each task, in task order: a task's number is its place here. -->
		<xsl:variable name="tasks-rtf">
			<xsl:text>;</xsl:text>
			<xsl:for-each select="$units">
				<xsl:sort select="string-length(substring-before($order, concat(' ', @id, ' ')))" data-type="number" />
				<xsl:variable name="u" select="@id" />
				<xsl:for-each select="/rp:project/rp:usecases/rp:usecase[contains($pairs, concat(';', $u, '|', @id, ';'))]">
					<xsl:sort select="translate(normalize-space(rp:name), $upper, $lower)" />
					<xsl:sort select="substring-after(@id, '_')" data-type="number" />
					<xsl:value-of select="concat($u, '|', @id, ';')" />
				</xsl:for-each>
			</xsl:for-each>
		</xsl:variable>
		<xsl:variable name="tasks" select="string($tasks-rtf)" />

		<xsl:text># Tasks: </xsl:text><xsl:value-of select="normalize-space(rp:name)" />
		<xsl:value-of select="$nl" />
		<xsl:value-of select="$nl" />
		<xsl:text>Generated by Requel from project version </xsl:text>
		<xsl:choose>
			<xsl:when test="string-length($projectVersion) > 0"><xsl:value-of select="$projectVersion" /></xsl:when>
			<xsl:otherwise>unknown</xsl:otherwise>
		</xsl:choose>
		<xsl:text>. Each task cites the use case it implements and the container it is built in. Tasks come in dependency order; check one off when it is done.</xsl:text>
		<xsl:value-of select="$nl" />

		<xsl:choose>
			<xsl:when test="not(rp:solutionElements/rp:solutionElement[not(@external = 'true')])">
				<xsl:value-of select="$nl" />
				<xsl:text>No solution model yet: add systems and containers on the Model page.</xsl:text>
				<xsl:value-of select="$nl" />
			</xsl:when>
			<xsl:when test="string-length($tasks) = 1">
				<xsl:value-of select="$nl" />
				<xsl:text>No tasks yet: cite use cases on the relationships of the containers that build them.</xsl:text>
				<xsl:value-of select="$nl" />
			</xsl:when>
		</xsl:choose>

		<xsl:for-each select="$units[contains($tasks, concat(';', @id, '|'))]">
			<xsl:sort select="string-length(substring-before($order, concat(' ', @id, ' ')))" data-type="number" />
			<xsl:call-template name="unit">
				<xsl:with-param name="pairs" select="$pairs" />
				<xsl:with-param name="calls" select="$calls" />
				<xsl:with-param name="tasks" select="$tasks" />
			</xsl:call-template>
		</xsl:for-each>

		<xsl:variable name="unrealized" select="rp:usecases/rp:usecase[not(contains($pairs, concat('|', @id, ';')))]" />
		<xsl:if test="$unrealized">
			<xsl:value-of select="$nl" />
			<xsl:text>## Not in the model yet</xsl:text>
			<xsl:value-of select="$nl" />
			<xsl:value-of select="$nl" />
			<xsl:text>No container realizes these use cases yet:</xsl:text>
			<xsl:value-of select="$nl" />
			<xsl:value-of select="$nl" />
			<xsl:for-each select="$unrealized">
				<xsl:sort select="translate(normalize-space(rp:name), $upper, $lower)" />
				<xsl:sort select="substring-after(@id, '_')" data-type="number" />
				<xsl:text>- </xsl:text><xsl:call-template name="cite" />
				<xsl:value-of select="$nl" />
			</xsl:for-each>
		</xsl:if>
	</xsl:template>

	<!-- A unit's heading and its tasks. -->
	<xsl:template name="unit">
		<xsl:param name="pairs" />
		<xsl:param name="calls" />
		<xsl:param name="tasks" />
		<xsl:variable name="u" select="@id" />
		<xsl:variable name="unit" select="." />
		<xsl:value-of select="$nl" />
		<xsl:text>## </xsl:text><xsl:call-template name="cite" />
		<xsl:if test="string-length(normalize-space(rp:technology)) > 0">
			<xsl:text> (</xsl:text><xsl:value-of select="normalize-space(rp:technology)" /><xsl:text>)</xsl:text>
		</xsl:if>
		<xsl:value-of select="$nl" />
		<xsl:value-of select="$nl" />
		<xsl:for-each select="/rp:project/rp:usecases/rp:usecase[contains($pairs, concat(';', $u, '|', @id, ';'))]">
			<xsl:sort select="translate(normalize-space(rp:name), $upper, $lower)" />
			<xsl:sort select="substring-after(@id, '_')" data-type="number" />
			<xsl:variable name="uc" select="@id" />
			<xsl:text>- [ ] </xsl:text>
			<xsl:call-template name="task-number"><xsl:with-param name="tasks" select="$tasks" /><xsl:with-param name="unit" select="$u" /><xsl:with-param name="usecase" select="$uc" /></xsl:call-template>
			<xsl:text> Implement </xsl:text><xsl:call-template name="cite" />
			<xsl:text> in </xsl:text><xsl:for-each select="$unit"><xsl:call-template name="cite" /></xsl:for-each>
			<xsl:value-of select="$nl" />
			<xsl:variable name="callees" select="$units[contains($calls, concat(';', $u, '>', @id, ';'))
					and contains($pairs, concat(';', @id, '|', $uc, ';'))]" />
			<xsl:if test="$callees">
				<xsl:text>  - Depends on: </xsl:text>
				<xsl:for-each select="$callees">
					<xsl:sort select="string-length(substring-before($tasks, concat(';', @id, '|', $uc, ';')))" data-type="number" />
					<xsl:if test="position() > 1"><xsl:text>, </xsl:text></xsl:if>
					<xsl:call-template name="task-number"><xsl:with-param name="tasks" select="$tasks" /><xsl:with-param name="unit" select="@id" /><xsl:with-param name="usecase" select="$uc" /></xsl:call-template>
				</xsl:for-each>
				<xsl:value-of select="$nl" />
			</xsl:if>
		</xsl:for-each>
	</xsl:template>

	<!-- T001: one more than the tasks before this one in $tasks. -->
	<xsl:template name="task-number">
		<xsl:param name="tasks" />
		<xsl:param name="unit" />
		<xsl:param name="usecase" />
		<xsl:variable name="before" select="substring-before($tasks, concat(';', $unit, '|', $usecase, ';'))" />
		<xsl:text>T</xsl:text>
		<xsl:value-of select="format-number(string-length($before) - string-length(translate($before, ';', '')) + 1, '000')" />
	</xsl:template>

	<!--
	  The remaining units, " id id ", placed in dependency order: those whose callees are all placed,
	  in name order, then the rest; on a cycle (none ready) the first remaining by name.
	-->
	<xsl:template name="order">
		<xsl:param name="calls" />
		<xsl:param name="remaining" />
		<xsl:if test="string-length(normalize-space($remaining)) > 0">
			<xsl:variable name="left" select="$units[contains($remaining, concat(' ', @id, ' '))]" />
			<xsl:variable name="ready">
				<xsl:for-each select="$left">
					<xsl:sort select="translate(normalize-space(rp:name), $upper, $lower)" />
					<xsl:sort select="substring-after(@id, '_')" data-type="number" />
					<xsl:variable name="a" select="@id" />
					<xsl:if test="not($left[@id != $a and contains($calls, concat(';', $a, '>', @id, ';'))])">
						<xsl:value-of select="concat(@id, ' ')" />
					</xsl:if>
				</xsl:for-each>
			</xsl:variable>
			<xsl:variable name="placed">
				<xsl:choose>
					<xsl:when test="string-length($ready) > 0"><xsl:value-of select="$ready" /></xsl:when>
					<xsl:otherwise>
						<xsl:for-each select="$left">
							<xsl:sort select="translate(normalize-space(rp:name), $upper, $lower)" />
							<xsl:sort select="substring-after(@id, '_')" data-type="number" />
							<xsl:if test="position() = 1"><xsl:value-of select="concat(@id, ' ')" /></xsl:if>
						</xsl:for-each>
					</xsl:otherwise>
				</xsl:choose>
			</xsl:variable>
			<xsl:value-of select="$placed" />
			<xsl:call-template name="order">
				<xsl:with-param name="calls" select="$calls" />
				<xsl:with-param name="remaining">
					<xsl:text> </xsl:text>
					<xsl:for-each select="$left[not(contains(concat(' ', $placed), concat(' ', @id, ' ')))]">
						<xsl:value-of select="concat(@id, ' ')" />
					</xsl:for-each>
				</xsl:with-param>
			</xsl:call-template>
		</xsl:if>
	</xsl:template>


	<!-- The unit an end is built in: its container, or a built system with no containers; else nothing. -->
	<xsl:template name="unit-of">
		<xsl:param name="node" />
		<xsl:for-each select="$node[local-name() = 'solutionElement' and not(ancestor-or-self::rp:solutionElement[@external = 'true'])]">
			<xsl:variable name="system" select="ancestor-or-self::rp:solutionElement[parent::rp:solutionElements]" />
			<xsl:choose>
				<xsl:when test="ancestor-or-self::rp:solutionElement[@kind = 'CONTAINER']">
					<xsl:value-of select="ancestor-or-self::rp:solutionElement[@kind = 'CONTAINER'][1]/@id" />
				</xsl:when>
				<xsl:when test="not($system//rp:solutionElement[@kind = 'CONTAINER'])"><xsl:value-of select="$system/@id" /></xsl:when>
			</xsl:choose>
		</xsl:for-each>
	</xsl:template>

	<xsl:template name="cite">
		<xsl:if test="string-length(@key) > 0">
			<xsl:value-of select="@key" /><xsl:text> </xsl:text>
		</xsl:if>
		<xsl:value-of select="normalize-space(rp:name)" />
	</xsl:template>

</xsl:stylesheet>
