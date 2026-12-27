
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "csv-parse/sync";
import dotenv from "dotenv";
import { neon } from "@neondatabase/serverless";

dotenv.config({ path: resolve(process.cwd(), "../.env.local") });

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error("DATABASE_URL missing");
}

const sql = neon(connectionString);
const DATA_DIR = resolve(process.cwd(), "../data");
const BATCH_SIZE = 100;

function readCSV(filename: string) {
    const content = readFileSync(resolve(DATA_DIR, filename), "utf8");

    return parse(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true
    });
}

async function insertBatches(
    table: string,
    columns: string[],
    rows: any[][],
    conflictColumn: string
) {
    for (let start = 0; start < rows.length; start += BATCH_SIZE) {
        const batch = rows.slice(start, start + BATCH_SIZE);
        const params: any[] = [];

        const values = batch.map((row) => {
            const placeholders = row.map((value) => {
                params.push(value);
                return `$${params.length}`;
            });

            return `(${placeholders.join(", ")})`;
        });

        const query = `
      INSERT INTO ${table} (${columns.join(", ")})
      VALUES ${values.join(", ")}
      ON CONFLICT (${conflictColumn}) DO UPDATE SET
      ${columns
                .filter((column) => column !== conflictColumn)
                .map((column) => `${column} = EXCLUDED.${column}`)
                .join(", ")}
    `;

        await sql.query(query, params);

        console.log(
            `Imported ${Math.min(start + batch.length, rows.length)} / ${rows.length} into ${table}`
        );
    }
}

async function main() {
    console.log("Reading restaurant dataset...");

    const restaurants = readCSV("restaurants.csv");

    const restaurantRows = restaurants.map((r: any) => [
        r.id,
        r.name,
        r.city,
        r.cuisine,
        r.description,
        Number(r.lat),
        Number(r.lng),
        Number(r.rating),
        r.open_hours,
        r.is_open.toLowerCase() === "true",
        r.price_band
    ]);

    console.log("Importing restaurants...");

    await insertBatches(
        "restaurants",
        [
            "id", "name", "city", "cuisine", "description",
            "lat", "lng", "rating", "open_hours", "is_open", "price_band"
        ],
        restaurantRows,
        "id"
    );

    console.log("Reading dish dataset...");

    const dishes = readCSV("dishes.csv");

    const dishRows = dishes.map((d: any) => [
        d.id,
        d.restaurant_id,
        d.name,
        d.veg_type,
        d.jain_friendly.toLowerCase() === "true",
        String(d.spice_level),
        d.allergens
            ? d.allergens.split(";").map((a: string) => a.trim()).filter(Boolean)
            : [],
        Number(d.price),
        Number(d.prep_minutes),
        Number(d.rating)
    ]);

    console.log("Importing dishes...");

    await insertBatches(
        "dishes",
        [
            "id", "restaurant_id", "name", "veg_type", "jain_friendly",
            "spice_level", "allergens", "price", "prep_minutes", "rating"
        ],
        dishRows,
        "id"
    );

    console.log("\nImport completed successfully!");
    console.log(`Restaurants: ${restaurants.length}`);
    console.log(`Dishes: ${dishes.length}`);
}

main().catch((error) => {
    console.error("Import failed:", error);
    process.exit(1);
});
