import type { HomeAssistantEntityInformation } from "@home-assistant-matter-hub/common";
import { describe, expect, it } from "vitest";
import { temperatureRequestMatchesState } from "./home-assistant-entity-behavior.js";

function state(
  attributes: Record<string, unknown>,
  mode = "heat",
): HomeAssistantEntityInformation["state"] {
  return { state: mode, attributes } as HomeAssistantEntityInformation["state"];
}

describe("temperature reconciliation against reported HA state", () => {
  it("replays an unchanged 20°C after a 20.1°C request was snapped to 20°C", () => {
    expect(temperatureRequestMatchesState(state({ temperature: 20 }), { temperature: 20 })).toBe(true);
  });

  it("waits for HA when a 21.1°C request was snapped to 21°C", () => {
    expect(temperatureRequestMatchesState(state({ temperature: 20 }), { temperature: 21 })).toBe(false);
  });

  it("accepts numeric strings and requires all requested range values to match", () => {
    const current = state({ target_temp_low: "20", target_temp_high: 24 }, "heat_cool");
    expect(temperatureRequestMatchesState(current, { target_temp_low: 20, target_temp_high: 24 })).toBe(true);
    expect(temperatureRequestMatchesState(current, { target_temp_low: 20, target_temp_high: 25 })).toBe(false);
  });

  it("does not treat unknown, missing or nonnumeric state as confirmation", () => {
    expect(temperatureRequestMatchesState(state({ temperature: 20 }, "unavailable"), { temperature: 20 })).toBe(false);
    expect(temperatureRequestMatchesState(state({}), { temperature: 20 })).toBe(false);
    expect(temperatureRequestMatchesState(state({ temperature: "" }), { temperature: 0 })).toBe(false);
    expect(temperatureRequestMatchesState(state({ temperature: 20 }), {})).toBe(false);
  });
});
