import { SheetRollMachine } from '@prisma/client';

export const materialRollMachines = {
    laser: SheetRollMachine.Laser,
    largeGuillotine: SheetRollMachine.GilotynaDuza,
    smallGuillotine: SheetRollMachine.GilotynaMala,
} as const;

export const materialRollMachineValues = [
    materialRollMachines.laser,
    materialRollMachines.largeGuillotine,
    materialRollMachines.smallGuillotine,
] as const;

export const materialRollAutomaticLaserRules = [
    {
        laserName: 'Laser Kamionka',
        minimumWidth: 1100,
        maximumWidth: 1400,
        maximumHardness: 5,
    },
    {
        laserName: 'Laser Groszek Tomek',
        minimumWidth: 1400,
        maximumWidth: 1560,
        maximumHardness: 5,
    },
] as const;

export const defaultMaterialRollLaserName = 'Laser Groszek';

export function getAutomaticMaterialRollLaserName(width: number, hardness: number): string {
    const matchingRule = materialRollAutomaticLaserRules.find(
        (rule) =>
            width >= rule.minimumWidth &&
            width <= rule.maximumWidth &&
            hardness <= rule.maximumHardness,
    );

    return matchingRule?.laserName ?? defaultMaterialRollLaserName;
}
