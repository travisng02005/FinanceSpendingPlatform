"""Tiny labelled seed set so the classifier works out of the box.

Replace / extend with real labelled transactions (e.g. exported from the DB where
users corrected a category) -- see training/train_classifier.py.
"""
SEED_EXAMPLES: dict[str, list[str]] = {
    "Groceries": ["whole foods", "trader joe's", "safeway", "kroger", "costco", "aldi", "grocery outlet", "sprouts market"],
    "Dining": ["chipotle", "starbucks", "mcdonalds", "sushi palace", "local pizza co", "doordash", "uber eats", "cafe", "restaurant", "burger"],
    "Transport": ["uber", "lyft", "shell gas", "chevron", "metro card", "parking", "bart", "exxon fuel"],
    "Housing": ["parkview apartments", "rent payment", "mortgage", "property management", "hoa dues"],
    "Utilities": ["pg&e", "comcast internet", "water bill", "verizon wireless", "at&t", "electric company"],
    "Entertainment": ["amc theatres", "steam", "ticketmaster", "concert", "bowling", "playstation store"],
    "Shopping": ["amazon", "target", "uniqlo", "best buy", "walmart", "ikea", "nike store"],
    "Health": ["cvs pharmacy", "walgreens", "city gym", "dental clinic", "kaiser", "planet fitness"],
    "Travel": ["delta air lines", "united airlines", "airbnb", "marriott", "hilton hotel", "expedia"],
    "Subscriptions": ["netflix", "spotify", "hulu", "disney plus", "icloud storage", "youtube premium", "chatgpt"],
}
