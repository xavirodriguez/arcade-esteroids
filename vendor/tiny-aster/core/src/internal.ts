/**
 * @packageDocumentation
 * Internal entry point for `@tiny-aster/core`.
 *
 * @remarks
 * This subpath (`@tiny-aster/core/internal`) exists only for sibling workspace
 * packages in this monorepo that need engine internals which are deliberately
 * excluded from the public barrel. It is not public API and provides no
 * stability guarantees: symbols may change or disappear without a major bump.
 *
 * Prefer the public `@tiny-aster/core` exports. Adding a symbol here requires
 * an explicit review and updating the allowlist in
 * `scripts/check-core-barrel.ts`.
 */
export { createBuilderInstance } from "./ecs/EntityBuilder";
