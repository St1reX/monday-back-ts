import type { Department } from '@prisma/client';
import moment from '../../../shared/utils/date/formatDate.js';
import type { DepartmentWithSettings } from '../repository/departments.repository.js';
import type { DepartmentResponse } from '../types/responses/departments.response.types.js';
import type { DepartmentSettingsResponse } from '../types/responses/departments.response.types.js';

export function toDepartmentResponse(
    department: Department,
): DepartmentResponse {
    return {
        id: department.id,
        slug: department.slug,
        name: department.name,
        shortcut: department.shortcut,
        color: department.color,
        active: department.active === 1,
        autoCreatePrintJobForShortage: department.autoCreatePrintJobForShortage,
        createdAt: moment(department.createdAt).toISOString(),
        updatedAt: moment(department.updatedAt).toISOString(),
    };
}

export function toDepartmentSettingsResponse(
    department: DepartmentWithSettings,
): DepartmentSettingsResponse {
    return {
        id: department.id,
        slug: department.slug,
        name: department.name,
        shortcut: department.shortcut,
        color: department.color,
        active: department.active === 1,
        notificationRecipientUserId: department.notificationRecipientUserId,
        notificationRecipient: department.notificationRecipient,
        defaultPrintClientId: department.defaultPrintClientId,
        defaultPrintClient: department.defaultPrintClient,
        overrideShortageQuantityWithMoq: department.overrideShortageQuantityWithMoq,
        autoCreatePrintJobForShortage: department.autoCreatePrintJobForShortage,
        cuttingPalletStatusId: department.cuttingPalletStatusId,
        cuttingPalletStatus: department.cuttingPalletStatus,
        updatedAt: moment(department.updatedAt).toISOString(),
    };
}
