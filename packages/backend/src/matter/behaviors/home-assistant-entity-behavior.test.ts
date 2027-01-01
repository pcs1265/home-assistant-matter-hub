import type { HomeAssistantEntityInformation } from "@home-assistant-matter-hub/common";
import type { Endpoint } from "@matter/main";
import { describe, expect, it, vi } from "vitest";
import { updateEntityState } from "../endpoints/update-entity-state.js";
import {
  HomeAssistantEntityBehavior,
  temperatureRequestMatchesState,
} from "./home-assistant-entity-behavior.js";

function state(
  attributes: Record<string, unknown>,
  mode = "heat",
): HomeAssistantEntityInformation["state"] {
  return {
    state: mode,
    attributes,
    last_updated: "2026-01-01T00:00:00.000Z",
  } as HomeAssistantEntityInformation["state"];
}

describe("temperature reconciliation against reported HA state", () => {
  it("replays an unchanged 20°C after a 20.1°C request was snapped to 20°C", () => {
    expect(
      temperatureRequestMatchesState(state({ temperature: 20 }), {
        temperature: 20,
      }),
    ).toBe(true);
  });

  it("waits for HA when a 21.1°C request was snapped to 21°C", () => {
    expect(
      temperatureRequestMatchesState(state({ temperature: 20 }), {
        temperature: 21,
      }),
    ).toBe(false);
  });

  it("accepts numeric strings and requires all requested range values to match", () => {
    const current = state(
      { target_temp_low: "20", target_temp_high: 24 },
      "heat_cool",
    );
    expect(
      temperatureRequestMatchesState(current, {
        target_temp_low: 20,
        target_temp_high: 24,
      }),
    ).toBe(true);
    expect(
      temperatureRequestMatchesState(current, {
        target_temp_low: 20,
        target_temp_high: 25,
      }),
    ).toBe(false);
  });

  it("does not treat unknown, missing or nonnumeric state as confirmation", () => {
    expect(
      temperatureRequestMatchesState(
        state({ temperature: 20 }, "unavailable"),
        { temperature: 20 },
      ),
    ).toBe(false);
    expect(temperatureRequestMatchesState(state({}), { temperature: 20 })).toBe(
      false,
    );
    expect(
      temperatureRequestMatchesState(state({ temperature: "" }), {
        temperature: 0,
      }),
    ).toBe(false);
    expect(temperatureRequestMatchesState(state({ temperature: 20 }), {})).toBe(
      false,
    );
  });

  it("replays only the reported state and drops a stale queued replay", async () => {
    const entity = {
      entity_id: "climate.room",
      state: state({ temperature: 20, target_temp_step: 0.5 }),
    } as HomeAssistantEntityInformation;
    const setStateOf = vi.fn(async () => {});
    const endpoint = {
      construction: { ready: Promise.resolve() },
      stateOf: () => ({ entity }),
      setStateOf,
    } as unknown as Endpoint;

    let latest = true;
    const guard: NonNullable<Parameters<typeof updateEntityState>[2]> = (
      current,
    ) =>
      latest &&
      temperatureRequestMatchesState(current.state, { temperature: 20 });

    await updateEntityState(endpoint, undefined, guard);
    expect(setStateOf).toHaveBeenCalledTimes(1);
    expect(setStateOf).toHaveBeenCalledWith(HomeAssistantEntityBehavior, {
      entity: {
        ...entity,
        state: {
          ...entity.state,
          last_updated: expect.any(String),
        },
      },
    });
    const queued = updateEntityState(endpoint, undefined, guard);
    latest = false;
    await queued;
    expect(setStateOf).toHaveBeenCalledTimes(1);
  });
});
