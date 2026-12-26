-- Mini Morning Brief initial schema
-- Prices use NUMERIC(12, 2) to avoid floating-point rounding drift in storage.

CREATE TABLE IF NOT EXISTS instruments (
    symbol      TEXT PRIMARY KEY CHECK (symbol ~ '^[A-Z0-9._-]+$'),
    name        TEXT NOT NULL CHECK (length(trim(name)) > 0),
    sector      TEXT NOT NULL CHECK (length(trim(sector)) > 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_prices (
    symbol      TEXT NOT NULL REFERENCES instruments(symbol) ON DELETE CASCADE,
    trade_date  DATE NOT NULL,
    open        NUMERIC(12, 2) NOT NULL CHECK (open > 0),
    high        NUMERIC(12, 2) NOT NULL CHECK (high > 0),
    low         NUMERIC(12, 2) NOT NULL CHECK (low > 0),
    close       NUMERIC(12, 2) NOT NULL CHECK (close > 0),
    volume      BIGINT NOT NULL CHECK (volume >= 0),
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (symbol, trade_date),
    CONSTRAINT chk_high_gte_low CHECK (high >= low),
    CONSTRAINT chk_open_in_range CHECK (open >= low AND open <= high),
    CONSTRAINT chk_close_in_range CHECK (close >= low AND close <= high)
);

CREATE INDEX IF NOT EXISTS idx_daily_prices_trade_date
    ON daily_prices (trade_date DESC);

CREATE TABLE IF NOT EXISTS watchlist (
    symbol      TEXT PRIMARY KEY REFERENCES instruments(symbol) ON DELETE CASCADE,
    added_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
