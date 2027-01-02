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
package com.rreganjr.repository.jpa;

import java.util.Iterator;
import java.util.function.Consumer;

import org.hibernate.cache.spi.access.CollectionDataAccess;
import org.hibernate.collection.spi.CollectionInitializerProducer;
import org.hibernate.collection.spi.CollectionSemantics;
import org.hibernate.collection.spi.PersistentCollection;
import org.hibernate.engine.spi.SharedSessionContractImplementor;
import org.hibernate.mapping.Collection;
import org.hibernate.metamodel.CollectionClassification;
import org.hibernate.metamodel.mapping.PluralAttributeMapping;
import org.hibernate.metamodel.spi.RuntimeModelCreationContext;
import org.hibernate.persister.collection.BasicCollectionPersister;
import org.hibernate.persister.collection.CollectionPersister;
import org.hibernate.spi.NavigablePath;
import org.hibernate.sql.results.graph.DomainResultCreationState;
import org.hibernate.sql.results.graph.Fetch;
import org.hibernate.sql.results.graph.FetchParent;

/**
 * #705: loads the elements of a {@code @ManyToAny} collection one by one, as Hibernate 6 did.
 *
 * <p>Hibernate 7.4 joins every type the collection may hold into the select that reads it. For
 * Requel that is a select of 76 to 406 tables, and MySQL refuses one of more than 61. A scenario
 * read that way also comes back with {@code null} instead of its steps.
 * {@code JoinedDiscriminatedEntityFetch} has no setting to turn it off, so this asks for the element
 * without selecting it, and Hibernate then reads the link rows and loads each element by its id.</p>
 */
public class AnyCollectionPersister extends BasicCollectionPersister {

	public AnyCollectionPersister(Collection collectionBinding, CollectionDataAccess cacheAccessStrategy,
			RuntimeModelCreationContext creationContext) {
		super(collectionBinding, cacheAccessStrategy, creationContext);
	}

	@Override
	public CollectionSemantics<?, ?> getCollectionSemantics() {
		return new SeparateElements<>(super.getCollectionSemantics());
	}

	/** The collection's own semantics, apart from how its elements are fetched. */
	private record SeparateElements<C, E>(CollectionSemantics<C, E> own) implements CollectionSemantics<C, E> {

		@Override
		public CollectionInitializerProducer createInitializerProducer(NavigablePath navigablePath,
				PluralAttributeMapping attributeMapping, FetchParent fetchParent, boolean selected,
				String resultVariable, Fetch indexFetch, Fetch elementFetch,
				DomainResultCreationState creationState) {
			return own.createInitializerProducer(navigablePath, attributeMapping, fetchParent, false,
					resultVariable, indexFetch, elementFetch, creationState);
		}

		@Override
		public CollectionClassification getCollectionClassification() {
			return own.getCollectionClassification();
		}

		@Override
		public Class<?> getCollectionJavaType() {
			return own.getCollectionJavaType();
		}

		@Override
		public C instantiateRaw(int anticipatedSize, CollectionPersister collectionDescriptor) {
			return own.instantiateRaw(anticipatedSize, collectionDescriptor);
		}

		@Override
		public Iterator<E> getElementIterator(C rawCollection) {
			return own.getElementIterator(rawCollection);
		}

		@Override
		public void visitElements(C rawCollection, Consumer<? super E> action) {
			own.visitElements(rawCollection, action);
		}

		@Override
		public PersistentCollection<E> instantiateWrapper(Object key, CollectionPersister collectionDescriptor,
				SharedSessionContractImplementor session) {
			return own.instantiateWrapper(key, collectionDescriptor, session);
		}

		@Override
		public PersistentCollection<E> wrap(C rawCollection, CollectionPersister collectionDescriptor,
				SharedSessionContractImplementor session) {
			return own.wrap(rawCollection, collectionDescriptor, session);
		}
	}
}
