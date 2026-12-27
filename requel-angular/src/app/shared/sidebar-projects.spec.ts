import { ProjectDto } from '../models/project';
import { STALENESS_MONTHS, STALENESS_OPTIONS } from '../models/preferences';
import { sidebarProjects } from './sidebar-projects';

const project = (name: string, lastActivityAt?: string | null) => ({ name, lastActivityAt }) as ProjectDto;
const names = (projects: ProjectDto[], limit: number, staleness: string, open: string | null = null, now?: Date) =>
  sidebarProjects(projects, { sidebarProjectLimit: limit, sidebarProjectStaleness: staleness }, open, now).map(p => p.name);

describe('sidebarProjects (#678)', () => {
  const NOW = new Date(2026, 11, 26, 17, 30);
  const PROJECTS = [
    project('Archive', '2024-01-05T10:00:00.000+00:00'),
    project('Billing', '2026-12-20T10:00:00.000+00:00'),
    project('Claims', '2026-12-26T10:00:00.000+00:00'),
    project('Docks', '2026-10-01T10:00:00.000+00:00'),
  ];

  it('has the last changed first', () => {
    expect(names(PROJECTS, 10, 'ALWAYS', null, NOW)).toEqual(['Claims', 'Billing', 'Docks', 'Archive']);
  });

  it('has no more than the maximum, and doesn\'t count the inactive ones towards it', () => {
    expect(names(PROJECTS, 2, 'ALWAYS', null, NOW)).toEqual(['Claims', 'Billing']);
    expect(names(PROJECTS, 3, 'ONE_MONTH', null, NOW)).toEqual(['Claims', 'Billing']);
  });

  it('lists the open project as well as the maximum, in its place', () => {
    expect(names(PROJECTS, 1, 'ONE_MONTH', 'Archive', NOW)).toEqual(['Claims', 'Archive']);
    expect(names(PROJECTS, 2, 'ALWAYS', 'Billing', NOW)).toEqual(['Claims', 'Billing']);
    expect(names(PROJECTS, 1, 'ALWAYS', 'Not one of mine', NOW)).toEqual(['Claims']);
  });

  it('keeps projects changed at the same time in the order they came', () => {
    const at = '2026-12-26T10:00:00.000+00:00';
    expect(names([project('A', at), project('B', at), project('C', at)], 2, 'ALWAYS', null, NOW)).toEqual(['A', 'B']);
  });

  it('puts one without a date last, and doesn\'t take it for inactive', () => {
    expect(names([project('Undated'), project('Null', null), ...PROJECTS], 10, 'THREE_MONTHS', null, NOW))
      .toEqual(['Claims', 'Billing', 'Docks', 'Undated', 'Null']);
  });

  it.each([
    ['ONE_MONTH', new Date(2026, 10, 26, 17, 30)],
    ['THREE_MONTHS', new Date(2026, 8, 26, 17, 30)],
    ['SIX_MONTHS', new Date(2026, 5, 26, 17, 30)],
    ['NINE_MONTHS', new Date(2026, 2, 26, 17, 30)],
    ['TWELVE_MONTHS', new Date(2025, 11, 26, 17, 30)],
  ])('hides a project after %s', (staleness, limit) => {
    const at = (offset: number) => project('P', new Date(limit.getTime() + offset).toISOString());
    expect(names([at(0)], 10, staleness, null, NOW)).toEqual(['P']);
    expect(names([at(-1)], 10, staleness, null, NOW)).toEqual([]);
  });

  it('counts back from the end of a month to the end of a shorter one', () => {
    const may31 = new Date(2026, 4, 31, 12);
    const at = (d: Date) => [project('P', d.toISOString())];
    expect(names(at(new Date(2026, 1, 28, 12)), 10, 'THREE_MONTHS', null, may31)).toEqual(['P']);
    expect(names(at(new Date(2026, 1, 28, 11)), 10, 'THREE_MONTHS', null, may31)).toEqual([]);
  });

  it('knows how long each option on the Preferences tab is', () => {
    for (const { label, value } of STALENESS_OPTIONS) {
      expect(STALENESS_MONTHS[value], value).toBe(value === 'ALWAYS' ? undefined : parseInt(label, 10));
    }
  });
});
