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
package com.rreganjr.requel.user.impl;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.user.UserRolePermission;

/**
 * Issue #565: organizations, roles and role permissions are the same one when they share an id,
 * or else a name; sets of them, and a user's roles, rely on it.
 */
class UserIdentityEqualityTest {

    @Test
    void organizationsWithTheSameIdOrNameAreEqual() {
        OrganizationImpl acme = new OrganizationImpl("Acme");
        OrganizationImpl sameName = new OrganizationImpl("Acme");
        OrganizationImpl other = new OrganizationImpl("Globex");

        assertThat(acme).isEqualTo(acme).isEqualTo(sameName).isNotEqualTo(other)
                .isNotEqualTo(null).isNotEqualTo("Acme");
        assertThat(acme.hashCode()).isEqualTo(sameName.hashCode());
        assertThat(acme.compareTo(other)).isNegative();
        assertThat(new OrganizationImpl()).isEqualTo(new OrganizationImpl()).isNotEqualTo(acme);
        assertThat(acme).isNotEqualTo(new OrganizationImpl());

        OrganizationImpl renamed = new OrganizationImpl("Acme Corp");
        renamed.setId(5L);
        OrganizationImpl stored = new OrganizationImpl("Acme");
        stored.setId(5L);
        assertThat(renamed).isEqualTo(stored);
        assertThat(renamed.hashCode()).isEqualTo(Long.valueOf(5L).hashCode());
        assertThat(renamed.toString()).endsWith("[5]: Acme Corp");
    }

    @Test
    void rolePermissionsWithTheSameNameAreEqualWhateverTheirRole() {
        JpaUserRolePermission create = new JpaUserRolePermission(SystemAdminUserRole.class,
                "create");
        JpaUserRolePermission copy = new JpaUserRolePermission(create);
        JpaUserRolePermission delete = new JpaUserRolePermission(SystemAdminUserRole.class,
                "delete");

        assertThat(copy.getUserRoleTypeName()).isEqualTo(SystemAdminUserRole.class.getName());
        assertThat(create).isEqualTo(create).isEqualTo(copy).isNotEqualTo(delete)
                .isNotEqualTo(null).isNotEqualTo("create")
                .isEqualTo(new JpaUserRolePermission(AssistantUserRole.class, "create"));
        assertThat(create.compareTo(delete)).isNegative();
        assertThat(create.compareTo(copy)).isZero();

        create.setId(9L);
        JpaUserRolePermission stored = new JpaUserRolePermission(create);
        assertThat(stored.getId()).isEqualTo(9L);
        assertThat(stored.compareTo(create)).isZero();
        assertThat(new JpaUserRolePermission()).isEqualTo(new JpaUserRolePermission())
                .isNotEqualTo(create);

        UserRolePermission foreign = new UserRolePermission() {
            @Override
            public String getName() {
                return "create";
            }

            @Override
            public String getUserRoleTypeName() {
                return "elsewhere";
            }

            @Override
            public int compareTo(UserRolePermission o) {
                return getName().compareTo(o.getName());
            }
        };
        assertThat(delete.equals(foreign)).isFalse();
        assertThat(new JpaUserRolePermission(foreign).getName()).isEqualTo("create");
        assertThat(new JpaUserRolePermission(SystemAdminUserRole.class, "create").equals(foreign))
                .isTrue();
    }

    @Test
    void rolesOfTheSameTypeAreEqualAndOfAnotherTypeAreNot() {
        SystemAdminUserRole admin = new SystemAdminUserRole();
        AssistantUserRole assistant = new AssistantUserRole();

        assertThat(admin).isEqualTo(admin).isEqualTo(new SystemAdminUserRole())
                .isNotEqualTo(assistant).isNotEqualTo(null).isNotEqualTo("admin");
        SystemAdminUserRole stored = new SystemAdminUserRole();
        stored.setId(3L);
        SystemAdminUserRole sameRow = new SystemAdminUserRole();
        sameRow.setId(3L);
        assertThat(stored).isEqualTo(sameRow);
    }
}
