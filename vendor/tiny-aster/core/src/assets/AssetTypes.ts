import { z } from "zod";

/**
 * Source accepted when locating or loading an asset across platform providers.
 *
 * @remarks
 * - `string`: URL, relative path, or bundled asset lookup key.
 * - `number`: bundler module ID produced by `require()` (native/Expo providers).
 * - object: descriptor carrying one or more locators (`uri`, `localUri`, `src`,
 *   `default`, `path`, or `source`), each a string or numeric module ID.
 *
 * The descriptor form is optional at the type level but runtime validation via
 * {@link AssetSourceSchema} requires at least one defined locator.
 *
 * @public
 */
export type AssetSource =
  | string
  | number
  | {
      uri?: string | number;
      localUri?: string | number;
      src?: string | number;
      default?: string | number;
      path?: string | number;
      source?: string | number;
    };

const AssetSourceLocatorSchema = z.union([z.string(), z.number()]);

const AssetSourceObjectSchema = z
  .object({
    uri: AssetSourceLocatorSchema.optional(),
    localUri: AssetSourceLocatorSchema.optional(),
    src: AssetSourceLocatorSchema.optional(),
    default: AssetSourceLocatorSchema.optional(),
    path: AssetSourceLocatorSchema.optional(),
    source: AssetSourceLocatorSchema.optional(),
  })
  .refine(
    (value) =>
      value.uri !== undefined ||
      value.localUri !== undefined ||
      value.src !== undefined ||
      value.default !== undefined ||
      value.path !== undefined ||
      value.source !== undefined,
    {
      message:
        "Asset source object must include at least one locator (uri, localUri, src, default, path, or source)",
    }
  );

/**
 * Runtime schema validating the unified {@link AssetSource} contract.
 *
 * @remarks
 * Accepts a string, a number, or a descriptor object with at least one
 * string-or-number locator. Rejects non-source values such as `null`,
 * booleans, arrays, and objects without any defined locator key.
 *
 * @public
 */
export const AssetSourceSchema: z.ZodType<AssetSource> = z.union([
  z.string(),
  z.number(),
  AssetSourceObjectSchema,
]);
