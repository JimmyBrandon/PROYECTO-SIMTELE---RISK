"""Small presentation helpers for module conclusions."""

import math


SCENARIO_LABELS = {
    "normal": "Normal",
    "estres": "Estrés",
    "mal_condicionado": "Mal condicionado",
}


def scenario_label(code):
    return SCENARIO_LABELS.get(code, str(code).replace("_", " ").capitalize())


def number_es(value, decimals=3):
    """Format a finite number with Spanish decimal and thousands separators."""
    value = float(value)
    if not math.isfinite(value):
        return "—"
    if value and (abs(value) < 10 ** (-decimals) or abs(value) >= 1e9):
        return f"{value:.{decimals}e}".replace(".", ",")
    formatted = f"{value:,.{decimals}f}"
    if "." in formatted:
        formatted = formatted.rstrip("0").rstrip(".")
    return formatted.replace(",", "\0").replace(".", ",").replace("\0", ".")
