from collections import defaultdict
from collections.abc import Callable, Iterable

from .models import Event, Match, MatchStatus, Segment

# When the chainage covers several segments, a coordinate settles it only if the nearest
# segment is this close and the runner-up is at least this much farther away.
NEAREST_MAX_M = 50
RUNNER_UP_GAP_M = 70


class Matcher:
    def __init__(
        self,
        segments: Iterable[Segment],
        distance_to_segment: Callable[[Segment, tuple[float, float]], float],
        *,
        reference_years: frozenset[int] = frozenset({2020, 2021}),
        gps_fallback_m: int | None = None,
        corroboration_m: int = 250,
    ) -> None:
        self.routes: dict[str, list[Segment]] = defaultdict(list)
        for segment in segments:
            self.routes[segment.road].append(segment)
        self.reference_years = reference_years
        self.gps_fallback_m = gps_fallback_m
        self.corroboration_m = corroboration_m
        self.distance = distance_to_segment

    def match(self, event: Event) -> Match:
        if event.year is None or event.kind is None:
            return Match(MatchStatus.INVALID)
        if not event.road:
            return Match(MatchStatus.MISSING_LOCATION)
        route = self.routes.get(event.road)
        if not route:
            return Match(MatchStatus.OUTSIDE_NETWORK)
        candidates = [s for s in route if not event.region or s.region == event.region]
        if not candidates:
            return Match(MatchStatus.OUTSIDE_NETWORK)

        if event.kilometre_m is not None:
            intervals = [
                (s, s.start_m, s.end_m)
                for s in candidates
                if s.start_m is not None and s.end_m is not None
            ]
            matched = [s for s, start, end in intervals if start <= event.kilometre_m < end]
            if not matched:
                # Include a final endpoint only when no segment starts there anywhere on the route.
                starts_here = any(s.start_m == event.kilometre_m for s in route)
                if not starts_here:
                    matched = [s for s, _, end in intervals if end == event.kilometre_m]
            if len(matched) == 1:
                segment = matched[0]
                if event.point is not None:
                    if self.distance(segment, event.point) > self.corroboration_m:
                        return Match(MatchStatus.AMBIGUOUS)
                elif event.year not in self.reference_years:
                    return Match(MatchStatus.MISSING_LOCATION)
                return Match(MatchStatus.ASSIGNED, segment.id, "chainage")
            if matched:
                if event.point is not None:
                    by_distance = sorted(
                        (self.distance(segment, event.point), segment.id) for segment in matched
                    )
                    nearest, identifier = by_distance[0]
                    if nearest <= NEAREST_MAX_M and by_distance[1][0] - nearest >= RUNNER_UP_GAP_M:
                        return Match(MatchStatus.ASSIGNED, identifier, "chainage_and_gps")
                return Match(MatchStatus.AMBIGUOUS)

        if event.point and self.gps_fallback_m is not None:
            by_distance = sorted((self.distance(s, event.point), s.id) for s in candidates)
            distance, segment_id = by_distance[0]
            if distance <= self.gps_fallback_m:
                if len(by_distance) == 1 or by_distance[1][0] - distance >= self.gps_fallback_m:
                    return Match(MatchStatus.ASSIGNED, segment_id, "gps")
                return Match(MatchStatus.AMBIGUOUS)

        result = (
            MatchStatus.MISSING_LOCATION
            if event.kilometre_m is None
            else MatchStatus.OUTSIDE_NETWORK
        )
        return Match(result)
