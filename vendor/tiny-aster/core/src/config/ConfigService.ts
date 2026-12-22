/**
 * Structural contract for configuration schemas consumed by {@link ConfigService}.
 * Any schema implementation exposing a `parse` method that returns the validated
 * configuration (for example a Zod schema) satisfies this contract. Keeping the
 * contract structural avoids coupling `@tiny-aster/core` to a specific schema
 * library while still rejecting non-parseable schemas at compile time.
 *
 * @typeParam T - Validated configuration type produced by {@link ConfigSchema.parse}.
 * @public
 */
export interface ConfigSchema<T> {
  /**
   * Validates and parses a raw configuration value, returning the typed result
   * or throwing when validation fails.
   *
   * @param input - The unvalidated raw configuration value.
   * @returns The validated and typed configuration.
   */
  parse(input: unknown): T;
}

/**
 * Service for loading and validating game configuration schemas.
 * @public
 */
export class ConfigService {
  /**
   * Loads and validates a raw configuration object against a provided schema.
   * Validation failures (and schema implementations that cannot parse input)
   * throw an error with the message
   * `Configuration validation failed for game "<gameId>"` and keep the original
   * failure as `cause`. There is no path that returns unvalidated raw config.
   *
   * @param gameId - The unique identifier of the game.
   * @param schema - Structural schema contract exposing `parse`.
   * @param rawConfig - The raw configuration object to validate.
   * @returns The validated and typed configuration.
   * @throws Error when the schema cannot parse or rejects `rawConfig`.
   * @public
   */
  public static load<T>(gameId: string, schema: ConfigSchema<T>, rawConfig: unknown): T {
    try {
      return schema.parse(rawConfig);
    } catch (error) {
      throw new Error(`Configuration validation failed for game "${gameId}"`, { cause: error });
    }
  }
}
