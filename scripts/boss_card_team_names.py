"""Resolve common team names for optional wager logos, scoped to the sport."""
import re
import unicodedata


TEAM_NAMES = {
    "nfl": {
        "ARI": ("Arizona", "Cardinals"), "ATL": ("Atlanta", "Falcons"),
        "BAL": ("Baltimore", "Ravens"), "BUF": ("Buffalo", "Bills"),
        "CAR": ("Carolina", "Panthers"), "CHI": ("Chicago", "Bears"),
        "CIN": ("Cincinnati", "Bengals"), "CLE": ("Cleveland", "Browns"),
        "DAL": ("Dallas", "Cowboys"), "DEN": ("Denver", "Broncos"),
        "DET": ("Detroit", "Lions"), "GB": ("Green Bay", "Packers"),
        "HOU": ("Houston", "Texans"), "IND": ("Indianapolis", "Colts"),
        "JAX": ("Jacksonville", "Jaguars"), "KC": ("Kansas City", "Chiefs"),
        "LAC": ("Los Angeles", "Chargers"), "LAR": ("Los Angeles", "Rams"),
        "LV": ("Las Vegas", "Raiders"), "MIA": ("Miami", "Dolphins"),
        "MIN": ("Minnesota", "Vikings"), "NE": ("New England", "Patriots"),
        "NO": ("New Orleans", "Saints"), "NYG": ("New York", "Giants"),
        "NYJ": ("New York", "Jets"), "PHI": ("Philadelphia", "Eagles"),
        "PIT": ("Pittsburgh", "Steelers"), "SEA": ("Seattle", "Seahawks"),
        "SF": ("San Francisco", "49ers"), "TB": ("Tampa Bay", "Buccaneers"),
        "TEN": ("Tennessee", "Titans"), "WAS": ("Washington", "Commanders"),
    },
    "nhl": {
        "ANA": ("Anaheim", "Ducks"), "BOS": ("Boston", "Bruins"),
        "BUF": ("Buffalo", "Sabres"), "CAR": ("Carolina", "Hurricanes"),
        "CBJ": ("Columbus", "Blue Jackets"), "CGY": ("Calgary", "Flames"),
        "CHI": ("Chicago", "Blackhawks"), "COL": ("Colorado", "Avalanche"),
        "DAL": ("Dallas", "Stars"), "DET": ("Detroit", "Red Wings"),
        "EDM": ("Edmonton", "Oilers"), "FLA": ("Florida", "Panthers"),
        "LAK": ("Los Angeles", "Kings"), "MIN": ("Minnesota", "Wild"),
        "MTL": ("Montreal", "Canadiens"), "NJD": ("New Jersey", "Devils"),
        "NSH": ("Nashville", "Predators"), "NYI": ("New York", "Islanders"),
        "NYR": ("New York", "Rangers"), "OTT": ("Ottawa", "Senators"),
        "PHI": ("Philadelphia", "Flyers"), "PIT": ("Pittsburgh", "Penguins"),
        "SEA": ("Seattle", "Kraken"), "SJS": ("San Jose", "Sharks"),
        "STL": ("St. Louis", "Blues"), "TBL": ("Tampa Bay", "Lightning"),
        "TOR": ("Toronto", "Maple Leafs"), "UTA": ("Utah", "Mammoth"),
        "VAN": ("Vancouver", "Canucks"), "VGK": ("Vegas", "Golden Knights"),
        "WPG": ("Winnipeg", "Jets"), "WSH": ("Washington", "Capitals"),
        "ARI": ("Arizona", "Coyotes"),  # historical tickets
    },
}
EXTRA_CODES = {
    "nfl": {"JAC":"JAX", "LA":"LAR", "WSH":"WAS", "SD":"LAC", "OAK":"LV"},
    "nhl": {"NJ":"NJD", "SJ":"SJS", "TB":"TBL", "LA":"LAK", "MON":"MTL", "UTAH":"UTA"},
}


def name_key(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", value.casefold()))


def build_aliases() -> dict:
    sports = {}
    for sport, teams in TEAM_NAMES.items():
        aliases = {}
        for code, (city, nickname) in teams.items():
            for name in (code, city, nickname, city + " " + nickname, code + " " + nickname):
                aliases.setdefault(name_key(name), set()).add(code)
        for alias, code in EXTRA_CODES.get(sport, {}).items():
            aliases.setdefault(name_key(alias), set()).add(code)
            aliases.setdefault(name_key(alias + " " + teams[code][1]), set()).add(code)
        sports[sport] = aliases
    return sports


TEAM_ALIASES = build_aliases()


def resolve_team(value: str, sport: str) -> str | None:
    """Return an unambiguous logo code; unknown human names stay non-blocking."""
    value = value.strip()
    if not value or len(value) > 200 or not all(c.isalnum() or c.isspace() or c in "&.'()/-’‘–—" for c in value):
        raise ValueError("A team logo must use a team name or abbreviation.")
    matches = TEAM_ALIASES.get(sport, {}).get(name_key(value), set())
    if len(matches) == 1:
        return next(iter(matches))
    if len(matches) > 1:
        return None  # e.g. New York or Los Angeles, without a team name
    if re.fullmatch(r"[A-Za-z0-9&-]{1,10}", value):
        return value.upper()  # college/custom codes can still use explicit logo ids
    return None
