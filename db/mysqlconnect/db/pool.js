import mysql from 'mysql2'
import 'dotenv/config'

const hostname = process.env.DB_HOSTNAME;
const port = Number(process.env.DB_PORT) || 3306;
const username = process.env.DB_USERNAME;
const password = process.env.DB_PASSWORD;
const database = process.env.DB_NAME;

// Connection pool
export const pool = mysql.createPool({
    host            : hostname,
    port            : port,
    user            : username,
    password        : password,
    database        : database,
    ssl             : process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    connectionLimit : 10
}).promise();

