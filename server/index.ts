import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import dotenv from "dotenv";
import { neon } from "@neondatabase/serverless";
import { randomBytes, createHash } from "node:crypto";
import { resolve } from "node:path";

dotenv.config({ path: resolve(process.cwd(), "../.env.local") });

if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing");
}

const sql = neon(process.env.DATABASE_URL);
const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

const allowedDiets = ["veg", "jain", "eggetarian", "nonveg"];

function hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
}

// HEALTH CHECK
app.get("/health", (_req, res) => {
    res.json({
        status: "healthy",
        service: "Twiggy Genie API"
    });
});

// CREATE EVALUATION USER AND TOKEN
app.post("/api/eval/token", async (req: Request, res: Response) => {
    try {
        const { diet, allergens = [], city, budget = 500 } = req.body;

        if (!allowedDiets.includes(diet)) {
            return res.status(400).json({ error: "Invalid diet preference" });
        }

        if (!city || typeof city !== "string") {
            return res.status(400).json({ error: "City is required" });
        }

        if (!Array.isArray(allergens) ||
            !allergens.every((a: unknown) => typeof a === "string")) {
            return res.status(400).json({ error: "Invalid allergens list" });
        }

        if (typeof budget !== "number" || !Number.isFinite(budget) || budget <= 0) {
            return res.status(400).json({ error: "Invalid budget" });
        }

        const token = "tg_" + randomBytes(32).toString("hex");
        const tokenHash = hashToken(token);

        const users = await sql.query(
            `INSERT INTO users (diet, allergens, city, budget, api_token_hash)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id, diet, allergens, city, budget`,
            [diet, allergens, city, budget, tokenHash]
        );

        res.status(201).json({
            user: users[0],
            token
        });

    } catch (error) {
        console.error("Token creation failed:", error);
        res.status(500).json({ error: "Could not create evaluation user" });
    }
});

// AUTHENTICATION MIDDLEWARE
async function authenticate(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const authorization = req.headers.authorization;

        if (!authorization?.startsWith("Bearer ")) {
            return res.status(401).json({ error: "Bearer token required" });
        }

        const token = authorization.slice(7);

        const users = await sql.query(
            `SELECT id, diet, allergens, city, budget
             FROM users
             WHERE api_token_hash = $1`,
            [hashToken(token)]
        );

        if (!users.length) {
            return res.status(401).json({ error: "Invalid token" });
        }

        (req as any).user = users[0];
        next();

    } catch (error) {
        console.error("Authentication failed:", error);
        res.status(500).json({ error: "Authentication error" });
    }
}

// GET AUTHENTICATED USER
app.get("/api/me", authenticate, (req: Request, res: Response) => {
    res.json({ user: (req as any).user });
});

// SEARCH RESTAURANTS
app.get("/api/restaurants", authenticate, async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const search = String(req.query.search || "");
        const cuisine = String(req.query.cuisine || "");
        const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);

        const result = await sql.query(
            `SELECT id, name, city, cuisine, description, rating, price_band, is_open
             FROM restaurants
             WHERE LOWER(city) = LOWER($1)
               AND ($2 = '%%' OR name ILIKE $2 OR cuisine ILIKE $2 OR description ILIKE $2)
               AND ($3 = '%%' OR cuisine ILIKE $3)
             ORDER BY rating DESC
             LIMIT $4`,
            [user.city, `%${search}%`, `%${cuisine}%`, limit]
        );

        res.json({
            count: result.length,
            restaurants: result
        });

    } catch (error) {
        console.error("Restaurant search error:", error);
        res.status(500).json({ error: "Failed to search restaurants" });
    }
});

// GET RESTAURANT MENU WITH DIETARY AND ALLERGEN FILTERING
app.get(
    "/api/restaurants/:id/menu",
    authenticate,
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const restaurantId = req.params.id;

            if (!allowedDiets.includes(user.diet)) {
                return res.status(400).json({ error: "Invalid user diet preference" });
            }

            const search = String(req.query.search || "");
            const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

            const dishes = await sql.query(
                `SELECT d.id, d.restaurant_id, d.name, d.veg_type,
                        d.jain_friendly, d.spice_level, d.allergens,
                        d.price, d.prep_minutes, d.rating
                 FROM dishes d
                 JOIN restaurants r ON r.id = d.restaurant_id
                 WHERE r.id = $1
                   AND LOWER(r.city) = LOWER($2)
                   AND NOT (
                     COALESCE(d.allergens, ARRAY[]::text[]) && $3::text[]
                   )
                   AND (
                     ($4 = 'veg' AND d.veg_type = 'veg')
                     OR ($4 = 'jain' AND d.veg_type = 'veg' AND d.jain_friendly = TRUE)
                     OR ($4 = 'eggetarian' AND d.veg_type IN ('veg', 'egg'))
                     OR ($4 = 'nonveg' AND d.veg_type IN ('veg', 'egg', 'nonveg'))
                   )
                   AND ($5 = '%%' OR d.name ILIKE $5)
                 ORDER BY d.rating DESC
                 LIMIT $6`,
                [
                    restaurantId,
                    user.city,
                    user.allergens || [],
                    user.diet,
                    `%${search}%`,
                    limit
                ]
            );

            res.json({
                restaurant_id: restaurantId,
                diet: user.diet,
                excluded_allergens: user.allergens || [],
                count: dishes.length,
                dishes
            });

        } catch (error) {
            console.error("Menu search error:", error);
            res.status(500).json({ error: "Failed to fetch restaurant menu" });
        }
    }
);

// GET OR CREATE ACTIVE CART
async function getOrCreateCart(userId: string) {
    const existing = await sql.query(
        `SELECT id FROM carts
         WHERE user_id = $1 AND status = 'active'
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId]
    );

    if (existing.length > 0) {
        return existing[0].id;
    }

    const created = await sql.query(
        `INSERT INTO carts (user_id, status)
         VALUES ($1, 'active')
         RETURNING id`,
        [userId]
    );

    return created[0].id;
}

// VIEW CART
app.get("/api/cart", authenticate, async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;

        const carts = await sql.query(
            `SELECT id, status, created_at
             FROM carts
             WHERE user_id = $1 AND status = 'active'
             ORDER BY created_at DESC
             LIMIT 1`,
            [user.id]
        );

        if (!carts.length) {
            return res.json({
                items: [],
                subtotal: 0,
                message: "Your cart is empty"
            });
        }

        const cart = carts[0];

        const items = await sql.query(
            `SELECT ci.id AS cart_item_id, d.id AS dish_id,
                    d.name, d.price, ci.quantity,
                    (d.price * ci.quantity) AS line_total,
                    r.name AS restaurant_name
             FROM cart_items ci
             JOIN dishes d ON d.id = ci.dish_id
             JOIN restaurants r ON r.id = d.restaurant_id
             WHERE ci.cart_id = $1`,
            [cart.id]
        );

        const subtotal = items.reduce(
            (sum: number, item: any) => sum + Number(item.line_total),
            0
        );

        res.json({
            cart_id: cart.id,
            status: cart.status,
            items,
            subtotal: Number(subtotal.toFixed(2))
        });

    } catch (error) {
        console.error("View cart error:", error);
        res.status(500).json({ error: "Failed to view cart" });
    }
});

// ADD DISH TO CART
app.post(
    "/api/cart/items",
    authenticate,
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const { dish_id, quantity = 1 } = req.body;

            if (!dish_id || typeof dish_id !== "string") {
                return res.status(400).json({ error: "Dish ID is required" });
            }

            if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
                return res.status(400).json({
                    error: "Quantity must be between 1 and 20"
                });
            }

            const validDishes = await sql.query(
                `SELECT d.id, d.name, d.price
                 FROM dishes d
                 JOIN restaurants r ON r.id = d.restaurant_id
                 WHERE d.id = $1
                   AND LOWER(r.city) = LOWER($2)
                   AND NOT (
                     COALESCE(d.allergens, ARRAY[]::text[]) && $3::text[]
                   )
                   AND (
                     ($4 = 'veg' AND d.veg_type = 'veg')
                     OR ($4 = 'jain' AND d.veg_type = 'veg' AND d.jain_friendly = TRUE)
                     OR ($4 = 'eggetarian' AND d.veg_type IN ('veg', 'egg'))
                     OR ($4 = 'nonveg' AND d.veg_type IN ('veg', 'egg', 'nonveg'))
                   )`,
                [dish_id, user.city, user.allergens || [], user.diet]
            );

            if (!validDishes.length) {
                return res.status(400).json({
                    error: "Dish unavailable or violates your dietary preferences/allergen restrictions"
                });
            }

            const cartId = await getOrCreateCart(user.id);

            const existing = await sql.query(
                `SELECT id, quantity
                 FROM cart_items
                 WHERE cart_id = $1 AND dish_id = $2`,
                [cartId, dish_id]
            );

            let item;

            if (existing.length > 0) {
                const newQuantity = Number(existing[0].quantity) + quantity;

                if (newQuantity > 20) {
                    return res.status(400).json({
                        error: "Maximum quantity per dish is 20"
                    });
                }

                const updated = await sql.query(
                    `UPDATE cart_items
                     SET quantity = $1
                     WHERE id = $2
                     RETURNING *`,
                    [newQuantity, existing[0].id]
                );

                item = updated[0];

            } else {
                const inserted = await sql.query(
                    `INSERT INTO cart_items (cart_id, dish_id, quantity)
                     VALUES ($1, $2, $3)
                     RETURNING *`,
                    [cartId, dish_id, quantity]
                );

                item = inserted[0];
            }

            res.status(201).json({
                message: "Dish added to cart successfully",
                cart_id: cartId,
                item
            });

        } catch (error) {
            console.error("Add to cart error:", error);
            res.status(500).json({ error: "Failed to add dish to cart" });
        }
    }
);

// ORDER PREVIEW AND CONFIRMATION GENERATION
app.post(
    "/api/orders/preview",
    authenticate,
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;

            const carts = await sql.query(
                `SELECT id
                 FROM carts
                 WHERE user_id = $1 AND status = 'active'
                 ORDER BY created_at DESC
                 LIMIT 1`,
                [user.id]
            );

            if (!carts.length) {
                return res.status(400).json({ error: "Your cart is empty" });
            }

            const cart = carts[0];

            const items = await sql.query(
                `SELECT ci.id AS cart_item_id, d.id AS dish_id,
                        d.name, d.price, ci.quantity,
                        (d.price * ci.quantity) AS line_total,
                        r.name AS restaurant_name
                 FROM cart_items ci
                 JOIN dishes d ON d.id = ci.dish_id
                 JOIN restaurants r ON r.id = d.restaurant_id
                 WHERE ci.cart_id = $1`,
                [cart.id]
            );

            if (!items.length) {
                return res.status(400).json({ error: "Your cart is empty" });
            }

            const total = items.reduce(
                (sum: number, item: any) => sum + Number(item.line_total),
                0
            );

            const confirmations = await sql.query(
                `INSERT INTO confirmations (user_id, cart_id, expires_at, used)
                 VALUES ($1, $2, NOW() + INTERVAL '5 minutes', FALSE)
                 RETURNING id, expires_at`,
                [user.id, cart.id]
            );

            res.json({
                message: "Order preview generated successfully",
                cart_id: cart.id,
                items,
                total: Number(total.toFixed(2)),
                currency: "INR",
                confirmation_id: confirmations[0].id,
                confirmation_expires_at: confirmations[0].expires_at,
                requires_additional_confirmation: total > 2000,
                instruction: "Show this order summary and wait for explicit user confirmation before placing the order."
            });

        } catch (error) {
            console.error("Order preview error:", error);
            res.status(500).json({ error: "Failed to preview order" });
        }
    }
);

// PLACE ORDER AFTER EXPLICIT USER CONFIRMATION
app.post(
    "/api/orders",
    authenticate,
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const { confirmation_id, confirm_high_value } = req.body;

            if (!confirmation_id || typeof confirmation_id !== "string") {
                return res.status(400).json({
                    error: "A valid confirmation_id is required"
                });
            }

            const confirmations = await sql.query(
                `SELECT id, cart_id
                 FROM confirmations
                 WHERE id = $1
                   AND user_id = $2
                   AND used = FALSE
                   AND expires_at > NOW()
                 LIMIT 1`,
                [confirmation_id, user.id]
            );

            if (!confirmations.length) {
                return res.status(400).json({
                    error: "Confirmation is invalid, expired, or already used"
                });
            }

            const cartId = confirmations[0].cart_id;

            const totals = await sql.query(
                `SELECT COALESCE(SUM(d.price * ci.quantity), 0) AS total,
                        COUNT(ci.id)::int AS item_count
                 FROM cart_items ci
                 JOIN dishes d ON d.id = ci.dish_id
                 WHERE ci.cart_id = $1`,
                [cartId]
            );

            const total = Number(totals[0].total);

            if (Number(totals[0].item_count) === 0 || total <= 0) {
                return res.status(400).json({ error: "Your cart is empty" });
            }

            if (total > 2000 && confirm_high_value !== true) {
                return res.status(400).json({
                    error: "Additional confirmation required",
                    total,
                    currency: "INR",
                    instruction: "Show the total and ask the user to explicitly confirm before retrying."
                });
            }

            const orders = await sql.query(
                `WITH consumed AS (
                    UPDATE confirmations
                    SET used = TRUE
                    WHERE id = $1
                      AND user_id = $2
                      AND cart_id = $3
                      AND used = FALSE
                      AND expires_at > NOW()
                    RETURNING cart_id
                 ),
                 calculated AS (
                    SELECT COALESCE(SUM(d.price * ci.quantity), 0) AS total
                    FROM cart_items ci
                    JOIN dishes d ON d.id = ci.dish_id
                    WHERE ci.cart_id = $3
                 ),
                 created_order AS (
                    INSERT INTO orders (user_id, cart_id, total, status)
                    SELECT $2, consumed.cart_id, calculated.total, 'placed'
                    FROM consumed
                    CROSS JOIN calculated
                    WHERE calculated.total > 0
                    RETURNING id, user_id, cart_id, total, status, created_at
                 ),
                 closed_cart AS (
                    UPDATE carts
                    SET status = 'ordered'
                    WHERE id = (SELECT cart_id FROM created_order)
                    RETURNING id
                 )
                 SELECT created_order.*
                 FROM created_order
                 JOIN closed_cart ON closed_cart.id = created_order.cart_id`,
                [confirmation_id, user.id, cartId]
            );

            if (!orders.length) {
                return res.status(400).json({
                    error: "Could not place order. Please generate a new order preview."
                });
            }

            res.status(201).json({
                message: "Order placed successfully",
                order: orders[0],
                currency: "INR"
            });

        } catch (error) {
            console.error("Place order error:", error);
            res.status(500).json({ error: "Failed to place order" });
        }
    }
);

// TRACK ORDER - NEW
app.get(
    "/api/orders/:id",
    authenticate,
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const orderId = req.params.id;

            const orders = await sql.query(
                `SELECT id, total, status, created_at
                 FROM orders
                 WHERE id = $1 AND user_id = $2
                 LIMIT 1`,
                [orderId, user.id]
            );

            if (!orders.length) {
                return res.status(404).json({
                    error: "Order not found"
                });
            }

            res.json({
                message: "Order tracking details",
                order: orders[0]
            });

        } catch (error) {
            console.error("Track order error:", error);
            res.status(500).json({ error: "Failed to track order" });
        }
    }
);

// CANCEL ORDER - NEW
app.post(
    "/api/orders/:id/cancel",
    authenticate,
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const orderId = req.params.id;

            const orders = await sql.query(
                `UPDATE orders
                 SET status = 'cancelled'
                 WHERE id = $1
                   AND user_id = $2
                   AND status = 'placed'
                 RETURNING id, total, status, created_at`,
                [orderId, user.id]
            );

            if (!orders.length) {
                return res.status(400).json({
                    error: "Order cannot be cancelled. It may not exist or may already be cancelled."
                });
            }

            res.json({
                message: "Order cancelled successfully",
                order: orders[0]
            });

        } catch (error) {
            console.error("Cancel order error:", error);
            res.status(500).json({ error: "Failed to cancel order" });
        }
    }
);

// START SERVER
app.listen(PORT, () => {
    console.log(`Twiggy Genie API running on http://localhost:${PORT}`);
});