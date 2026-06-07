import type { WeatherAdapter, WeatherContext, WeatherForecastRequest, WeatherType } from "./types";

function districtWeatherBias(district?: string) {
  if (!district) return { rain: 0, comfort: 0 };
  if (district.includes("绿港")) return { rain: 14, comfort: 4 };
  if (district.includes("东门")) return { rain: 4, comfort: -2 };
  if (district.includes("环屿")) return { rain: -4, comfort: 8 };
  if (district.includes("铸光") || district.includes("霓巷")) return { rain: 2, comfort: -4 };
  return { rain: 0, comfort: 0 };
}

function inferWeatherType(rainProbability: number, temperature: number): WeatherType {
  if (rainProbability >= 58) return "rainy";
  if (temperature >= 31) return "hot";
  if (temperature <= 16) return "cool";
  if (rainProbability >= 32) return "cloudy";
  return "sunny";
}

function buildNotes(context: Omit<WeatherContext, "weatherRiskNotes">) {
  const notes: string[] = [];

  if (context.weatherType === "rainy") {
    notes.push("有明显降雨风险，户外和半室外排队都会降低舒适度。");
  } else if (context.rainProbability >= 35) {
    notes.push("有小概率降雨，建议保留室内备用点。");
  }

  if (context.heatRisk === "high") {
    notes.push("体感偏热，长时间户外停留需要降权。");
  }

  if (context.outdoorComfortScore >= 75) {
    notes.push("户外舒适度较好，可以安排短时自然或步行内容。");
  } else if (context.outdoorComfortScore < 52) {
    notes.push("户外舒适度一般，路线应优先短步行和室内停靠。");
  }

  return notes.length ? notes : ["天气风险较低，按常规节奏安排即可。"];
}

export const mockWeatherAdapter: WeatherAdapter = {
  name: "mock_weather",
  getForecast(input: WeatherForecastRequest): WeatherContext {
    const timeWindow = input.timeWindow ?? "afternoon";
    const bias = districtWeatherBias(input.district);
    const weekend = input.currentDay === "Saturday" || input.currentDay === "Sunday";
    const baseRain = timeWindow === "evening" ? 34 : timeWindow === "afternoon" ? 42 : 26;
    const overrideWeather = input.weather;
    const rainProbability = Math.max(8, Math.min(86, overrideWeather === "rainy" ? 78 : baseRain + bias.rain + (weekend ? 4 : 0)));
    const temperature = typeof input.temperature === "number"
      ? input.temperature
      : overrideWeather === "hot"
        ? 35
        : overrideWeather === "cold"
          ? 3
          : timeWindow === "afternoon" || timeWindow === "afternoon_to_evening"
            ? 28
            : timeWindow === "evening"
              ? 25
              : 22;
    const weatherType = overrideWeather === "rainy" || overrideWeather === "hot" || overrideWeather === "cool"
      ? overrideWeather
      : inferWeatherType(rainProbability, temperature);
    const heatRisk: WeatherContext["heatRisk"] =
      temperature >= 32 ? "high" : temperature >= 29 ? "medium" : "low";
    const outdoorComfortScore = Math.max(
      35,
      Math.min(92, 82 + bias.comfort - rainProbability * 0.45 - (heatRisk === "medium" ? 8 : heatRisk === "high" ? 16 : 0))
    );
    const contextWithoutNotes = {
      provider: "mock_weather" as const,
      districtId: input.districtId,
      district: input.district,
      timeWindow,
      weatherType,
      temperature,
      rainProbability: Math.round(rainProbability),
      heatRisk,
      outdoorComfortScore: Math.round(outdoorComfortScore)
    };

    return {
      ...contextWithoutNotes,
      weatherRiskNotes: buildNotes(contextWithoutNotes)
    };
  }
};
