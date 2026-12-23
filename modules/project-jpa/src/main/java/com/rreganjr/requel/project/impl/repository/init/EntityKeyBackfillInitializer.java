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
package com.rreganjr.requel.project.impl.repository.init;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.platform.bootstrap.AbstractSystemInitializer;
import com.rreganjr.requel.project.EntityKeys;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * #542: gives a key to every goal, story, actor, use case, scenario, step and glossary term (and,
 * #648, stakeholder and report) saved before keys existed. V48 and V61 add the nullable
 * {@code entity_key} column; random keys are drawn
 * here, not in SQL, so a clash just means drawing again instead of failing a migration. Each
 * table's existing keys are read first, per project, and a new key is drawn until it is free.
 * After the first run each startup costs one query per table. Idempotent.
 */
@Component("entityKeyBackfillInitializer")
@Scope("prototype")
public class EntityKeyBackfillInitializer extends AbstractSystemInitializer {

	/** Table to its prefix; scenarios is resolved per row (SC or SP) from the discriminator. */
	private static final Map<String, String> TABLES = Map.of("goals", "GO", "stories", "ST",
			"actors", "AC", "usecases", "UC", "scenarios", "", "terms", "GT", "stakeholders", "SH",
			"reports", "RP");

	private static final String SCENARIO_TYPE = "com.rreganjr.requel.project.Scenario";

	@PersistenceContext
	private EntityManager entityManager;

	public EntityKeyBackfillInitializer() {
		super(20);
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED)
	public void initialize() {
		for (Map.Entry<String, String> table : TABLES.entrySet()) {
			int keyed = backfill(table.getKey(), table.getValue());
			if (keyed > 0) {
				log.info("gave entity keys to " + keyed + " rows of " + table.getKey());
			}
		}
	}

	/**
	 * @return the number of rows given a key
	 */
	@SuppressWarnings("unchecked")
	int backfill(String table, String prefix) {
		boolean scenarios = prefix.isEmpty();
		List<Object[]> missing = entityManager.createNativeQuery("select id, projectordomain_id, "
				+ (scenarios ? "type" : "null") + " from " + table
				+ " where entity_key is null order by id").getResultList();
		if (missing.isEmpty()) {
			return 0;
		}
		Map<Long, Set<String>> used = new HashMap<>();
		for (Object[] row : (List<Object[]>) entityManager.createNativeQuery(
				"select projectordomain_id, entity_key from " + table
						+ " where entity_key is not null").getResultList()) {
			used.computeIfAbsent(toLong(row[0]), k -> new HashSet<>()).add((String) row[1]);
		}
		var update = entityManager.createNativeQuery("update " + table
				+ " set entity_key = ?1 where id = ?2 and entity_key is null");
		for (Object[] row : missing) {
			String rowPrefix = scenarios ? (SCENARIO_TYPE.equals(row[2]) ? "SC" : "SP") : prefix;
			Set<String> taken = used.computeIfAbsent(toLong(row[1]), k -> new HashSet<>());
			String key;
			do {
				key = EntityKeys.next(rowPrefix);
			} while (!key.startsWith(rowPrefix + "-") || !taken.add(key));
			update.setParameter(1, key).setParameter(2, toLong(row[0])).executeUpdate();
		}
		return missing.size();
	}

	private static Long toLong(Object value) {
		return value == null ? null : ((Number) value).longValue();
	}
}
