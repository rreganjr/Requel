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
package com.rreganjr.requel.user.impl;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Iterator;
import java.util.List;

import com.rreganjr.TestCase;

import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.UserSet;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * @author ron
 */
public class UserCollectionImplTest extends TestCase {

	@Test
	public void testConstruction() {
		Collection<User> init = new ArrayList<User>(5);

		init.add(new TestUserImpl(1L, "aaaaa"));
		init.add(new TestUserImpl(2L, "bbbbb"));
		init.add(new TestUserImpl(3L, "ccccc"));
		init.add(new TestUserImpl(4L, "ddddd"));
		init.add(new TestUserImpl(5L, "eeeee"));
		UserSet users = new UserSetImpl(init);
		TestCase.assertEquals(init, users);
		assertTrue(users.contains(new TestUserImpl(1L, "aaaaa")));
		assertTrue(users.contains(new TestUserImpl(2L, "bbbbb")));
		assertTrue(users.contains(new TestUserImpl(3L, "ccccc")));
		assertTrue(users.contains(new TestUserImpl(4L, "ddddd")));
		assertTrue(users.contains(new TestUserImpl(5L, "eeeee")));
	}

	@Test
	public void testInvalidConstruction() {
		assertThrows(Exception.class, () -> {
			Collection<User> init = new ArrayList<User>(5);

			init.add(new TestUserImpl(1L, "aaaaa"));
			init.add(new TestUserImpl(2L, "bbbbb"));
			init.add(new TestUserImpl(3L, "ccccc"));
			init.add(new TestUserImpl(4L, "ddddd"));
			init.add(new TestUserImpl(5L, "eeeee"));
			init.add(new TestUserImpl(6L, "aaaaa"));
			new UserSetImpl(init);
		});
	}

	@Test
	public void testEditedUsers() {
		Collection<User> init = new ArrayList<User>(5);

		init.add(new TestUserImpl(1L, "aaaaa"));
		init.add(new TestUserImpl(2L, "bbbbb"));
		init.add(new TestUserImpl(3L, "ccccc"));
		init.add(new TestUserImpl(4L, "ddddd"));
		init.add(new TestUserImpl(5L, "eeeee"));
		UserSet users = new UserSetImpl(init);
		TestCase.assertEquals(init, users);

		// simulate detecting user with changed username
		assertTrue(users.contains(new TestUserImpl(1L, "xxxxx")));

		// this should replace the old entry with username "aaaaa"
		users.add(new TestUserImpl(1L, "xxxxx"));
		assertFalse(users.contains(new TestUserImpl(99L, "aaaaa")));
	}

	/**
	 * the iterator should return users in order by username.
	 */
	@Test
	public void testIterator() {
		Collection<User> init = new ArrayList<User>(5);

		init.add(new TestUserImpl(4L, "ddddd"));
		init.add(new TestUserImpl(2L, "bbbbb"));
		init.add(new TestUserImpl(5L, "eeeee"));
		init.add(new TestUserImpl(3L, "ccccc"));
		init.add(new TestUserImpl(1L, "aaaaa"));
		UserSet users = new UserSetImpl(init);
		Iterator<User> iter = users.iterator();
		assertEquals(new TestUserImpl(1L, "aaaaa"), iter.next());
		assertEquals(new TestUserImpl(2L, "bbbbb"), iter.next());
		assertEquals(new TestUserImpl(3L, "ccccc"), iter.next());
		assertEquals(new TestUserImpl(4L, "ddddd"), iter.next());
		assertEquals(new TestUserImpl(5L, "eeeee"), iter.next());
	}

	/** #565: addAll used to stop adding after the first user it added. */
	@Test
	public void testAddAllAddsEveryUser() {
		UserSet users = new UserSetImpl();
		assertTrue(users.isEmpty());
		assertTrue(users.addAll(List.of(new TestUserImpl(1L, "aaaaa"),
				new TestUserImpl(2L, "bbbbb"), new TestUserImpl(3L, "ccccc"))));
		assertEquals(3, users.size());
		assertTrue(users.containsAll(List.of(new TestUserImpl(2L, "bbbbb"),
				new TestUserImpl(3L, "ccccc"))));
		assertFalse(users.containsAll(List.of(new TestUserImpl(2L, "bbbbb"),
				new TestUserImpl(9L, "zzzzz"))));
		assertFalse(users.contains("aaaaa"));
		assertEquals(3, users.toArray().length);
		assertEquals(3, users.toArray(new User[0]).length);
	}

	/** #565: removeAll used to stop removing after the first user it removed. */
	@Test
	public void testRemoveAllRemovesEveryUser() {
		UserSet users = fiveUsers();
		assertTrue(users.removeAll(List.of(new TestUserImpl(1L, "aaaaa"),
				new TestUserImpl(3L, "ccccc"), new TestUserImpl(5L, "eeeee"))));
		assertEquals(2, users.size());
		assertFalse(users.contains(new TestUserImpl(5L, "eeeee")));
		assertFalse(users.removeAll(List.of(new TestUserImpl(9L, "zzzzz"))));
		assertFalse(users.remove("bbbbb"));
		assertTrue(users.remove(new TestUserImpl(2L, "bbbbb")));
		assertEquals(List.of(new TestUserImpl(4L, "ddddd")), List.copyOf(users));
	}

	@Test
	public void testRetainAllAndClear() {
		UserSet users = fiveUsers();
		assertTrue(users.retainAll(List.of(new TestUserImpl(2L, "bbbbb"),
				new TestUserImpl(4L, "ddddd"))));
		assertEquals(2, users.size());
		assertFalse(users.contains(new TestUserImpl(1L, "aaaaa")));
		assertFalse(users.retainAll(List.of(new TestUserImpl(2L, "bbbbb"),
				new TestUserImpl(4L, "ddddd"))));
		users.clear();
		assertTrue(users.isEmpty());
		assertFalse(users.iterator().hasNext());
	}

	@Test
	public void testAddingAnotherUserWithATakenNameIsRefused() {
		UserSet users = fiveUsers();
		assertThrows(IllegalArgumentException.class,
				() -> users.add(new TestUserImpl(6L, "aaaaa")));
		assertFalse(users.add(new TestUserImpl(1L, "aaaaa")));
	}

	private static UserSet fiveUsers() {
		Collection<User> init = new ArrayList<User>(5);
		init.add(new TestUserImpl(1L, "aaaaa"));
		init.add(new TestUserImpl(2L, "bbbbb"));
		init.add(new TestUserImpl(3L, "ccccc"));
		init.add(new TestUserImpl(4L, "ddddd"));
		init.add(new TestUserImpl(5L, "eeeee"));
		return new UserSetImpl(init);
	}

	private static class TestUserImpl extends UserImpl {
		protected TestUserImpl(Long id, String username) {
			super();
			setUsername(username);
			setId(id);
		}

		@Override
		public String toString() {
			return "User[" + getId() + "]: " + getUsername();
		}
	}
}
