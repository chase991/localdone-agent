export type WeatherType = "sunny" | "cloudy" | "rainy" | "hot" | "cool";

export type WeatherForecastRequest = {
  currentDay?: string;
  timeWindow?: string;
  districtId?: string;
  district?: string;
  weather?: string;
  temperature?: number;
};

export type WeatherContext = {
  provider: "mock_weather";
  districtId?: string;
  district?: string;
  timeWindow: string;
  weatherType: WeatherType;
  temperature: number;
  rainProbability: number;
  heatRisk: "low" | "medium" | "high";
  outdoorComfortScore: number;
  weatherRiskNotes: string[];
};

export interface WeatherAdapter {
  name: string;
  getForecast(input: WeatherForecastRequest): WeatherContext;
}
