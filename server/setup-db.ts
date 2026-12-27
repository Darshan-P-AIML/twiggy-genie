
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import dotenv from "dotenv";
import { neon } from "@neondatabase/serverless";

dotenv.config({ path: resolve(process.cwd(), "../.env.local") });

async function main() {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
        throw new Error("DATABASE_URL missing in .env.local");
    }

    const sql = neon(connectionString);
    const schema = readFileSync(
        resolve(process.cwd(), "schema.sql"),
        "utf8"
    );

    const statements = schema
        .split(";")
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0);

    for (const statement of statements) {
        await sql.query(statement);
        console.log("Executed:", statement.split("\n")[0]);
    }

    console.log("Twiggy Genie database schema created successfully!");
}

main().catch((error) => {
    console.error("Database setup failed:", error);
    process.exit(1);
});
