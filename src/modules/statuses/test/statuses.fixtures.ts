import type { WorkflowStatus } from '@prisma/client';
import { statusScopes } from '../constants/statuses.const.js';
import type { CreateEditableStatusRequest } from '../types/requests/statuses.request.types.js';

export function makeStatus(overrides: Partial<WorkflowStatus> = {}): WorkflowStatus {
    return {
        id: 1,
        scope: statusScopes.shortage,
        code: 'CUSTOM_TEST',
        label: 'Do realizacji',
        color: '#64748b',
        icon: null,
        sortOrder: 0,
        isDefault: false,
        isCutStatus: false,
        isTerminal: false,
        isArchiveStatus: false,
        active: true,
        departmentId: null,
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
        updatedAt: new Date('2026-01-02T10:00:00.000Z'),
        ...overrides,
    };
}

export function makeCreateInput(overrides: Partial<CreateEditableStatusRequest> = {}): CreateEditableStatusRequest {
    return {
        scope: statusScopes.shortage,
        label: 'Nowy status',
        color: '#64748b',
        sortOrder: 0,
        active: true,
        ...overrides,
    };
}
