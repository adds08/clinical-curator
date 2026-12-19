/**
 * Legacy MediSense theme adapter retained during the D02–D04 migration.
 * Existing screens continue to import `@/theme/tokens`; new screens and
 * shared primitives import `@/theme/tokens.generated` so both can coexist
 * until the final migration task removes the legacy imports.
 */
export { Font, Tk, TkText, shadow } from './tokens';
