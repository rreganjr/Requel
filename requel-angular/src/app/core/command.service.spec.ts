import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { CommandService, isNetworkError, isStaleVersion, refusalMessage } from './command.service';
import { CommandResult } from '../models/command';
import { EventStreamService } from './event-stream.service';
import { PermissionService } from './permission.service';

describe('CommandService', () => {
  let service: CommandService;
  let httpMock: HttpTestingController;
  let sessionId: string | null;

  let permissions: { refresh: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    sessionId = null;
    permissions = { refresh: vi.fn().mockResolvedValue(undefined) };
    const eventStreamStub = { sessionId: () => sessionId };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: EventStreamService, useValue: eventStreamStub },
        { provide: PermissionService, useValue: permissions }
      ]
    });
    service = TestBed.inject(CommandService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('execute() posts to /api/commands/{type} and returns the result', async () => {
    const mockResult: CommandResult = {
      success: true, entityType: 'EditGoal', entity: { id: 1 }, error: null, violations: null
    };
    const promise = service.execute('EditGoal', { name: 'My Goal' });
    const req = httpMock.expectOne('/api/commands/EditGoal');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'My Goal' });
    req.flush(mockResult);
    const result = await promise;
    expect(result.success).toBe(true);
    expect(result.entityType).toBe('EditGoal');
  });

  it('#609: a 403 reloads the project permissions; other failures do not', async () => {
    const refused = service.execute('ApproveGoal', { goalId: 1 });
    httpMock.expectOne('/api/commands/ApproveGoal').flush({ success: false, entityType: 'ApproveGoal',
      entity: null, error: 'Requires stakeholder permission: Goal[Approve]', violations: null },
      { status: 403, statusText: 'Forbidden' });
    expect((await refused).status).toBe(403);
    expect(permissions.refresh).toHaveBeenCalledTimes(1);

    const invalid = service.execute('EditGoal', {});
    httpMock.expectOne('/api/commands/EditGoal').flush({ message: 'bad' }, { status: 400, statusText: 'Bad Request' });
    await invalid;
    expect(permissions.refresh).toHaveBeenCalledTimes(1);
  });

  it('execute() returns structured error when server replies with CommandResult failure body', async () => {
    const errorBody: CommandResult = {
      success: false, entityType: 'EditGoal', entity: null,
      error: 'Name already exists', violations: null
    };
    const promise = service.execute('EditGoal', { name: 'Dup' });
    const req = httpMock.expectOne('/api/commands/EditGoal');
    req.flush(errorBody, { status: 409, statusText: 'Conflict' });
    const result = await promise;
    expect(result.success).toBe(false);
    expect(result.error).toBe('Name already exists');
  });

  it('execute() carries the error code, so a stale version is told apart from a conflict (#482)',
    async () => {
      const stale = service.execute('EditGoal', {});
      httpMock.expectOne('/api/commands/EditGoal').flush(
        { error: 'STALE_VERSION', message: 'Goal was changed', timestamp: '' },
        { status: 409, statusText: 'Conflict' });
      const staleResult = await stale;
      expect(staleResult.code).toBe('STALE_VERSION');
      expect(isStaleVersion(staleResult)).toBe(true);

      const taken = service.execute('EditGoal', {});
      httpMock.expectOne('/api/commands/EditGoal').flush(
        { error: 'CONFLICT', message: 'The name conflicts with an existing Goal', timestamp: '' },
        { status: 409, statusText: 'Conflict' });
      const takenResult = await taken;
      expect(isStaleVersion(takenResult)).toBe(false);
      expect(takenResult.error).toBe('The name conflicts with an existing Goal');
    });

  it('execute() wraps plain ErrorResponse into CommandResult on HTTP error', async () => {
    const promise = service.execute('EditGoal', {});
    const req = httpMock.expectOne('/api/commands/EditGoal');
    req.flush({ error: 'Bad Request', message: 'Invalid input', timestamp: '' }, { status: 400, statusText: 'Bad Request' });
    const result = await promise;
    expect(result.success).toBe(false);
    expect(result.error).toBe('Invalid input');
  });

  it('execute() with empty body still posts to the endpoint', async () => {
    const promise = service.execute('DeleteGoal');
    const req = httpMock.expectOne('/api/commands/DeleteGoal');
    req.flush({ success: true, entityType: 'DeleteGoal', entity: null, error: null, violations: null });
    const result = await promise;
    expect(result.success).toBe(true);
  });

  it('execute() sends the X-Session-Id header when a stream session exists', async () => {
    sessionId = 'sess-xyz';
    const promise = service.execute('EditGoal', { name: 'x' });
    const req = httpMock.expectOne('/api/commands/EditGoal');
    expect(req.request.headers.get('X-Session-Id')).toBe('sess-xyz');
    req.flush({ success: true, entityType: 'EditGoal', entity: null, error: null, violations: null });
    await promise;
  });

  it('execute() omits the X-Session-Id header when no stream session is open', async () => {
    sessionId = null;
    const promise = service.execute('EditGoal', { name: 'x' });
    const req = httpMock.expectOne('/api/commands/EditGoal');
    expect(req.request.headers.has('X-Session-Id')).toBe(false);
    req.flush({ success: true, entityType: 'EditGoal', entity: null, error: null, violations: null });
    await promise;
  });

  it('execute() reports a transport failure as a retryable network error (status 0)', async () => {
    const promise = service.execute('EditGoal', { name: 'x' });
    const req = httpMock.expectOne('/api/commands/EditGoal');
    req.error(new ProgressEvent('error'));
    const result = await promise;
    expect(result.success).toBe(false);
    expect(result.status).toBe(0);
    expect(isNetworkError(result)).toBe(true);
  });

  describe('isNetworkError()', () => {
    const base: CommandResult = {
      success: false, entityType: 'X', entity: null, error: 'e', violations: null,
    };
    it('is true only when status is 0 (no HTTP response)', () => {
      expect(isNetworkError({ ...base, status: 0 })).toBe(true);
    });
    it('is false for a 409 conflict', () => {
      expect(isNetworkError({ ...base, status: 409 })).toBe(false);
    });
    it('is false for a server body failure with no status', () => {
      expect(isNetworkError({ ...base })).toBe(false);
    });
    it('is false for a success result', () => {
      expect(isNetworkError({
        success: true, entityType: 'X', entity: {}, error: null, violations: null,
      })).toBe(false);
    });
  });

  describe('refusalMessage (#486)', () => {
    it('shows field-less violations in place of the generic "Validation failed"', () => {
      expect(refusalMessage({ success: false, entityType: 'DeleteScenario', entity: null,
        error: 'Validation failed', violations: [
          { field: 'scenarioId', message: 'validation failed: "Main" is the primary scenario.' },
          { field: null, message: 'Another reason.' }] }, 'Delete failed.'))
        .toBe('"Main" is the primary scenario. Another reason.');
    });

    it('keeps a specific error, and falls back when there is nothing', () => {
      expect(refusalMessage({ success: false, entityType: 'X', entity: null,
        error: 'You do not have permission.', violations: [{ field: 'a', message: 'b' }] }, 'Delete failed.'))
        .toBe('You do not have permission.');
      expect(refusalMessage({ success: false, entityType: 'X', entity: null, error: null,
        violations: null }, 'Delete failed.')).toBe('Delete failed.');
    });
  });
});
