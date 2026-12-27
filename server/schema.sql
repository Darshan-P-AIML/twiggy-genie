
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    diet VARCHAR(20) NOT NULL CHECK (diet IN ('veg', 'jain', 'eggetarian', 'nonveg')),
    allergens TEXT[] DEFAULT '{}',
    city VARCHAR(100) NOT NULL,
    budget NUMERIC(10,2) NOT NULL DEFAULT 500,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS restaurants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    cuisine TEXT,
    description TEXT,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    rating NUMERIC(3,2),
    open_hours TEXT,
    is_open BOOLEAN DEFAULT TRUE,
    price_band TEXT
);

CREATE TABLE IF NOT EXISTS dishes (
    id TEXT PRIMARY KEY,
    restaurant_id TEXT REFERENCES restaurants(id),
    name TEXT NOT NULL,
    veg_type TEXT,
    jain_friendly BOOLEAN DEFAULT FALSE,
    spice_level TEXT,
    allergens TEXT[] DEFAULT '{}',
    price NUMERIC(10,2) NOT NULL,
    prep_minutes INTEGER,
    rating NUMERIC(3,2)
);

CREATE TABLE IF NOT EXISTS carts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    status TEXT DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id UUID REFERENCES carts(id) ON DELETE CASCADE,
    dish_id TEXT REFERENCES dishes(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    cart_id UUID REFERENCES carts(id),
    total NUMERIC(10,2) NOT NULL,
    status TEXT DEFAULT 'placed',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS confirmations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    cart_id UUID REFERENCES carts(id),
    expires_at TIMESTAMPTZ NOT NULL,
    used BOOLEAN DEFAULT FALSE
);
ALTER TABLE users
ADD COLUMN IF NOT EXISTS api_token_hash TEXT UNIQUE;