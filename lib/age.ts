import { BIRTH } from "./config";

/** Age in whole years on `date`, from birth year and month only. */
export function ageOn(date: Date): number {
    const month = date.getMonth() + 1;
    return date.getFullYear() - BIRTH.year - (month < BIRTH.month ? 1 : 0);
}
