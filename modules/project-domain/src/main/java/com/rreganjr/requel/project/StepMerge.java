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
package com.rreganjr.requel.project;

/**
 * #613: one merge of two steps in a row, by the steps' names: the first step takes
 * {@code proposedName} and the second leaves the scenario. In a list, a merge can build on the one
 * before it, by expecting the name that one gives its first step.
 *
 * @param proposedName the merged name the first step takes
 * @param expectedName the first step's name
 * @param expectedSecondName the second step's name; it must follow the first
 */
public record StepMerge(String proposedName, String expectedName, String expectedSecondName) {
}
