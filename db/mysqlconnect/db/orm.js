import { Sequelize } from "sequelize"
import "dotenv/config"

export const sequelize = new Sequelize(
    process.env.DB_NAME, process.env.DB_USERNAME, process.env.DB_PASSWORD,
    {
        host: process.env.DB_HOSTNAME,
        port: Number(process.env.DB_PORT) || 3306,
        dialect: "mysql",
        dialectOptions: process.env.DB_SSL === "true" ? { ssl: { rejectUnauthorized: false } } : {},
        logging: false,
        define: { timestamps: false }   // your tables use created_at/edited_at, set by MySQL
    }
)

