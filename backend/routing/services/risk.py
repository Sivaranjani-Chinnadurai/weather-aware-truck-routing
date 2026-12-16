"""Deterministic weather risk, load-weight escalation, and route recommendation rules."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

RISK_LABELS = {
    0: "Low",
    1: "Moderate",
    2: "High",
    3: "Severe",
    4: "No Travel",
}


@dataclass(frozen=True)
class CheckpointRisk:
    risk_score: int
    risk_level: str
    wind_risk_score: int
    rain_risk_score: int
    snow_risk_score: int
    load_rule_applied: bool
    load_rule_note: str | None
    reasons: list[str]


def classify_wind_base(wind_mph: float) -> int:
    """Classify base wind risk (0..4) before load-weight rules."""
    if wind_mph >= 55.0:
        return 4
    if wind_mph >= 45.0:
        return 3
    if wind_mph >= 35.0:
        return 2
    if wind_mph >= 25.0:
        return 1
    return 0


def classify_rain(rain_in_hr: float) -> int:
    """Classify rain rate (in/hr) risk (0..4)."""
    if rain_in_hr > 1.00:
        return 4
    if rain_in_hr >= 0.50:
        return 3
    if rain_in_hr >= 0.25:
        return 2
    if rain_in_hr >= 0.10:
        return 1
    return 0


def classify_snow(snow_in_hr: float) -> int:
    """Classify snowfall rate (in/hr) risk (0..4)."""
    if snow_in_hr > 3.0:
        return 4
    if snow_in_hr >= 2.0:
        return 3
    if snow_in_hr >= 1.0:
        return 2
    if snow_in_hr >= 0.5:
        return 1
    return 0


def evaluate_checkpoint_risk(
    wind_mph: float,
    rain_in_hr: float,
    snow_in_hr: float,
    load_weight_lb: float,
) -> CheckpointRisk:
    """Apply weather threshold rules and truck load-weight escalation rules."""
    wind = max(0.0, float(wind_mph))
    rain = max(0.0, float(rain_in_hr))
    snow = max(0.0, float(snow_in_hr))
    load = max(0.0, float(load_weight_lb))

    wind_score = classify_wind_base(wind)
    rain_score = classify_rain(rain)
    snow_score = classify_snow(snow)

    load_rule_applied = False
    load_rule_note: str | None = None
    reasons: list[str] = []

    if wind >= 55.0:
        reasons.append(f"Wind {wind:.1f} mph (>=55 mph -> No Travel for any load)")
    elif 45.0 <= wind < 55.0 and load > 30000.0:
        wind_score = 4
        load_rule_applied = True
        load_rule_note = "45-54 mph wind + >30,000 lb load -> No Travel"
        reasons.append(f"Wind {wind:.1f} mph with {load:,.0f} lb load (>30,000 lb) -> No Travel")
    elif 35.0 <= wind < 45.0 and load > 40000.0:
        wind_score = 3
        load_rule_applied = True
        load_rule_note = "35-44 mph wind + >40,000 lb load -> Severe"
        reasons.append(f"Wind {wind:.1f} mph with {load:,.0f} lb load (>40,000 lb) -> Severe")
    elif wind_score > 0:
        reasons.append(f"Wind {wind:.1f} mph -> {RISK_LABELS[wind_score]}")

    if rain_score > 0:
        reasons.append(f"Rain {rain:.2f} in/hr -> {RISK_LABELS[rain_score]}")
    if snow_score > 0:
        reasons.append(f"Snow {snow:.2f} in/hr -> {RISK_LABELS[snow_score]}")

    overall_score = max(wind_score, rain_score, snow_score)
    if not reasons:
        reasons.append("Clear/mild conditions (<25 mph wind, minimal precip)")

    return CheckpointRisk(
        risk_score=overall_score,
        risk_level=RISK_LABELS[overall_score],
        wind_risk_score=wind_score,
        rain_risk_score=rain_score,
        snow_risk_score=snow_score,
        load_rule_applied=load_rule_applied,
        load_rule_note=load_rule_note,
        reasons=reasons,
    )


def summarize_route_risk(checkpoints: list[dict[str, Any]], total_distance_miles: float, duration_seconds: float) -> dict[str, Any]:
    """Compute mileage breakdown by risk tier, average risk, and peak hazards."""
    miles_by_score = {0: 0.0, 1: 0.0, 2: 0.0, 3: 0.0, 4: 0.0}
    weighted_risk_sum = 0.0
    total_segment_miles = 0.0

    max_risk_score = 0
    max_wind_mph = 0.0
    max_rain_in_hr = 0.0
    max_snow_in_hr = 0.0

    for cp in checkpoints:
        seg_mi = float(cp.get("segment_miles", 0.0))
        score = int(cp["risk_score"])
        miles_by_score[score] = miles_by_score.get(score, 0.0) + seg_mi
        weighted_risk_sum += score * seg_mi
        total_segment_miles += seg_mi

        if score > max_risk_score:
            max_risk_score = score
        max_wind_mph = max(max_wind_mph, float(cp["weather"]["wind_mph"]))
        max_rain_in_hr = max(max_rain_in_hr, float(cp["weather"]["rain_in_hr"]))
        max_snow_in_hr = max(max_snow_in_hr, float(cp["weather"]["snow_in_hr"]))

    denom = total_segment_miles if total_segment_miles > 0 else max(total_distance_miles, 1e-6)
    avg_risk = weighted_risk_sum / denom if total_segment_miles > 0 else 0.0

    return {
        "no_travel_miles": round(miles_by_score[4], 2),
        "severe_miles": round(miles_by_score[3], 2),
        "high_miles": round(miles_by_score[2], 2),
        "moderate_miles": round(miles_by_score[1], 2),
        "low_miles": round(miles_by_score[0], 2),
        "average_risk": round(avg_risk, 3),
        "max_risk_score": max_risk_score,
        "max_risk_level": RISK_LABELS[max_risk_score],
        "max_wind_mph": round(max_wind_mph, 1),
        "max_rain_in_hr": round(max_rain_in_hr, 2),
        "max_snow_in_hr": round(max_snow_in_hr, 2),
        "duration_seconds": round(duration_seconds, 1),
        "distance_miles": round(total_distance_miles, 2),
    }


def route_sort_key(route: dict[str, Any]) -> tuple[float, float, float, float, float]:
    """
    Recommendation priority:
      0. Avoid No Travel miles first (passable routes beat impassable ones)
      1. Fewest Severe miles
      2. Fewest High miles
      3. Lowest average risk
      4. Shortest travel time
    """
    s = route["summary"]
    return (
        round(float(s["no_travel_miles"]), 2),
        round(float(s["severe_miles"]), 2),
        round(float(s["high_miles"]), 2),
        round(float(s["average_risk"]), 4),
        round(float(s["duration_seconds"]), 1),
    )


def format_duration_short(seconds: float) -> str:
    total_mins = max(1, int(round(seconds / 60.0)))
    hours, mins = divmod(total_mins, 60)
    if hours == 0:
        return f"{mins}m"
    return f"{hours}h {mins}m"


def rank_routes(routes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Sort routes from safest/fastest to least recommended and annotate rank & rationale."""
    ranked = sorted(routes, key=route_sort_key)

    for idx, route in enumerate(ranked):
        rank = idx + 1
        s = route["summary"]
        route["rank"] = rank
        route["recommended"] = rank == 1

        if rank == 1:
            if s["no_travel_miles"] > 0:
                route["recommendation_reason"] = (
                    f"Best available option, but caution: {s['no_travel_miles']:.1f} No Travel mi "
                    f"detected. Consider delaying departure."
                )
            elif len(ranked) > 1:
                runner_up = ranked[1]["summary"]
                if runner_up["no_travel_miles"] > s["no_travel_miles"]:
                    route["recommendation_reason"] = (
                        f"Avoids {runner_up['no_travel_miles']:.1f} No Travel mi on alternative corridor."
                    )
                elif runner_up["severe_miles"] > s["severe_miles"]:
                    route["recommendation_reason"] = (
                        f"Fewest Severe miles ({s['severe_miles']:.1f} mi vs {runner_up['severe_miles']:.1f} mi)."
                    )
                elif runner_up["high_miles"] > s["high_miles"]:
                    route["recommendation_reason"] = (
                        f"Fewest High-risk miles ({s['high_miles']:.1f} mi vs {runner_up['high_miles']:.1f} mi)."
                    )
                elif runner_up["average_risk"] > s["average_risk"]:
                    route["recommendation_reason"] = (
                        f"Lowest average risk ({s['average_risk']:.2f} vs {runner_up['average_risk']:.2f})."
                    )
                else:
                    route["recommendation_reason"] = (
                        f"Tied on weather safety; shortest travel time ({format_duration_short(s['duration_seconds'])})."
                    )
            else:
                route["recommendation_reason"] = (
                    f"Lowest risk exposure (avg risk {s['average_risk']:.2f}, {format_duration_short(s['duration_seconds'])})."
                )
        else:
            if s["no_travel_miles"] > 0:
                route["recommendation_reason"] = (
                    f"Contains {s['no_travel_miles']:.1f} No Travel mi and {s['severe_miles']:.1f} Severe mi."
                )
            elif s["severe_miles"] > ranked[0]["summary"]["severe_miles"]:
                route["recommendation_reason"] = f"Higher Severe exposure ({s['severe_miles']:.1f} mi)."
            elif s["high_miles"] > ranked[0]["summary"]["high_miles"]:
                route["recommendation_reason"] = f"More High-risk miles ({s['high_miles']:.1f} mi)."
            elif s["average_risk"] > ranked[0]["summary"]["average_risk"]:
                route["recommendation_reason"] = f"Higher average corridor risk ({s['average_risk']:.2f})."
            else:
                route["recommendation_reason"] = (
                    f"Longer travel time ({format_duration_short(s['duration_seconds'])})."
                )

    return ranked
