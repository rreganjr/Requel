# #645 Domain bundles for model elements, relationships, and stakeholders without accounts implementation plan

https://github.com/rreganjr/Requel/issues/645

Target release **2.3**. Base implementation on `release/2.3`. Part 2 of 4 of the Domains epic [#637](https://github.com/rreganjr/Requel/issues/637). The overall design is in [637-domains-redesign-plan.md](637-domains-redesign-plan.md). This plan carries the parts this ticket delivers.

## Summary

Let a domain's starter set and answer bundles carry solution model elements, their relationships, and stakeholders without accounts, so a domain can seed the solution side of a project and the people it concerns.

## Scope

- Reuse the existing goal, actor, story, use case, scenario, and glossary item shapes. An actor item carries the Person or System kind that #611 adds to the domain format. A scenario carries its steps. Extend the domain format, read models, and bundle copier for solution model elements and their relationships and for stakeholders without accounts. Use normal project creation and matching rules and ensure each relationship has eligible endpoints when its bundle is applied. A stakeholder added from a domain is a project record without an account assignment. Check the applicable type and issue permissions before changing the project.
- Reuse `ApplyDomainOptionPosition` and the existing resolution command for fixed choices. Apply the chosen bundle and follow-up questions in the project through the existing transaction and provenance mechanisms. Preserve existing handling of related items and scenario differences when items match.

## Verification

- Exercise both fixed question types, shared bundle items, nested follow-ups, scenario dependencies, model relationships, and stakeholders without accounts. Exercise user permissions and confirm a refused bundle leaves the project consistent.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Three new item types in the domain format:** solution elements (systems, containers, components, modules, with their hierarchy), model relationships, and stakeholders without accounts. All are optional elements, so existing domain files load unchanged.
2. **They work in the starter set and in answer bundles,** through the existing bundle copier and `ApplyDomainOptionPosition`.
3. **A relationship's two ends must resolve when its bundle is applied:** in the same bundle, in the starter set, or already in the project. `DomainFileChecker` refuses a file whose relationship points at nothing in the domain.
4. **Matching follows the existing rules for each type.** An item that already exists in the project is matched, not duplicated: a solution element by name and kind under its parent, a stakeholder by name, a relationship by its two ends and description.
5. **A stakeholder from a domain is a record without an account.** Applying a domain never creates a user or grants a permission.
6. **Actor items carry the Person or System kind from #611.**
7. **Applying a bundle checks the edit permission for each item type it adds.** A refused bundle changes nothing.
8. **Server only. No migration.** The gate is `mvn clean verify`.

## Out of scope

- A new version of the bundled Web Application domain that uses the new types.
- The domain editor (#646) and the preview's rendering of the new types beyond listing them (#644 lists by type).
- Project users and permissions as domain content.

## Risks

- **The domain format has outside readers:** `requel domain validate` and hand-written domain files. Every addition is optional, and `doc/guides/DOMAINS.md` documents each one with an example.
- **Hierarchy and order.** A container needs its system, and a relationship needs both ends, so the copier must create parents and ends first. The test applies a bundle whose items are listed out of order.
- **Matching a relationship** is the least obvious rule. State it in `DOMAINS.md` and test a second apply that adds nothing.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| The format, read models, and bundle copier support solution elements, relationships, and stakeholders without accounts, in the starter set and in answer bundles | `DomainLoaderIT` and `DomainOptionApplyIT` with all three types in both places |
| Each relationship has eligible endpoints when applied; a refused bundle leaves the project consistent | `DomainFileCheckerTest` for a dangling end; a refused apply asserts no rows added |
| A stakeholder added from a domain has no account assignment | `AddDomainIT` asserting no user and no permissions |
| Actor items carry the kind from #611 | Loader test for a System actor item |
| `requel domain validate`, XML loading, and `DOMAINS.md` cover the new types; existing files load unchanged | CLI validate tests; the existing domain files through `DomainLoaderIT` |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026, when #637 was split.

- **Lands after:** #611 (actor kind in the domain format) and #631 (labels for stakeholders without accounts).
- **Hands off to:** #646 authors these item types. #647 maps an answer to a stakeholder without an account.
- **Touches:** Backend only: `domain-format` (`domain.xsd`, `DomainFileChecker`), the loader, the read models, and the bundle copier, plus `doc/guides/DOMAINS.md`. The gate is `mvn clean verify`. No migration expected: stakeholders, solution elements, and model relationships already belong to a project or a domain (`projectordomain_id`), and `domain_option_entities.entity_type` is a `varchar(20)` that fits the new type names.
- **Existing Playwright coverage to update in the same PR:** None. Extend `DomainLoaderIT`, `AddDomainIT`, and `DomainOptionApplyIT`.
- **Still to write before coding:** nothing.
