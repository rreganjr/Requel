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
package com.rreganjr.requel.user.impl.repository.init;

import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.platform.bootstrap.AbstractSystemInitializer;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.exception.NoSuchUserException;

/**
 * Issue #381: require the built-in admin to change its password while it is still the default.
 * #701: and the {@code project} user, which every install had until 2.3.
 *
 * <p>Runs on every startup, after {@link AdminUserInitializer} (order 100) has created the admin
 * on a fresh install. If an account's password is still its first one, the account is flagged
 * "must change password", so its first sign-in can do nothing until it is changed. That one check
 * covers a fresh install, an upgrade from a release without the flag, and an account set back to
 * the default later. An account whose password was already changed is left alone, and
 * nothing is stored to record that the check ran.</p>
 *
 * <p>{@code requel.admin.force-password-change=false} turns it off; the test and dev profiles do,
 * so integration tests and local restarts can keep signing in as {@code admin}/{@code admin}.</p>
 */
@Component("defaultAdminPasswordInitializer")
@Scope("prototype")
public class DefaultAdminPasswordInitializer extends AbstractSystemInitializer {

	/** The first password of each built-in account someone can sign in with, by username. */
	private static final Map<String, String> DEFAULT_PASSWORDS = Map.of("admin", "admin", "project", "project");

	private final UserRepository userRepository;
	private final boolean enabled;
	private final Map<String, String> defaultPasswords;

	@Autowired
	public DefaultAdminPasswordInitializer(UserRepository userRepository,
			@Value("${requel.admin.force-password-change:true}") boolean enabled) {
		this(userRepository, enabled, DEFAULT_PASSWORDS);
	}

	/**
	 * For tests: check other accounts, so the shared users of an integration-test context stay
	 * unflagged.
	 */
	public DefaultAdminPasswordInitializer(UserRepository userRepository, boolean enabled,
			Map<String, String> defaultPasswords) {
		super(110);
		this.userRepository = userRepository;
		this.enabled = enabled;
		this.defaultPasswords = defaultPasswords;
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED)
	public void initialize() {
		if (enabled) {
			defaultPasswords.forEach(this::requireChange);
		}
	}

	private void requireChange(String username, String defaultPassword) {
		User user;
		try {
			user = userRepository.findUserByUsername(username);
		} catch (NoSuchUserException e) {
			return;
		}
		if (!user.isMustChangePassword() && user.isPassword(defaultPassword)) {
			log.warn("The " + username + " account still has the default password; it must be changed at the next sign-in.");
			user.setMustChangePassword(true);
			userRepository.merge(user);
		}
	}
}
