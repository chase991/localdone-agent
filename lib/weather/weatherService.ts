import { mockWeatherAdapter } from "./mockWeatherAdapter";
import type { WeatherForecastRequest } from "./types";

export function getWeatherForecast(input: WeatherForecastRequest) {
  return mockWeatherAdapter.getForecast(input);
}

export function getWeatherAdapterStatus() {
  return {
    provider: mockWeatherAdapter.name,
    replaceableWith: ["openWeatherAdapter", "amapWeatherAdapter", "qweatherAdapter"]
  };
}
