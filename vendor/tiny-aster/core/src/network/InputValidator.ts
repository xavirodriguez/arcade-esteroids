import { InputFrame } from "./NetTypes";
import { MAX_INPUT_ACTIONS } from "./NetTypes";

/**
 * Server-side security and sanitization layer for client-submitted simulation inputs.
 *
 * @remarks
 * Validation is instance-scoped: construct one `InputValidator` per room with
 * that room's own allowed-action set. There is no static singleton state, so
 * concurrent rooms with different `allowedActions` validate independently.
 *
 * Restricts client input rates, ensures sequential tick progression, filters out
 * unknown actions, and sanitizes malformed or unsafe analog axis coordinates to
 * prevent exploits or numerical divergence.
 * @public
 */
export class InputValidator {
  /**
   * Set of semantically valid action names for this validator's room.
   * Inputs containing actions not in this set are rejected.
   */
  private readonly allowedActions: ReadonlySet<string>;

  /**
   * @param allowedActions - Action names permitted by this validator's room.
   *   The set is copied defensively so later mutations of the caller's set do
   *   not alter validation behavior. An empty set rejects every action.
   */
  constructor(allowedActions: ReadonlySet<string>) {
    this.allowedActions = new Set(allowedActions);
  }

  /**
   * Validates a client input frame against the server's history and semantic rules.
   * This validation is separate from structural Zod schema validation (e.g. BaseInputFrameSchema).
   *
   * @param clientFrame - The InputFrame received from the client (post-Zod structural validation).
   * @param lastProcessedTick - The tick index of the last processed frame from this client.
   * @param maxTickDelta - The maximum allowed distance between ticks to prevent skipping. Defaults to 10.
   * @returns true if the frame is completely valid and secure, false if it should be rejected.
   */
  public validateFrame(
    clientFrame: InputFrame,
    lastProcessedTick: number,
    maxTickDelta = 10
  ): boolean {
    // 1. Tick must be strictly progressive
    if (clientFrame.tick <= lastProcessedTick) {
      return false; // Out-of-order or duplicate tick
    }

    // 2. Prevent extreme tick skipping (rate limit check)
    if (clientFrame.tick - lastProcessedTick > maxTickDelta) {
      return false; // Extreme leap detected (potential speed hack or connection lag-out)
    }

    // 3. Validate analog axes bounds (ensure no overflow or NaN values are injected)
    if (clientFrame.axes) {
      const axisEntries = Object.entries(clientFrame.axes);
      if (axisEntries.length <= 16) {
        for (const [key, rawVal] of axisEntries) {
          const val = Number(rawVal);
          if (isNaN(val)) {
            return false; // Injection of NaN
          }
          if (!isFinite(val)) {
            return false; // Injection of Infinity
          }
          if (Math.abs(val) > 1.1) {
            return false; // Overflow of analog axis values (standard value is between -1.0 and 1.0)
          }
        }
      }
    }

    // 4. Semantic validation: reject actions not in the allowed set
    if (clientFrame.actions) {
      for (const action of clientFrame.actions) {
        if (!this.allowedActions.has(action)) {
          return false; // Unknown action name
        }
        // Limit action list length to prevent exhaustion attacks
        if (clientFrame.actions.length > MAX_INPUT_ACTIONS) {
          return false; // Too many actions
        }
      }
    }

    return true;
  }

  /**
   * Sanitizes axis coordinates in input frame to be strictly clamped within standard limits [-1.0, 1.0].
   * @param clientFrame - The InputFrame whose axes will be sanitized.
   * @returns A new InputFrame with sanitized axes.
   */
  public sanitizeFrame(clientFrame: InputFrame): InputFrame {
    const sanitizedAxes: InputFrame['axes'] = {};
    if (clientFrame.axes) {
      const axisEntries = Object.entries(clientFrame.axes);
      if (axisEntries.length <= 16) {
        for (const [key, rawVal] of axisEntries) {
          const val = Number(rawVal);
          if (!isNaN(val) && isFinite(val)) {
            sanitizedAxes[key] = Math.max(-1.0, Math.min(1.0, val));
          }
        }
      }
    }
    return {
      ...clientFrame,
      axes: sanitizedAxes
    };
  }
}
