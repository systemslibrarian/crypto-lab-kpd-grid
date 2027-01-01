"""Public constructor."""

from labkit.game import KpdGame


def create_game(exercise="blom-over", rng=None):
    """Create one fresh game: a fresh network with some nodes captured."""
    return KpdGame(exercise) if rng is None else KpdGame(exercise, rng)


__all__ = ["create_game"]
