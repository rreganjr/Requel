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
package com.rreganjr.requel.service.baseline;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.StakeholderPermission;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.service.api.dto.BaselineAccessPreviewDto;
import com.rreganjr.requel.service.api.dto.BaselineAccessPreviewDto.AccessChangeDto;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.exception.NoSuchUserException;
import com.rreganjr.requel.user.impl.AssistantUserRole;
import com.rreganjr.requel.utils.jaxb.imports.StakeholderStaxImporter;

/**
 * #610: compares who has access to a project now with who a baseline would give it to, by the rules
 * the restore follows: the acting user keeps their own, and a user whose account is gone is
 * skipped. The assistants' own accounts aren't people, so they aren't listed.
 */
@Component
public class BaselineAccessPreview {

	private final StakeholderStaxImporter stakeholderStaxImporter;
	private final UserRepository userRepository;
	private final ProjectRepository projectRepository;

	public BaselineAccessPreview(StakeholderStaxImporter stakeholderStaxImporter,
			UserRepository userRepository, ProjectRepository projectRepository) {
		this.stakeholderStaxImporter = stakeholderStaxImporter;
		this.userRepository = userRepository;
		this.projectRepository = projectRepository;
	}

	private record Access(String username, String name, Set<String> permissions) {
	}

	public BaselineAccessPreviewDto preview(Project project, User actingUser, byte[] baselineXml) {
		Map<String, Access> now = new HashMap<>();
		for (Stakeholder stakeholder : project.getStakeholders()) {
			if (stakeholder instanceof UserStakeholder user && user.getUser() != null
					&& !isAssistant(user.getUser())) {
				now.put(key(user.getUser().getUsername()), new Access(user.getUser().getUsername(),
						user.getUser().getDisplayName(), user.getStakeholderPermissions().stream()
								.map(StakeholderPermission::getPermissionKey)
								.collect(Collectors.toCollection(TreeSet::new))));
			}
		}
		Set<String> grantable = projectRepository.findAvailableStakeholderPermissions().stream()
				.map(StakeholderPermission::getPermissionKey).collect(Collectors.toSet());

		var file = stakeholderStaxImporter.readStakeholders(new ByteArrayInputStream(baselineXml));
		Map<String, String> usernames = new HashMap<>();
		file.users().forEach(user -> usernames.put(user.getExternalId(), user.getUsername()));
		Map<String, Access> then = new HashMap<>();
		Set<String> missing = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
		for (var draft : file.stakeholders()) {
			String username = usernames.get(draft.getUserExternalId());
			if (!draft.isUserStakeholder() || username == null) {
				continue;
			}
			User account;
			try {
				account = userRepository.findUserByUsername(username);
			} catch (NoSuchUserException e) {
				missing.add(username);
				continue;
			}
			if (!isAssistant(account)) {
				then.put(key(username), new Access(account.getUsername(), account.getDisplayName(),
						draft.getPermissionKeys().stream().filter(grantable::contains)
								.collect(Collectors.toCollection(TreeSet::new))));
			}
		}

		Set<String> everyone = new TreeSet<>(now.keySet());
		everyone.addAll(then.keySet());
		boolean ownAccessKept = now.containsKey(key(actingUser.getUsername()));
		if (ownAccessKept) {
			everyone.remove(key(actingUser.getUsername()));
		}
		List<AccessChangeDto> changes = new ArrayList<>();
		for (String username : everyone) {
			Access before = now.get(username);
			Access after = then.get(username);
			if (before == null) {
				changes.add(change(after, "ADDED", after.permissions(), Set.of()));
			} else if (after == null) {
				changes.add(change(before, "REMOVED", Set.of(), before.permissions()));
			} else if (!before.permissions().equals(after.permissions())) {
				changes.add(change(after, "CHANGED", minus(after.permissions(), before.permissions()),
						minus(before.permissions(), after.permissions())));
			}
		}
		changes.sort(Comparator.comparing(AccessChangeDto::name, String.CASE_INSENSITIVE_ORDER));
		return new BaselineAccessPreviewDto(changes, List.copyOf(missing), ownAccessKept);
	}

	private static AccessChangeDto change(Access who, String change, Set<String> added,
			Set<String> removed) {
		return new AccessChangeDto(who.username(), who.name() == null ? who.username() : who.name(),
				change, added.stream().map(BaselineAccessPreview::label).sorted().toList(),
				removed.stream().map(BaselineAccessPreview::label).sorted().toList());
	}

	private static Set<String> minus(Set<String> from, Set<String> what) {
		Set<String> left = new TreeSet<>(from);
		left.removeAll(what);
		return left;
	}

	/** {@code com.rreganjr.requel.project.UseCase[Edit]} reads {@code UseCase Edit}. */
	static String label(String permissionKey) {
		int bracket = permissionKey.indexOf('[');
		String type = bracket < 0 ? permissionKey : permissionKey.substring(0, bracket);
		String permission = bracket < 0 ? "" : permissionKey.substring(bracket + 1,
				permissionKey.length() - 1);
		String name = type.substring(type.lastIndexOf('.') + 1)
				.replaceAll("(?<=[a-z])(?=[A-Z])", " ");
		return (name + " " + permission).trim();
	}

	private static String key(String username) {
		return username.toLowerCase(Locale.ROOT);
	}

	private static boolean isAssistant(User user) {
		return User.ASSISTANT_USERNAME.equals(user.getUsername())
				|| user.hasRole(AssistantUserRole.class);
	}
}
