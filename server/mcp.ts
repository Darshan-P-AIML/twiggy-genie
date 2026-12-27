
import express, { Request, Response } from "express";
import { createHash } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { sql } from "./db";

const app = express();
const PORT = 5001;

app.use(express.json());

type User = {
    id: string;
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget: number;
};

const hashToken = (token: string) =>
    createHash("sha256").update(token).digest("hex");

function output(data: unknown, isError = false) {
    return {
        content: [{
            type: "text" as const,
            text: JSON.stringify(data, null, 2)
        }],
        ...(isError ? { isError: true } : {})
    };
}

async function getCart(userId: string) {
    const carts = await sql.query(
        `SELECT id FROM carts
         WHERE user_id = $1 AND status = 'active'
         ORDER BY created_at DESC LIMIT 1`,
        [userId]
    );

    if (carts.length) return carts[0].id;

    const created = await sql.query(
        `INSERT INTO carts (user_id, status)
         VALUES ($1, 'active') RETURNING id`,
        [userId]
    );

    return created[0].id;
}

function registerTools(user: User) {
    const server = new McpServer({
        name: "twiggy-genie",
        version: "1.0.0"
    });

    // 1. SEARCH RESTAURANTS
    server.registerTool(
        "search_restaurants",
        {
            description: "Search restaurants in the user's city by name or cuisine.",
            inputSchema: {
                search: z.string().optional(),
                cuisine: z.string().optional(),
                limit: z.number().int().min(1).max(50).optional()
            }
        },
        async ({ search, cuisine, limit }) => {
            try {
                const rows = await sql.query(
                    `SELECT id, name, city, cuisine, description,
                            rating, price_band, is_open
                     FROM restaurants
                     WHERE LOWER(city) = LOWER($1)
                       AND ($2 = '%%' OR name ILIKE $2
                            OR cuisine ILIKE $2 OR description ILIKE $2)
                       AND ($3 = '%%' OR cuisine ILIKE $3)
                     ORDER BY rating DESC
                     LIMIT $4`,
                    [
                        user.city,
                        `%${search || ""}%`,
                        `%${cuisine || ""}%`,
                        limit || 10
                    ]
                );

                return output({ count: rows.length, restaurants: rows });
            } catch (error) {
                console.error(error);
                return output({ error: "Restaurant search failed" }, true);
            }
        }
    );

    // 2. GET MENU
    server.registerTool(
        "get_menu",
        {
            description: "Get a restaurant menu filtered by the user's diet and allergens.",
            inputSchema: {
                restaurant_id: z.string(),
                search: z.string().optional(),
                limit: z.number().int().min(1).max(100).optional()
            }
        },
        async ({ restaurant_id, search, limit }) => {
            try {
                const rows = await sql.query(
                    `SELECT d.id, d.restaurant_id, d.name, d.veg_type,
                            d.jain_friendly, d.spice_level, d.allergens,
                            d.price, d.prep_minutes, d.rating
                     FROM dishes d
                     JOIN restaurants r ON r.id = d.restaurant_id
                     WHERE r.id = $1
                       AND LOWER(r.city) = LOWER($2)
                       AND NOT (
                         COALESCE(d.allergens, ARRAY[]::text[])
                         && $3::text[]
                       )
                       AND (
                         ($4 = 'veg' AND d.veg_type = 'veg')
                         OR ($4 = 'jain' AND d.veg_type = 'veg'
                             AND d.jain_friendly = TRUE)
                         OR ($4 = 'eggetarian'
                             AND d.veg_type IN ('veg', 'egg'))
                         OR ($4 = 'nonveg'
                             AND d.veg_type IN ('veg', 'egg', 'nonveg'))
                       )
                       AND ($5 = '%%' OR d.name ILIKE $5)
                     ORDER BY d.rating DESC
                     LIMIT $6`,
                    [
                        restaurant_id,
                        user.city,
                        user.allergens || [],
                        user.diet,
                        `%${search || ""}%`,
                        limit || 50
                    ]
                );

                return output({
                    count: rows.length,
                    diet: user.diet,
                    excluded_allergens: user.allergens,
                    dishes: rows
                });
            } catch (error) {
                console.error(error);
                return output({ error: "Menu retrieval failed" }, true);
            }
        }
    );

    // 3. ADD TO CART
    server.registerTool(
        "add_to_cart",
        {
            description: "Add a dish after validating city, diet and allergen restrictions.",
            inputSchema: {
                dish_id: z.string(),
                quantity: z.number().int().min(1).max(20).optional()
            }
        },
        async ({ dish_id, quantity }) => {
            try {
                const qty = quantity || 1;

                const valid = await sql.query(
                    `SELECT d.id, d.name, d.price
                     FROM dishes d
                     JOIN restaurants r ON r.id = d.restaurant_id
                     WHERE d.id = $1
                       AND LOWER(r.city) = LOWER($2)
                       AND NOT (
                         COALESCE(d.allergens, ARRAY[]::text[])
                         && $3::text[]
                       )
                       AND (
                         ($4 = 'veg' AND d.veg_type = 'veg')
                         OR ($4 = 'jain' AND d.veg_type = 'veg'
                             AND d.jain_friendly = TRUE)
                         OR ($4 = 'eggetarian'
                             AND d.veg_type IN ('veg', 'egg'))
                         OR ($4 = 'nonveg'
                             AND d.veg_type IN ('veg', 'egg', 'nonveg'))
                       )`,
                    [dish_id, user.city, user.allergens || [], user.diet]
                );

                if (!valid.length) {
                    return output({
                        error: "Dish unavailable or violates dietary/allergen restrictions"
                    }, true);
                }

                const cartId = await getCart(user.id);

                const existing = await sql.query(
                    `SELECT id, quantity FROM cart_items
                     WHERE cart_id = $1 AND dish_id = $2`,
                    [cartId, dish_id]
                );

                let item;

                if (existing.length) {
                    const newQty = Number(existing[0].quantity) + qty;

                    if (newQty > 20) {
                        return output({ error: "Maximum quantity is 20" }, true);
                    }

                    const updated = await sql.query(
                        `UPDATE cart_items SET quantity = $1
                         WHERE id = $2 RETURNING *`,
                        [newQty, existing[0].id]
                    );
                    item = updated[0];
                } else {
                    const inserted = await sql.query(
                        `INSERT INTO cart_items (cart_id, dish_id, quantity)
                         VALUES ($1, $2, $3) RETURNING *`,
                        [cartId, dish_id, qty]
                    );
                    item = inserted[0];
                }

                return output({
                    message: "Dish added successfully",
                    cart_id: cartId,
                    item
                });
            } catch (error) {
                console.error(error);
                return output({ error: "Could not add dish" }, true);
            }
        }
    );

    // 4. VIEW CART
    server.registerTool(
        "view_cart",
        {
            description: "View the user's active cart and subtotal.",
            inputSchema: {}
        },
        async () => {
            try {
                const carts = await sql.query(
                    `SELECT id FROM carts
                     WHERE user_id = $1 AND status = 'active'
                     ORDER BY created_at DESC LIMIT 1`,
                    [user.id]
                );

                if (!carts.length) {
                    return output({ items: [], subtotal: 0, currency: "INR" });
                }

                const items = await sql.query(
                    `SELECT ci.id AS cart_item_id, d.id AS dish_id,
                            d.name, d.price, ci.quantity,
                            d.price * ci.quantity AS line_total,
                            r.name AS restaurant_name
                     FROM cart_items ci
                     JOIN dishes d ON d.id = ci.dish_id
                     JOIN restaurants r ON r.id = d.restaurant_id
                     WHERE ci.cart_id = $1`,
                    [carts[0].id]
                );

                const subtotal = items.reduce(
                    (sum: number, item: any) =>
                        sum + Number(item.line_total), 0
                );

                return output({
                    cart_id: carts[0].id,
                    items,
                    subtotal: Number(subtotal.toFixed(2)),
                    currency: "INR"
                });
            } catch (error) {
                console.error(error);
                return output({ error: "Could not view cart" }, true);
            }
        }
    );

    // 5. PREVIEW ORDER
    server.registerTool(
        "preview_order",
        {
            description: "Preview the order and create a five-minute confirmation ID. Does not place the order.",
            inputSchema: {}
        },
        async () => {
            try {
                const carts = await sql.query(
                    `SELECT id FROM carts
                     WHERE user_id = $1 AND status = 'active'
                     ORDER BY created_at DESC LIMIT 1`,
                    [user.id]
                );

                if (!carts.length) {
                    return output({ error: "Your cart is empty" }, true);
                }

                const cartId = carts[0].id;

                const items = await sql.query(
                    `SELECT d.id AS dish_id, d.name, d.price,
                            ci.quantity, d.price * ci.quantity AS line_total,
                            r.name AS restaurant_name
                     FROM cart_items ci
                     JOIN dishes d ON d.id = ci.dish_id
                     JOIN restaurants r ON r.id = d.restaurant_id
                     WHERE ci.cart_id = $1`,
                    [cartId]
                );

                if (!items.length) {
                    return output({ error: "Your cart is empty" }, true);
                }

                const total = items.reduce(
                    (sum: number, item: any) =>
                        sum + Number(item.line_total), 0
                );

                const confirmations = await sql.query(
                    `INSERT INTO confirmations
                     (user_id, cart_id, expires_at, used)
                     VALUES ($1, $2, NOW() + INTERVAL '5 minutes', FALSE)
                     RETURNING id, expires_at`,
                    [user.id, cartId]
                );

                return output({
                    message: "Order preview generated",
                    items,
                    total: Number(total.toFixed(2)),
                    currency: "INR",
                    confirmation_id: confirmations[0].id,
                    expires_at: confirmations[0].expires_at,
                    requires_additional_confirmation: total > 2000,
                    instruction: "Show the summary and wait for explicit user confirmation."
                });
            } catch (error) {
                console.error(error);
                return output({ error: "Order preview failed" }, true);
            }
        }
    );

    // 6. PLACE ORDER
    server.registerTool(
        "place_order",
        {
            description: "Place an order only after explicit user confirmation and a valid confirmation ID.",
            inputSchema: {
                confirmation_id: z.string(),
                confirm_high_value: z.boolean().optional()
            }
        },
        async ({ confirmation_id, confirm_high_value }) => {
            try {
                const confirmations = await sql.query(
                    `SELECT id, cart_id FROM confirmations
                     WHERE id = $1 AND user_id = $2
                       AND used = FALSE AND expires_at > NOW()
                     LIMIT 1`,
                    [confirmation_id, user.id]
                );

                if (!confirmations.length) {
                    return output({
                        error: "Confirmation invalid, expired or already used"
                    }, true);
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

                if (!Number(totals[0].item_count) || total <= 0) {
                    return output({ error: "Your cart is empty" }, true);
                }

                if (total > 2000 && confirm_high_value !== true) {
                    return output({
                        error: "Additional confirmation required",
                        total,
                        currency: "INR"
                    }, true);
                }

                const orders = await sql.query(
                    `WITH consumed AS (
                        UPDATE confirmations
                        SET used = TRUE
                        WHERE id = $1 AND user_id = $2
                          AND cart_id = $3 AND used = FALSE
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
                        FROM consumed CROSS JOIN calculated
                        WHERE calculated.total > 0
                          AND (calculated.total <= 2000 OR $4 = TRUE)
                        RETURNING id, user_id, cart_id, total, status, created_at
                    ),
                    closed_cart AS (
                        UPDATE carts SET status = 'ordered'
                        WHERE id = (SELECT cart_id FROM created_order)
                        RETURNING id
                    )
                    SELECT created_order.*
                    FROM created_order
                    JOIN closed_cart ON closed_cart.id = created_order.cart_id`,
                    [confirmation_id, user.id, cartId, confirm_high_value === true]
                );

                if (!orders.length) {
                    return output({
                        error: "Order could not be placed. Generate a fresh preview."
                    }, true);
                }

                return output({
                    message: "Order placed successfully",
                    order: orders[0],
                    currency: "INR"
                });
            } catch (error) {
                console.error(error);
                return output({ error: "Order placement failed" }, true);
            }
        }
    );

    // 7. TRACK ORDER
    server.registerTool(
        "track_order",
        {
            description: "Track an order belonging to the authenticated user.",
            inputSchema: {
                order_id: z.string()
            }
        },
        async ({ order_id }) => {
            try {
                const orders = await sql.query(
                    `SELECT id, total, status, created_at
                     FROM orders
                     WHERE id = $1 AND user_id = $2 LIMIT 1`,
                    [order_id, user.id]
                );

                if (!orders.length) {
                    return output({ error: "Order not found" }, true);
                }

                return output({ order: orders[0] });
            } catch (error) {
                console.error(error);
                return output({ error: "Order tracking failed" }, true);
            }
        }
    );

    // 8. CANCEL ORDER
    server.registerTool(
        "cancel_order",
        {
            description: "Cancel the user's order if its status is still placed.",
            inputSchema: {
                order_id: z.string()
            }
        },
        async ({ order_id }) => {
            try {
                const orders = await sql.query(
                    `UPDATE orders SET status = 'cancelled'
                     WHERE id = $1 AND user_id = $2 AND status = 'placed'
                     RETURNING id, total, status, created_at`,
                    [order_id, user.id]
                );

                if (!orders.length) {
                    return output({
                        error: "Order cannot be cancelled or was not found"
                    }, true);
                }

                return output({
                    message: "Order cancelled successfully",
                    order: orders[0]
                });
            } catch (error) {
                console.error(error);
                return output({ error: "Order cancellation failed" }, true);
            }
        }
    );

    return server;
}

// AUTHENTICATED STATELESS MCP ENDPOINT
app.post("/mcp", async (req: Request, res: Response) => {
    try {
        const authorization = req.headers.authorization;

        if (!authorization?.startsWith("Bearer ")) {
            return res.status(401).json({ error: "Bearer token required" });
        }

        const token = authorization.slice(7);

        const users = await sql.query(
            `SELECT id, diet, allergens, city, budget
             FROM users WHERE api_token_hash = $1 LIMIT 1`,
            [hashToken(token)]
        );

        if (!users.length) {
            return res.status(401).json({ error: "Invalid token" });
        }

        const user = users[0] as User;

        const server = registerTools(user);
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined
        });

        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
    } catch (error) {
        console.error("MCP request error:", error);

        if (!res.headersSent) {
            res.status(500).json({ error: "MCP request failed" });
        }
    }
});

app.get("/health", (_req, res) => {
    res.json({
        status: "healthy",
        service: "Twiggy Genie MCP",
        endpoint: "/mcp",
        tools: 8
    });
});

app.listen(PORT, () => {
    console.log(`Twiggy Genie MCP running at http://localhost:${PORT}`);
});
