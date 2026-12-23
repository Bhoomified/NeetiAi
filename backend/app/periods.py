from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))


def start_utc(period, now=None):
    """Convert Indian calendar boundaries to the database's naive UTC convention."""
    today = (now or datetime.now(IST)).astimezone(IST).replace(hour=0, minute=0, second=0, microsecond=0)
    if period == "week":
        today -= timedelta(days=today.weekday())
    elif period == "month":
        today = today.replace(day=1)
    return today.astimezone(timezone.utc).replace(tzinfo=None)
