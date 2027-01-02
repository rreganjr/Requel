/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025, 2026 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.project.impl;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.Date;
import java.util.Deque;
import java.util.HashSet;
import java.util.LinkedList;
import java.util.Set;
import java.util.SortedSet;
import java.util.TreeSet;

import com.rreganjr.platform.identity.User;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorColumn;
import jakarta.persistence.DiscriminatorType;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Inheritance;
import jakarta.persistence.InheritanceType;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.Transient;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlElementRef;
import jakarta.xml.bind.annotation.XmlElementRefs;
import jakarta.xml.bind.annotation.XmlElementWrapper;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;
import jakarta.xml.bind.annotation.adapters.XmlAdapter;
import jakarta.xml.bind.annotation.adapters.XmlJavaTypeAdapter;
import org.hibernate.annotations.SQLRestriction;
import org.hibernate.annotations.SortNatural;

import com.rreganjr.nlp.dictionary.ProjectDictionaryWord;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectTeam;
import com.rreganjr.requel.project.ReportGenerator;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.impl.User2UserImplAdapter;
import com.rreganjr.requel.user.impl.UserImpl;
import com.rreganjr.requel.utils.jaxb.DateAdapter;import jakarta.validation.constraints.NotEmpty;
import com.rreganjr.validator.ValidationLimits;
import jakarta.validation.constraints.Size;

/**
 * @author ron
 */
@Entity
@Table(name = "pods", uniqueConstraints = { @UniqueConstraint(columnNames = { "type", "name" }) })
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type", discriminatorType = DiscriminatorType.STRING, length = 255)
@XmlType(namespace = "http://www.rreganjr.com/requel")
public abstract class AbstractProjectOrDomain implements ProjectOrDomain, Serializable {
	static final long serialVersionUID = 0L;

	private Long id;
	private String name;
	private String description;
	private User createdBy;
	private Date dateCreated = new Date();
	private Set<Actor> actors = new TreeSet<Actor>();
	private Set<SolutionElement> solutionElements = new java.util.LinkedHashSet<SolutionElement>();
	private Set<com.rreganjr.requel.project.ModelRelationship> modelRelationships = new java.util.LinkedHashSet<>();
	private Set<Goal> goals = new TreeSet<Goal>();
	private Set<Story> stories = new TreeSet<Story>();
	private Set<UseCase> useCases = new TreeSet<UseCase>();
	private Set<Scenario> scenarios = new TreeSet<Scenario>();
	private Set<Stakeholder> stakeholders = new TreeSet<Stakeholder>();
	private Set<ProjectTeam> teams = new TreeSet<ProjectTeam>();
	private SortedSet<GlossaryTerm> terms = new TreeSet<GlossaryTerm>();
	private SortedSet<ProjectDictionaryWord> dictionaryWords = new TreeSet<ProjectDictionaryWord>();
	private Set<ReportGenerator> reportGenerators = new TreeSet<ReportGenerator>();

	private String type;
	private int version = 1;

	protected AbstractProjectOrDomain(String type, String name, User createdBy) {
		setType(type);
		setName(name);
		setCreatedBy(createdBy);
		setDateCreated(new Date());
	}

	protected AbstractProjectOrDomain() {
		// for hibernate
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	@XmlID
	@XmlAttribute(name = "id")
	@XmlJavaTypeAdapter(IdAdapter.class)
	@Override
	public Long getId() {
		return id;
	}

	protected void setId(Long id) {
		this.id = id;
	}

	@Version
	@XmlAttribute(name = "revision", required = false)
	@Override
	public int getVersion() {
		return version;
	}

	protected void setVersion(int version) {
		this.version = version;
	}

	@Column(name = "type", insertable = false, updatable = false)
	protected String getType() {
		return type;
	}

	protected void setType(String type) {
		this.type = type;
	}

	@XmlIDREF()
	@XmlAttribute(name = "createdBy")
	@XmlJavaTypeAdapter(User2UserImplAdapter.class)
	// #323: no REFRESH cascade up to the user - a refresh reloads the entity and what it owns,
	// nothing above it (the user's roles reach every project the user is on).
	@ManyToOne(targetEntity = UserImpl.class, fetch = FetchType.LAZY)
	public User getCreatedBy() {
		return createdBy;
	}

	/**
	 * @param createdBy
	 */
	public void setCreatedBy(User createdBy) {
		this.createdBy = createdBy;
	}

	@Column(nullable = false)
	@NotEmpty(message = "a name is required.")
	@XmlElement(name = "name", namespace = "http://www.rreganjr.com/requel")
	@Size(max = ValidationLimits.ARTIFACT_NAME_MAX, message = ValidationLimits.LENGTH_MESSAGE)
	public String getName() {
		return name;
	}

	public void setName(String name) {
		this.name = name;
	}

	@XmlElement(name = "description", namespace = "http://www.rreganjr.com/requel")
	@Lob
	public String getText() {
		return description;
	}

	public void setText(String description) {
		this.description = description;
	}

	@XmlAttribute(name = "dateCreated")
	@XmlJavaTypeAdapter(DateAdapter.class)
	@Column(updatable = false)
	@Temporal(TemporalType.TIMESTAMP)
	public Date getDateCreated() {
		return dateCreated;
	}

	protected void setDateCreated(Date dateCreated) {
		this.dateCreated = dateCreated;
	}

	@XmlElementWrapper(name = "glossary", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(type = GlossaryTermImpl.class)
	@OneToMany(targetEntity = GlossaryTermImpl.class, cascade = { CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY)
	@SortNatural
	@Override
	public SortedSet<GlossaryTerm> getGlossaryTerms() {
		return terms;
	}

	protected void setGlossaryTerms(SortedSet<GlossaryTerm> terms) {
		this.terms = terms;
	}

	/**
	 * Re-sorts the glossary after a term in it was renamed. The set is sorted by name, and a
	 * renamed term sits where its old name was, so lookups through the set go wrong, and so does
	 * Hibernate's diff of it against its snapshot at flush: it deleted the join row of a term it
	 * no longer found (#348's rename adds the old name as a synonym, which dirties the set). A new
	 * set, built element by element, is in order, and Hibernate rewrites its rows from it. (Not
	 * {@code new TreeSet<>(terms)}: from a sorted set, that copies the order as it stands.)
	 */
	public void resortGlossaryTerms() {
		this.terms = new TreeSet<GlossaryTerm>(new ArrayList<GlossaryTerm>(this.terms));
	}

	/**
	 * Export carrier for this project's own spell-check dictionary (issue #313).
	 * <p>
	 * <strong>Not persistent</strong>, in the same way and for the same reason as
	 * {@code ProjectImpl.getExportTagAssignments()}: the rows live in
	 * {@code project_dictionary_words} and are written and read through
	 * {@code DictionaryRepository}, so the export command populates this from the repository
	 * immediately before marshalling, and the StAX importer reads the XML directly.
	 * <p>
	 * It was briefly a mapped, read-only {@code @OneToMany} over the same rows. That is wrong:
	 * because the words are written through the repository rather than through the collection,
	 * Hibernate's copy is only correct when the export happens to run in a session that loads the
	 * project fresh. For a project created or imported in the same transaction the collection is
	 * the empty set from the field initializer, and the export silently contains no dictionary —
	 * which is exactly what {@code ProjectXmlStreamingRoundTripIT.projectDictionaryWordsRoundTrip}
	 * caught. A transient carrier cannot go stale, because nothing reads it but the marshaller.
	 */
	@Transient
	@XmlElementWrapper(name = "dictionary", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(type = ProjectDictionaryWord.class)
	public SortedSet<ProjectDictionaryWord> getDictionaryWords() {
		return dictionaryWords;
	}

	public void setDictionaryWords(SortedSet<ProjectDictionaryWord> dictionaryWords) {
		this.dictionaryWords = dictionaryWords;
	}

	@XmlElementWrapper(name = "actors", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(type = ActorImpl.class)
	@OneToMany(targetEntity = ActorImpl.class, cascade = { CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	@SortNatural
	public Set<Actor> getActors() {
		return actors;
	}

	protected void setActors(Set<Actor> actors) {
		this.actors = actors;
	}

	/** #582: every level of the solution tree; exported nested by {@code ProjectImpl}. */
	@XmlTransient
	@OneToMany(targetEntity = SolutionElementImpl.class, cascade = { CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	public Set<SolutionElement> getSolutionElements() {
		return solutionElements;
	}

	protected void setSolutionElements(Set<SolutionElement> solutionElements) {
		this.solutionElements = solutionElements;
	}

	/** #583: the relationships; exported by {@code ProjectImpl}. */
	@XmlTransient
	@OneToMany(targetEntity = ModelRelationshipImpl.class, cascade = { CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	public Set<com.rreganjr.requel.project.ModelRelationship> getModelRelationships() {
		return modelRelationships;
	}

	protected void setModelRelationships(Set<com.rreganjr.requel.project.ModelRelationship> modelRelationships) {
		this.modelRelationships = modelRelationships;
	}

	@XmlElementWrapper(name = "goals", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(type = GoalImpl.class)
	@OneToMany(targetEntity = GoalImpl.class, cascade = { CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	@SortNatural
	public Set<Goal> getGoals() {
		return goals;
	}

	protected void setGoals(Set<Goal> goals) {
		this.goals = goals;
	}

	@XmlElementWrapper(name = "stories", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(type = StoryImpl.class)
	@OneToMany(targetEntity = StoryImpl.class, cascade = { CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	@SortNatural
	public Set<Story> getStories() {
		return stories;
	}

	protected void setStories(Set<Story> stories) {
		this.stories = stories;
	}

	@XmlElementWrapper(name = "usecases", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(type = UseCaseImpl.class)
	@OneToMany(targetEntity = UseCaseImpl.class, cascade = { CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	@SortNatural
	public Set<UseCase> getUseCases() {
		return useCases;
	}

	protected void setUseCases(Set<UseCase> useCases) {
		this.useCases = useCases;
	}

	@XmlTransient
	@OneToMany(targetEntity = ScenarioImpl.class, cascade = { CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY /*, mappedBy = "projectOrDomain" */)
	@SQLRestriction("type like '%Scenario'")
	@SortNatural
	public Set<Scenario> getScenarios() {
		return scenarios;
	}

	protected void setScenarios(Set<Scenario> scenarios) {
		this.scenarios = scenarios;
	}

	/**
	 * This is a helper for JAXB to export all the steps and scenarios at one
	 * level and scenarios to use id references to identify the steps
	 * internally. This allows for shared sub-scenarios and steps to be exported
	 * without duplication.
	 * 
	 * @return a set of all the scenarios and steps in the project
	 */
	@XmlElementWrapper(name = "scenarios", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(type = StepImpl.class)
	@Transient
	public Set<Step> getAllScenariosAndSteps() {
		Set<Step> scenariosAndSteps = new HashSet<Step>(getScenarios());
		Deque<Scenario> scenariosToExamine = new LinkedList<Scenario>(getScenarios());
		while (!scenariosToExamine.isEmpty()) {
			Scenario scenario = scenariosToExamine.pop();
			for (Step step : scenario.getSteps()) {
				scenariosAndSteps.add(step);
				if (step instanceof Scenario) {
					scenariosToExamine.add((Scenario) step);
				}
			}
		}
		return scenariosAndSteps;
	}

	@SuppressWarnings("unused")
	private void setAllScenariosAndSteps(Set<Step> steps) {
		if (steps == null) {
			return;
		}
		for (Step step : steps) {
			if (step instanceof StepImpl) {
				((StepImpl) step).setProjectOrDomain(this);
			}
			if (step instanceof Scenario) {
				getScenarios().add((Scenario) step);
			}
		}
	}

	@XmlElementWrapper(name = "stakeholders", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRefs( { @XmlElementRef(name = "user-stakeholder", type = UserStakeholderImpl.class),
			@XmlElementRef(name = "nonuser-stakeholder", type = NonUserStakeholderImpl.class) })
	@OneToMany(targetEntity = AbstractStakeholder.class, cascade = { CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	@SortNatural
	public Set<Stakeholder> getStakeholders() {
		return stakeholders;
	}

	protected void setStakeholders(Set<Stakeholder> stakeholders) {
		this.stakeholders = stakeholders;
	}

	@XmlElementWrapper(name = "teams", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(name = "team", type = ProjectTeamImpl.class)
	@OneToMany(targetEntity = ProjectTeamImpl.class, cascade = { CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	@SortNatural
	public Set<ProjectTeam> getTeams() {
		return teams;
	}

	protected void setTeams(Set<ProjectTeam> teams) {
		this.teams = teams;
	}

	@Override
	@XmlElementWrapper(name = "reports", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(name = "report", type = ReportGeneratorImpl.class)
	@OneToMany(targetEntity = ReportGeneratorImpl.class, cascade = { CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "projectOrDomain")
	@SortNatural
	public Set<ReportGenerator> getReportGenerators() {
		return reportGenerators;
	}

	protected void setReportGenerators(Set<ReportGenerator> reportGenerators) {
		this.reportGenerators = reportGenerators;
	}

	/**
	 * @return all the entities of a project or domain in a single set.
	 */
	@Override
	@Transient
	@XmlTransient
	public Set<ProjectOrDomainEntity> getProjectEntities() {
		Set<ProjectOrDomainEntity> projectEntities = new HashSet<ProjectOrDomainEntity>();
		projectEntities.addAll(getActors());
		projectEntities.addAll(getGoals());
		projectEntities.addAll(getScenarios());
		for (Scenario scenario : getScenarios()) {
			projectEntities.addAll(scenario.getSteps());
		}
		projectEntities.addAll(getStakeholders());
		projectEntities.addAll(getStories());
		projectEntities.addAll(getUseCases());
		projectEntities.addAll(getGlossaryTerms());
		projectEntities.addAll(getSolutionElements()); // #582
		projectEntities.addAll(getModelRelationships()); // #583
		projectEntities.addAll(getReportGenerators());
		projectEntities.addAll(getTeams());
		return projectEntities;
	}

	/**
	 * @return The interface of this object that is a subclass of
	 *         ProjectOrDomain, basically getting the type of domain entity of a
	 *         subclass.
	 */
	@Transient
	public Class<?> getProjectOrDomainInterface() {
		Class<?> type = getClass();
		while (AbstractProjectOrDomain.class.isAssignableFrom(type)) {
			for (Class<?> face : type.getInterfaces()) {
				if (ProjectOrDomain.class.isAssignableFrom(face)) {
					return face;
				}
			}
			type = type.getSuperclass();
		}
		throw new RuntimeException("The class " + type.getSimpleName()
				+ " is not a descendent of ProjectOrDomainEntity.");
	}

	@Override
	public String toString() {
		return getProjectOrDomainInterface().toString() + "[" + getId() + "]:" + getName();
	}

	private Integer tmpHashCode = null;

	@Override
	public int hashCode() {
		if (tmpHashCode == null) {
			if (getId() != null) {
				tmpHashCode = getId().hashCode();
			} else {
				final int prime = 31;
				int result = 1;
				result = prime * result + ((getName() == null) ? 0 : getName().hashCode());
				result = prime * result + ((getType() == null) ? 0 : getType().hashCode());
				tmpHashCode = result;
			}
		}
		return tmpHashCode.intValue();
	}

	@Override
	public boolean equals(Object obj) {
		if (this == obj) {
			return true;
		}
		if (obj == null) {
			return false;
		}
		// NOTE: getClass().equals(obj.getClass()) fails when the obj is a proxy
		if (!getClass().isAssignableFrom(obj.getClass())) {
			return false;
		}
		final AbstractProjectOrDomain other = (AbstractProjectOrDomain) obj;
		if (getName() == null) {
			if (other.getName() != null) {
				return false;
			}
		} else if (!getName().equals(other.getName())) {
			return false;
		}
		if (getType() == null) {
			if (other.getType() != null) {
				return false;
			}
		} else if (!getType().equals(other.getType())) {
			return false;
		}
		return true;
	}


	/**
	 * This is for JAXB to patchup existing persistent objects for the objects
	 * that are attached directly to this object.
	 * 
	 * @param userRepository
	 * @param defaultCreatedByUser -
	 *            the user to be set as the created by if no user is supplied.
	 * @see com.rreganjr.requel.utils.jaxb.UnmarshallerListener
	 */


	/**
	 * This class is used by JAXB to convert the id of an entity into an xml id
	 * string that will be distinct from other entity xml id strings by the use
	 * of a prefix.
	 * 
	 * @author ron
	 */
	@XmlTransient
	public static class IdAdapter extends XmlAdapter<String, Long> {
		private static final String prefix = "POD_";

		@Override
		public Long unmarshal(String id) throws Exception {
			return null; // Long.valueOf(id.substring(prefix.length()));
		}

		@Override
		public String marshal(Long id) throws Exception {
			if (id != null) {
				return prefix + id.toString();
			}
			return "";
		}
	}
}
