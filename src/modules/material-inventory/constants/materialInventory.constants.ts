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
