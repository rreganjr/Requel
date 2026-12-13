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
package com.rreganjr.requel.utils;

import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.Date;

import com.rreganjr.platform.ApplicationException;

/**
 * helper functions for working with dates.
 * 
 * @author ron
 */
public class DateUtils {

	private DateUtils() {
	}

	public static final DateFormat standardDateAndTime = new SimpleDateFormat(
			"yyyy-MM-dd'T'HH:mm:ss");
	public static final DateFormat standardDate = new SimpleDateFormat("yyyy-MM-dd");

	/**
	 * Try to parse the supplied dateString as a date or datetime and if it
	 * can't be parsed throw an exception.
	 * 
	 * @param dateString
	 * @return
	 * @throws ApplicationException -
	 *             if the supplied dateString can't be parsed.
	 */
	public static Date parseDate(String dateString) throws ApplicationException {
		return parseDateOrDefault(dateString, null);
	}

	/**
	 * Try to parse the supplied dateString as a date or datetime and if it
	 * can't be parsed return the defaultValue date.
	 * 
	 * @param dateString
	 * @param defaultValue
	 * @return
	 */
	public static Date parseDateOrDefault(String dateString, Date defaultValue) {
		for (DateFormat dateFormat : new DateFormat[] { standardDate, standardDateAndTime }) {
			try {
				return dateFormat.parse(dateString);
			} catch (Exception e) {
			}
		}
		if (defaultValue != null) {
			return defaultValue;
		}
		throw ApplicationException.unsupportedDateString(dateString);
	}
}
